import {
  KM_PER_MI, EFFICIENCY_UNITS, FUEL_UNITS, toMiPerKWh, fromMiPerKWh,
  blendedPrice, gridFactor, evCosts, fuelCosts, tripCosts, chargeSession,
} from './calc.js';

const STORE_KEY = 'ev-calc:v1';

const DEFAULTS = {
  distUnit: 'mi', currency: 'GBP',
  battery: 60, eff: 3.5, effUnit: 'mi/kWh', loss: 10,
  homePrice: 0.245, publicPrice: 0.79, homeShare: 80,
  annual: 8000,
  fuelEcon: 45, fuelUnit: 'mpg (UK)', fuelPrice: 1.38,
  tripDist: 150, tripPrice: '',
  fromPct: 20, toPct: 80, chargerKW: 7.4, sessionPrice: 0.245,
};

const MINOR = { GBP: 'p', EUR: 'c', USD: '¢' };
const $ = (id) => document.getElementById(id);
const FIELDS = Object.keys(DEFAULTS);

let state = load();

function load() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));

// ---------- formatting ----------
const money = (v, digits = 2) => Number.isFinite(v)
  ? new Intl.NumberFormat(undefined, { style: 'currency', currency: state.currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v)
  : '–';
/** Small amounts (per mile/km) read better in pence/cents. */
const small = (v) => !Number.isFinite(v) ? '–' : v < 1 ? `${(v * 100).toFixed(1)}${MINOR[state.currency]}` : money(v);
const num = (v, d = 0) => Number.isFinite(v) ? v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }) : '–';
const hours = (h) => {
  if (!Number.isFinite(h)) return '–';
  const m = Math.round(h * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
};

// ---------- unit helpers ----------
const isKm = () => state.distUnit === 'km';
const du = () => (isKm() ? 'km' : 'miles');
const toMiles = (d) => (isKm() ? d / KM_PER_MI : d);
const fromMiles = (m) => (isKm() ? m * KM_PER_MI : m);
const perDist = (perMile) => (isKm() ? perMile / KM_PER_MI : perMile);
const n = (k) => parseFloat(state[k]);

function rows(el, items) {
  el.innerHTML = items.map(([k, v, cls = '']) => `<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}

// ---------- render ----------
function render() {
  const unitLabel = isKm() ? 'km' : 'mile';
  document.querySelectorAll('.du').forEach((e) => (e.textContent = du()));
  document.querySelectorAll('.cur').forEach((e) => (e.textContent = money(0).replace(/[\d.,\s ]/g, '')));
  $('homeShareOut').textContent = `${state.homeShare}%`;

  const miPerKWh = toMiPerKWh(n('eff'), state.effUnit);
  const price = blendedPrice(n('homePrice') || 0, n('publicPrice') || 0, n('homeShare'));
  $('blended').textContent = money(price, 3);

  const ev = evCosts({
    batteryKWh: n('battery'), miPerKWh, lossPct: n('loss'),
    pricePerKWh: price, annualMiles: toMiles(n('annual')),
  });

  $('hCostPerDist').textContent = small(perDist(ev.costPerMile));
  $('hCostPerDistLbl').textContent = `per ${unitLabel}`;
  $('hRange').textContent = `${num(fromMiles(ev.rangeMiles))} ${isKm() ? 'km' : 'mi'}`;
  $('hAnnual').textContent = money(ev.annualCost, 0);

  const otherUnits = EFFICIENCY_UNITS.filter((u) => u !== state.effUnit)
    .map((u) => `${num(fromMiPerKWh(miPerKWh, u), u.startsWith('Wh') ? 0 : 2)} ${u}`).join(' · ');

  rows($('evResults'), [
    [`Cost per ${unitLabel}`, small(perDist(ev.costPerMile))],
    [`Cost per 100 ${du()}`, money(perDist(ev.costPerMile) * 100)],
    ['Cost of a full charge', money(ev.costPerFullCharge)],
    ['Estimated range', `${num(fromMiles(ev.rangeMiles))} ${du()}`],
    ['Electricity per year', `${num(ev.annualKWh)} kWh`],
    ['Cost per year', money(ev.annualCost, 0)],
    ['Cost per month', money(ev.annualCost / 12)],
    ['Same efficiency as', otherUnits || '–', 'wide muted'],
  ]);

  const fuel = fuelCosts({
    fuelValue: n('fuelEcon'), fuelUnit: state.fuelUnit,
    fuelPricePerLitre: n('fuelPrice'), annualMiles: toMiles(n('annual')),
  });
  const saving = fuel.annualCost - ev.annualCost;
  rows($('fuelResults'), [
    [`Fuel cost per ${unitLabel}`, small(perDist(fuel.costPerMile))],
    ['Fuel cost per year', money(fuel.annualCost, 0)],
    ['Fuel per year', `${num(fuel.annualLitres)} L`],
    [saving >= 0 ? 'EV saves per year' : 'EV costs more per year', money(Math.abs(saving), 0), saving >= 0 ? 'good' : 'bad'],
    ['Break-even electricity price', money((fuel.costPerMile * miPerKWh) / gridFactor(n('loss')), 3) + '/kWh', 'muted'],
  ]);

  const tripPrice = state.tripPrice === '' || Number.isNaN(n('tripPrice')) ? price : n('tripPrice');
  const trip = tripCosts({
    miles: toMiles(n('tripDist')), miPerKWh, batteryKWh: n('battery'), lossPct: n('loss'), pricePerKWh: tripPrice,
  });
  rows($('tripResults'), [
    ['Energy used', `${num(trip.kWh, 1)} kWh`],
    ['Cost', money(trip.cost)],
    ['Battery used', `${num(trip.pctBattery)}%`],
    ['Charge stops (from 100%)', Number.isFinite(trip.fullCharges) ? String(trip.fullCharges) : '–'],
    ['Same trip on fuel', money(fuel.costPerMile * toMiles(n('tripDist')))],
  ]);

  const cs = chargeSession({
    batteryKWh: n('battery'), fromPct: n('fromPct'), toPct: n('toPct'), chargerKW: n('chargerKW'),
    lossPct: n('loss'), pricePerKWh: n('sessionPrice'), miPerKWh,
  });
  rows($('chargeResults'), [
    ['Energy added', `${num(cs.kWhAdded, 1)} kWh`],
    ['Drawn from the grid', `${num(cs.kWhFromGrid, 1)} kWh`],
    ['Cost', money(cs.cost)],
    ['Time', hours(cs.hours)],
    [`Range added`, `${num(fromMiles(cs.milesAdded))} ${du()}`],
  ]);
}

// ---------- wiring ----------
function fillSelect(el, options) {
  el.innerHTML = options.map((o) => `<option>${o}</option>`).join('');
}

function syncInputs() {
  for (const k of FIELDS) {
    const el = $(k);
    if (el) el.value = state[k];
  }
}

function init() {
  fillSelect($('effUnit'), EFFICIENCY_UNITS);
  fillSelect($('fuelUnit'), FUEL_UNITS);
  syncInputs();

  for (const k of FIELDS) {
    const el = $(k);
    if (!el) continue;
    el.addEventListener('input', () => {
      const prev = state[k];
      state[k] = el.type === 'number' || el.type === 'range' ? (el.value === '' ? '' : parseFloat(el.value)) : el.value;

      // Keep the same real-world values when switching units.
      if (k === 'distUnit' && prev !== state[k]) {
        const f = state[k] === 'km' ? KM_PER_MI : 1 / KM_PER_MI;
        for (const d of ['annual', 'tripDist']) if (state[d] !== '') state[d] = Math.round(state[d] * f);
        syncInputs();
      }
      if (k === 'effUnit' && prev !== state[k]) {
        const v = fromMiPerKWh(toMiPerKWh(state.eff, prev), state[k]);
        if (Number.isFinite(v)) state.eff = +v.toFixed(state[k].startsWith('Wh') ? 0 : 2);
        syncInputs();
      }
      save();
      render();
    });
  }

  document.querySelectorAll('[role=tab]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.dataset.panel !== btn.dataset.tab));
  }));

  $('reset').addEventListener('click', () => {
    state = { ...DEFAULTS };
    save(); syncInputs(); render();
  });

  render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
