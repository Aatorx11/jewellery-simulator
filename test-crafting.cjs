'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = path.join(__dirname, 'crafting-rules.js');
const C = fs.existsSync(file) ? require(file) : {};
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('exports the agreed pure-function API', () => {
  for (const name of ['carveOutcome', 'polishOutcome', 'processingQuote'])
    assert.equal(typeof C[name], 'function', `${name} is required`);
});
test('carving success raises whole value and conserves integer mass', () => {
  assert.deepEqual(C.carveOutcome({ massMg: 1001, value: 101, roll: 0.2, successProbability: 0.5 }),
    { success: true, massMg: 900, value: 122, wasteMg: 101 });
});
test('carving failure loses mass while preserving the entire prior value', () => {
  assert.deepEqual(C.carveOutcome({ massMg: 1001, value: 101, roll: 0.8, successProbability: 0.5 }),
    { success: false, massMg: 700, value: 101, wasteMg: 301 });
});
test('external roll is reproducible and probability boundaries are explicit', () => {
  const input = Object.freeze({ massMg: 100, value: 10, roll: 0.5, successProbability: 0.5 });
  assert.deepEqual(C.carveOutcome(input), C.carveOutcome(input));
  assert.equal(C.carveOutcome(input).success, false);
  assert.equal(C.carveOutcome({ ...input, roll: 0, successProbability: 0 }).success, false);
  assert.equal(C.carveOutcome({ ...input, roll: 0.999999, successProbability: 1 }).success, true);
});
test('polish applies the documented prototype whole-value rule', () => {
  assert.deepEqual(C.polishOutcome({ massMg: 1001, value: 101 }),
    { massMg: 950, value: 112, wasteMg: 51 });
});
test('rounding never uses binary floating point for integer money ratios', () => {
  assert.equal(C.carveOutcome({ massMg: 10, value: 5, roll: 0, successProbability: 1 }).value, 6);
  assert.equal(C.polishOutcome({ massMg: 10, value: 10 }).value, 11);
  const value = 7000000000000001;
  assert.equal(C.carveOutcome({ massMg: 10, value, roll: 0, successProbability: 1 }).value, 8400000000000002);
});
test('both carving paths and polishing preserve mass across representative sizes', () => {
  for (const massMg of [2, 3, 9, 10, 101, 1000, 30000, Number.MAX_SAFE_INTEGER]) {
    for (const result of [C.polishOutcome({ massMg, value: 0 }),
      C.carveOutcome({ massMg, value: 0, roll: 0, successProbability: 1 }),
      C.carveOutcome({ massMg, value: 0, roll: 0, successProbability: 0 })]) {
      assert.equal(result.massMg + result.wasteMg, massMg);
      assert.ok(result.massMg > 0 && Number.isSafeInteger(result.massMg));
      assert.ok(Number.isSafeInteger(result.wasteMg));
    }
  }
});
test('30g takes longer and costs more than 1g for every demo process/method', () => {
  for (const process of ['carve', 'polish']) for (const method of ['manual', 'machine']) {
    const small = C.processingQuote({ process, method, massMg: 1000 });
    const large = C.processingQuote({ process, method, massMg: 30000 });
    assert.ok(large.hours > small.hours);
    assert.ok(large.materialCost > small.materialCost);
    assert.ok(large.totalCost > small.totalCost);
    assert.ok(large.materials[0].units >= small.materials[0].units);
    assert.equal(large.totalCost, large.fee + large.materialCost);
  }
});
test('caller-supplied rates are used without reading core configuration', () => {
  const rates = Object.freeze({ baseMinutes: 30, minutesPerGram: 10,
    mgPerMaterialUnit: 1000, materialUnitCost: 7, baseFee: 11, feePerGram: 2,
    materialName: 'Test abrasive', unitLabel: 'unit' });
  assert.deepEqual(C.processingQuote({ process: 'carve', method: 'machine', massMg: 1500 }, rates),
    { hours: 0.75, materialCost: 14, materials: [{ name: 'Test abrasive', units: 2, unitLabel: 'unit' }], fee: 14, totalCost: 28 });
});
test('inputs and exported demo rates remain unchanged', () => {
  const input = Object.freeze({ massMg: 1234, value: 200, roll: 0.3, successProbability: 0.7 });
  const snapshot = JSON.stringify(input);
  const ratesBefore = JSON.stringify(C.DEMO_QUOTE_RATES);
  C.carveOutcome(input); C.polishOutcome(input);
  C.processingQuote(Object.freeze({ massMg: input.massMg, process: 'carve', method: 'manual' }));
  assert.equal(JSON.stringify(input), snapshot);
  assert.equal(JSON.stringify(C.DEMO_QUOTE_RATES), ratesBefore);
  assert.ok(Object.isFrozen(C.DEMO_QUOTE_RATES.carve.manual));
});
test('rejects invalid mass, value, rolls, probabilities and overflow', () => {
  const valid = { massMg: 100, value: 20, roll: 0.3, successProbability: 0.7 };
  for (const massMg of [0, 1, -1, 2.5, NaN, Infinity, '100', Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => C.carveOutcome({ ...valid, massMg }), RangeError);
  for (const value of [-1, 1.5, NaN, Infinity, '20'])
    assert.throws(() => C.polishOutcome({ ...valid, value }), RangeError);
  for (const roll of [-0.01, 1, NaN, Infinity, undefined])
    assert.throws(() => C.carveOutcome({ ...valid, roll }), RangeError);
  for (const successProbability of [-0.01, 1.01, NaN, undefined])
    assert.throws(() => C.carveOutcome({ ...valid, successProbability }), RangeError);
  assert.throws(() => C.polishOutcome({ massMg: 10, value: Number.MAX_SAFE_INTEGER }), RangeError);
});
test('rejects unknown quotes, incomplete/invalid rates and unsafe totals', () => {
  assert.throws(() => C.processingQuote({ process: 'cut', method: 'manual', massMg: 100 }), RangeError);
  assert.throws(() => C.processingQuote({ process: 'carve', method: 'automatic', massMg: 100 }), RangeError);
  assert.throws(() => C.processingQuote({ process: 'carve', method: 'manual', massMg: 0 }), RangeError);
  assert.throws(() => C.processingQuote({ process: 'carve', method: 'manual', massMg: 10 }, {}), RangeError);
  const rates = { ...C.DEMO_QUOTE_RATES.carve.manual, mgPerMaterialUnit: 0 };
  assert.throws(() => C.processingQuote({ process: 'carve', method: 'manual', massMg: 10 }, rates), RangeError);
  assert.throws(() => C.processingQuote({ process: 'carve', method: 'manual', massMg: 10 },
    { ...C.DEMO_QUOTE_RATES.carve.manual, mgPerMaterialUnit: 1, materialUnitCost: Number.MAX_SAFE_INTEGER }), RangeError);
});
test('works as browser UMD and never requests randomness', () => {
  const source = fs.readFileSync(file, 'utf8');
  const sandbox = { Math: Object.create(Math) };
  sandbox.Math.random = () => { throw new Error('randomness must be supplied externally'); };
  vm.runInNewContext(source, sandbox, { filename: file });
  const result = sandbox.StoneCraftingRules.carveOutcome({ massMg: 1000, value: 100, roll: 0.1, successProbability: 0.5 });
  assert.equal(result.value, 120);
  assert.equal(result.massMg, 900);
});

let failures = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}: ${error.message}`); }
}
console.log(`${tests.length - failures}/${tests.length} crafting tests passed`);
process.exitCode = failures ? 1 : 0;
