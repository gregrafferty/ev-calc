// Pure calculation helpers. Internally all distances are miles and all
// efficiencies are miles per kWh; conversion happens at the edges.

export const KM_PER_MI = 1.609344;
export const L_PER_UK_GAL = 4.54609;
export const L_PER_US_GAL = 3.785411784;

export const EFFICIENCY_UNITS = ['mi/kWh', 'km/kWh', 'kWh/100km', 'kWh/100mi', 'Wh/mi', 'Wh/km'];
export const FUEL_UNITS = ['mpg (UK)', 'mpg (US)', 'L/100km'];

const finite = (n) => (Number.isFinite(n) ? n : NaN);

/** Convert an efficiency figure in `unit` to miles per kWh. */
export function toMiPerKWh(value, unit) {
  if (!(value > 0)) return NaN;
  switch (unit) {
    case 'mi/kWh': return value;
    case 'km/kWh': return value / KM_PER_MI;
    case 'kWh/100km': return 100 / value / KM_PER_MI;
    case 'kWh/100mi': return 100 / value;
    case 'Wh/mi': return 1000 / value;
    case 'Wh/km': return 1000 / value / KM_PER_MI;
    default: throw new Error(`Unknown efficiency unit: ${unit}`);
  }
}

/** Convert miles per kWh to `unit`. */
export function fromMiPerKWh(miPerKWh, unit) {
  if (!(miPerKWh > 0)) return NaN;
  switch (unit) {
    case 'mi/kWh': return miPerKWh;
    case 'km/kWh': return miPerKWh * KM_PER_MI;
    case 'kWh/100km': return 100 / (miPerKWh * KM_PER_MI);
    case 'kWh/100mi': return 100 / miPerKWh;
    case 'Wh/mi': return 1000 / miPerKWh;
    case 'Wh/km': return 1000 / (miPerKWh * KM_PER_MI);
    default: throw new Error(`Unknown efficiency unit: ${unit}`);
  }
}

/** Litres of fuel used per mile for a fuel-economy figure. */
export function fuelLitresPerMile(value, unit) {
  if (!(value > 0)) return NaN;
  switch (unit) {
    case 'mpg (UK)': return L_PER_UK_GAL / value;
    case 'mpg (US)': return L_PER_US_GAL / value;
    case 'L/100km': return (value / 100) * KM_PER_MI;
    default: throw new Error(`Unknown fuel unit: ${unit}`);
  }
}

/** Price per kWh weighted by the share of charging done at home (0–100). */
export function blendedPrice(homePrice, publicPrice, homeSharePct) {
  const s = Math.min(Math.max(homeSharePct, 0), 100) / 100;
  return homePrice * s + publicPrice * (1 - s);
}

/** kWh drawn from the grid for each kWh that reaches the battery. */
export function gridFactor(lossPct) {
  const loss = Math.min(Math.max(lossPct || 0, 0), 99) / 100;
  return 1 / (1 - loss);
}

/**
 * Core EV running-cost figures.
 * @param {object} p
 * @param {number} p.batteryKWh   usable battery capacity
 * @param {number} p.miPerKWh     efficiency (miles per kWh, at the battery)
 * @param {number} p.lossPct      charging losses, %
 * @param {number} p.pricePerKWh  blended electricity price
 * @param {number} p.annualMiles
 */
export function evCosts({ batteryKWh, miPerKWh, lossPct, pricePerKWh, annualMiles }) {
  const g = gridFactor(lossPct);
  const costPerMile = finite((pricePerKWh * g) / miPerKWh);
  const annualKWh = finite((annualMiles / miPerKWh) * g);
  return {
    rangeMiles: finite(batteryKWh * miPerKWh),
    costPerMile,
    costPerFullCharge: finite(batteryKWh * g * pricePerKWh),
    annualKWh,
    annualCost: finite(annualKWh * pricePerKWh),
  };
}

/** Petrol/diesel comparison. */
export function fuelCosts({ fuelValue, fuelUnit, fuelPricePerLitre, annualMiles }) {
  const lpm = fuelLitresPerMile(fuelValue, fuelUnit);
  const costPerMile = finite(lpm * fuelPricePerLitre);
  return {
    costPerMile,
    annualLitres: finite(lpm * annualMiles),
    annualCost: finite(costPerMile * annualMiles),
  };
}

/** Energy, cost and battery use for a single trip. */
export function tripCosts({ miles, miPerKWh, batteryKWh, lossPct, pricePerKWh }) {
  const kWh = miles / miPerKWh;
  const pctBattery = (kWh / batteryKWh) * 100;
  return {
    kWh: finite(kWh),
    cost: finite(kWh * gridFactor(lossPct) * pricePerKWh),
    pctBattery: finite(pctBattery),
    // Full-battery equivalents beyond the first: a rough count of charge stops.
    fullCharges: finite(Math.max(0, Math.ceil(pctBattery / 100) - 1)),
  };
}

/** A single charging session from one state of charge to another. */
export function chargeSession({ batteryKWh, fromPct, toPct, chargerKW, lossPct, pricePerKWh, miPerKWh }) {
  const added = Math.max(0, (toPct - fromPct) / 100) * batteryKWh;
  const fromGrid = added * gridFactor(lossPct);
  return {
    kWhAdded: finite(added),
    kWhFromGrid: finite(fromGrid),
    cost: finite(fromGrid * pricePerKWh),
    // Simple constant-power estimate; real sessions taper above ~80%.
    hours: chargerKW > 0 ? finite(fromGrid / chargerKW) : NaN,
    milesAdded: finite(added * miPerKWh),
  };
}
