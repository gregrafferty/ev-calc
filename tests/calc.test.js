import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toMiPerKWh, fromMiPerKWh, EFFICIENCY_UNITS, fuelLitresPerMile, blendedPrice,
  gridFactor, evCosts, fuelCosts, tripCosts, chargeSession, KM_PER_MI,
} from '../calc.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('efficiency conversions round-trip', () => {
  for (const u of EFFICIENCY_UNITS) close(toMiPerKWh(fromMiPerKWh(3.7, u), u), 3.7);
});

test('known efficiency values', () => {
  close(toMiPerKWh(250, 'Wh/mi'), 4);
  close(toMiPerKWh(25, 'kWh/100mi'), 4);
  close(fromMiPerKWh(4, 'km/kWh'), 4 * KM_PER_MI);
  close(toMiPerKWh(16, 'kWh/100km'), 100 / 16 / KM_PER_MI);
  assert.ok(Number.isNaN(toMiPerKWh(0, 'mi/kWh')));
});

test('fuel economy', () => {
  close(fuelLitresPerMile(45.4609, 'mpg (UK)'), 0.1);
  close(fuelLitresPerMile(10, 'L/100km'), 0.1 * KM_PER_MI);
});

test('blended price and losses', () => {
  close(blendedPrice(0.1, 0.5, 75), 0.2);
  close(blendedPrice(0.1, 0.5, 150), 0.1);
  close(gridFactor(10), 1 / 0.9);
  close(gridFactor(0), 1);
});

test('ev running costs', () => {
  const r = evCosts({ batteryKWh: 60, miPerKWh: 4, lossPct: 0, pricePerKWh: 0.2, annualMiles: 8000 });
  close(r.rangeMiles, 240);
  close(r.costPerMile, 0.05);
  close(r.costPerFullCharge, 12);
  close(r.annualKWh, 2000);
  close(r.annualCost, 400);
});

test('fuel comparison', () => {
  const r = fuelCosts({ fuelValue: 45.4609, fuelUnit: 'mpg (UK)', fuelPricePerLitre: 1.5, annualMiles: 1000 });
  close(r.costPerMile, 0.15);
  close(r.annualCost, 150);
});

test('trip', () => {
  const r = tripCosts({ miles: 300, miPerKWh: 4, batteryKWh: 60, lossPct: 0, pricePerKWh: 0.5 });
  close(r.kWh, 75);
  close(r.cost, 37.5);
  close(r.pctBattery, 125);
  assert.equal(r.fullCharges, 1);
});

test('charge session', () => {
  const r = chargeSession({ batteryKWh: 60, fromPct: 20, toPct: 80, chargerKW: 7.2, lossPct: 10, pricePerKWh: 0.09, miPerKWh: 4 });
  close(r.kWhAdded, 36);
  close(r.kWhFromGrid, 40);
  close(r.cost, 3.6);
  close(r.hours, 40 / 7.2);
  close(r.milesAdded, 144);
  assert.equal(chargeSession({ batteryKWh: 60, fromPct: 80, toPct: 20, chargerKW: 7, lossPct: 0, pricePerKWh: 1, miPerKWh: 4 }).cost, 0);
});
