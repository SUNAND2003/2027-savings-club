import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOX_DENOMINATIONS,
  CHALLENGE_TYPES,
  DEFAULT_TARGET,
  distributeWeighted,
  generateChallengeAmounts,
  generateExactDenominationAmounts,
  redistributeRemaining,
  validateChallengeAmounts,
} from '../lib/challengeGenerator';

test('250-box challenge always totals exactly ₹1,00,000 across 100 randomized runs', () => {
  for (let run = 0; run < 100; run++) {
    const amounts = generateChallengeAmounts({
      challengeType: '250 Box Challenge',
      targetAmount: DEFAULT_TARGET,
    });
    assert.equal(amounts.length, 250);
    assert.equal(amounts.reduce((a, b) => a + b, 0), 100000);
    assert.ok(amounts.every((a) => BOX_DENOMINATIONS.includes(a as never)));
    assert.ok(amounts.every((a) => a >= 10 && a <= 500));
    const validation = validateChallengeAmounts(amounts, DEFAULT_TARGET, {
      count: 250,
      denominations: BOX_DENOMINATIONS,
    });
    assert.equal(validation.valid, true, validation.errors.join(', '));
  }
});

test('250-box challenge includes all example denominations', () => {
  const amounts = generateChallengeAmounts({
    challengeType: '250 Box Challenge',
    targetAmount: DEFAULT_TARGET,
  });
  for (const d of BOX_DENOMINATIONS) {
    assert.ok(amounts.includes(d), `Expected denomination ₹${d} to appear`);
  }
});

test('every challenge type generates an exact target total', () => {
  for (const type of CHALLENGE_TYPES) {
    for (const target of [50000, 100000, 150000]) {
      const amounts = generateChallengeAmounts({ challengeType: type, targetAmount: target });
      const result = validateChallengeAmounts(amounts, target, { count: amounts.length });
      assert.equal(result.valid, true, `${type} @ ${target}: ${result.errors.join(', ')}`);
      assert.equal(result.sum, target);
    }
  }
});

test('redistribution preserves completed boxes and exact total', () => {
  const amounts = generateChallengeAmounts({ challengeType: '250 Box Challenge', targetAmount: 100000 });
  const completed = Array.from({ length: 250 }, (_, i) => i < 12);
  const completedSum = amounts.slice(0, 12).reduce((a, b) => a + b, 0);
  for (let run = 0; run < 30; run++) {
    const next = redistributeRemaining({ amounts, completed, target: 100000 });
    assert.equal(next.length, 250);
    assert.equal(next.reduce((a, b) => a + b, 0), 100000);
    assert.deepEqual(next.slice(0, 12), amounts.slice(0, 12));
    assert.ok(next.every((a) => BOX_DENOMINATIONS.includes(a as never)));
    assert.ok(next.slice(12).reduce((a, b) => a + b, 0) === 100000 - completedSum);
  }
});

test('validation rejects mismatched totals and invalid denominations', () => {
  assert.equal(validateChallengeAmounts([100, 100], 250).valid, false);
  assert.equal(validateChallengeAmounts([10, 25], 35, { denominations: [...BOX_DENOMINATIONS] }).valid, false);
  assert.equal(validateChallengeAmounts([-10, 110], 100).valid, false);
  assert.equal(validateChallengeAmounts([100, 150], 250).valid, true);
});

test('weighted distribution closes exact remainder', () => {
  for (const target of [99999, 100000, 100001, 250000]) {
    const arr = distributeWeighted({ count: 52, target, weights: Array.from({ length: 52 }, (_, i) => i + 1) });
    assert.equal(arr.reduce((a, b) => a + b, 0), target);
    assert.ok(arr.every((x) => Number.isInteger(x) && x > 0));
  }
});

test('deterministic seeded generator produces exact 100000 total', () => {
  let seed = 42;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const amounts = generateExactDenominationAmounts({ count: 250, target: 100000, random });
  assert.equal(amounts.reduce((a, b) => a + b, 0), 100000);
});
