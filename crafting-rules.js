(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.StoneCraftingRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Standalone prototype quote defaults, not game prices or copies of core config.
  // Core can pass its own complete rate record as processingQuote's second argument.
  const DEMO_QUOTE_RATES = Object.freeze({
    carve: Object.freeze({
      manual: Object.freeze({ baseMinutes: 60, minutesPerGram: 12, mgPerMaterialUnit: 1000,
        materialUnitCost: 3, baseFee: 10, feePerGram: 2, materialName: 'Carving abrasive', unitLabel: 'unit' }),
      machine: Object.freeze({ baseMinutes: 20, minutesPerGram: 5, mgPerMaterialUnit: 2000,
        materialUnitCost: 4, baseFee: 18, feePerGram: 1, materialName: 'Carving tool insert', unitLabel: 'unit' })
    }),
    // +10% value / -5% mass is a demo polishing rule, not a user-specified rate.
    polish: Object.freeze({
      manual: Object.freeze({ baseMinutes: 30, minutesPerGram: 8, mgPerMaterialUnit: 1500,
        materialUnitCost: 2, baseFee: 6, feePerGram: 1, materialName: 'Polishing powder', unitLabel: 'unit' }),
      machine: Object.freeze({ baseMinutes: 15, minutesPerGram: 3, mgPerMaterialUnit: 3000,
        materialUnitCost: 3, baseFee: 12, feePerGram: 1, materialName: 'Polishing disc', unitLabel: 'unit' })
    })
  });
  const MAX = BigInt(Number.MAX_SAFE_INTEGER);
  function integer(value, name, minimum = 0) {
    if (!Number.isSafeInteger(value) || value < minimum)
      throw new RangeError(`${name} must be a safe integer >= ${minimum}`);
    return BigInt(value);
  }
  function number(value, name) {
    if (value < 0n || value > MAX) throw new RangeError(`${name} exceeds safe integer range`);
    return Number(value);
  }
  const ceilDiv = (n, d) => (n + d - 1n) / d;
  function item(input) {
    if (!input || typeof input !== 'object') throw new RangeError('item input is required');
    // A 1mg item would become zero after floor rounding. Never create zero-mass outputs.
    return { mass: integer(input.massMg, 'massMg', 2), value: integer(input.value, 'value') };
  }
  function probability(value, name, upperExclusive) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
        (upperExclusive ? value >= 1 : value > 1))
      throw new RangeError(`${name} must be in [0,1${upperExclusive ? ')' : ']'}`);
  }

  /** Entire current value is transformed; never revalue using the reduced mass. */
  function carveOutcome(input) {
    const current = item(input);
    probability(input.roll, 'roll', true);
    probability(input.successProbability, 'successProbability', false);
    const success = input.roll < input.successProbability;
    const mass = current.mass * (success ? 9n : 7n) / 10n;
    const value = success ? ceilDiv(current.value * 6n, 5n) : current.value;
    return { success, massMg: number(mass, 'massMg'), value: number(value, 'value'),
      wasteMg: number(current.mass - mass, 'wasteMg') };
  }

  /** Prototype rule: whole value +10% rounded up, mass -5% rounded down. */
  function polishOutcome(input) {
    const current = item(input);
    const mass = current.mass * 19n / 20n;
    return { massMg: number(mass, 'massMg'), value: number(ceilDiv(current.value * 11n, 10n), 'value'),
      wasteMg: number(current.mass - mass, 'wasteMg') };
  }

  /**
   * processingQuote({process:'carve'|'polish', method:'manual'|'machine', massMg}, rates?)
   * rates is one complete record with the fields used by DEMO_QUOTE_RATES.
   * Per-gram labor is rounded up to whole currency; materials to whole units;
   * time to whole minutes, then returned in hours. This does not spend anything.
   */
  function processingQuote(input, rates) {
    if (!input || !Object.hasOwn(DEMO_QUOTE_RATES, input.process) ||
        !Object.hasOwn(DEMO_QUOTE_RATES[input.process], input.method))
      throw new RangeError('process and method must name a supported quote');
    const mass = integer(input.massMg, 'massMg', 2);
    const r = rates === undefined ? DEMO_QUOTE_RATES[input.process][input.method] : rates;
    if (!r || typeof r !== 'object') throw new RangeError('a complete rate record is required');
    const baseMinutes = integer(r.baseMinutes, 'baseMinutes');
    const minutesPerGram = integer(r.minutesPerGram, 'minutesPerGram', 1);
    const mgPerUnit = integer(r.mgPerMaterialUnit, 'mgPerMaterialUnit', 1);
    const unitCost = integer(r.materialUnitCost, 'materialUnitCost', 1);
    const baseFee = integer(r.baseFee, 'baseFee');
    const feePerGram = integer(r.feePerGram, 'feePerGram');
    for (const key of ['materialName', 'unitLabel'])
      if (typeof r[key] !== 'string' || !r[key].trim()) throw new RangeError(`${key} must be nonempty text`);
    const units = ceilDiv(mass, mgPerUnit);
    const materialCost = units * unitCost;
    const fee = baseFee + ceilDiv(mass * feePerGram, 1000n);
    const minutes = baseMinutes + ceilDiv(mass * minutesPerGram, 1000n);
    return {
      hours: number(minutes, 'minutes') / 60,
      materialCost: number(materialCost, 'materialCost'),
      materials: [{ name: r.materialName, units: number(units, 'material units'), unitLabel: r.unitLabel }],
      fee: number(fee, 'fee'), totalCost: number(fee + materialCost, 'totalCost')
    };
  }
  return Object.freeze({ carveOutcome, polishOutcome, processingQuote, DEMO_QUOTE_RATES });
});
