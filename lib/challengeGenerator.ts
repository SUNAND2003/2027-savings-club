import type { ChallengeType } from '@/types';

/**
 * Exact-sum challenge generators and strict validation.
 * Every generated challenge is guaranteed to sum to exactly its targetAmount.
 */

export const CHALLENGE_TYPES: readonly ChallengeType[] = [
  '250 Box Challenge',
  '52 Week Challenge',
  'Daily Savings Challenge',
  'Monthly Savings Challenge',
  'Custom Challenge',
] as const;

export const BOX_DENOMINATIONS = [10, 20, 50, 100, 200, 300, 400, 500] as const;

export const CHALLENGE_DEFAULTS: Record<ChallengeType, { boxCount: number; denominations?: readonly number[]; columns: number; unit: string; plural: string }> = {
  '250 Box Challenge': { boxCount: 250, denominations: BOX_DENOMINATIONS, columns: 10, unit: 'Box', plural: 'Boxes' },
  '52 Week Challenge': { boxCount: 52, columns: 6, unit: 'Week', plural: 'Weeks' },
  'Daily Savings Challenge': { boxCount: 365, columns: 10, unit: 'Day', plural: 'Days' },
  'Monthly Savings Challenge': { boxCount: 12, columns: 4, unit: 'Month', plural: 'Months' },
  'Custom Challenge': { boxCount: 24, columns: 6, unit: 'Step', plural: 'Steps' },
};

export const DEFAULT_TARGET = 100000; // ₹1,00,000 per person
export const START_DATE = '2027-01-01';
export const DEADLINE = '2027-12-31';
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function gcdAll(values: number[]): number {
  return values.reduce((acc, v) => gcd(acc, v), 0);
}

function assertPositiveInt(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
}

function shuffle<T>(array: T[], random: () => number): T[] {
  const out = [...array];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const reachabilityCache = new Map<string, Uint8Array>();

/** Weighted integer distribution summing exactly to target. */
export function distributeWeighted({
  count,
  target,
  weights,
  step = 10,
  random = Math.random,
}: {
  count: number;
  target: number;
  weights?: number[];
  step?: number;
  random?: () => number;
}): number[] {
  assertPositiveInt(count, 'boxCount');
  assertPositiveInt(target, 'targetAmount');
  const w = weights || Array(count).fill(1);
  const weightSum = w.reduce((a, b) => a + b, 0);
  const amounts = w.map((value) => Math.max(step, Math.round(((target * value) / weightSum / step)) * step));

  let diff = target - amounts.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (diff !== 0 && guard < count * 500) {
    guard++;
    const direction = diff > 0 ? 1 : -1;
    const candidates: number[] = [];
    for (let i = 0; i < count; i++) {
      if (amounts[i] + direction * step >= step) candidates.push(i);
    }
    if (!candidates.length) break;
    const idx = candidates[Math.floor(random() * candidates.length)];
    const adjustment = Math.sign(diff) * Math.min(Math.abs(diff), step);
    amounts[idx] += adjustment;
    diff -= adjustment;
  }

  if (diff !== 0) {
    const idx = Math.floor(random() * count);
    if (amounts[idx] + diff >= 1) {
      amounts[idx] += diff;
      diff = 0;
    }
  }
  if (diff !== 0) throw new Error('Unable to distribute target exactly across boxes');
  return shuffle(amounts, random);
}

/**
 * Generate `count` amounts from `denominations` summing to exactly `target`.
 * Uses a cached reachability DP so every pick keeps an exact solution reachable,
 * producing a balanced mix of ₹10/₹20/₹50 accent boxes and ₹400/₹500 boxes.
 */
export function generateExactDenominationAmounts({
  count,
  target,
  denominations = [...BOX_DENOMINATIONS],
  random = Math.random,
}: {
  count: number;
  target: number;
  denominations?: readonly number[];
  random?: () => number;
}): number[] {
  assertPositiveInt(count, 'boxCount');
  assertPositiveInt(target, 'targetAmount');
  const D = [...new Set(denominations)].sort((a, b) => a - b);
  if (D.some((d) => !Number.isInteger(d) || d <= 0)) {
    throw new Error('Denominations must be positive integers');
  }

  const min = D[0];
  const max = D[D.length - 1];
  const divisor = gcdAll(D);

  if (count * min > target || count * max < target || target % divisor !== 0) {
    return distributeWeighted({ count, target, weights: Array(count).fill(1), step: divisor, random });
  }

  const DUnits = D.map((d) => d / divisor);
  const targetUnits = target / divisor;
  const stride = targetUnits + 1;
  const key = `${count}|${targetUnits}|${DUnits.join(',')}`;
  let reachable = reachabilityCache.get(key);
  if (!reachable) {
    const minU = Math.min(...DUnits);
    const maxU = Math.max(...DUnits);
    reachable = new Uint8Array((count + 1) * stride);
    reachable[0] = 1;
    for (let left = 1; left <= count; left++) {
      const prev = (left - 1) * stride;
      const curr = left * stride;
      for (let s = left * minU; s <= Math.min(targetUnits, left * maxU); s++) {
        for (const d of DUnits) {
          if (s >= d && reachable[prev + s - d]) {
            reachable[curr + s] = 1;
            break;
          }
        }
      }
    }
    reachabilityCache.set(key, reachable);
  }

  const amounts: number[] = [];
  let remainingUnits = targetUnits;
  for (let left = count; left >= 1; left--) {
    const prev = (left - 1) * stride;
    const feasible = DUnits.filter(
      (d) => d <= remainingUnits && reachable![prev + remainingUnits - d] === 1
    );
    if (!feasible.length) {
      throw new Error('No feasible denomination can satisfy the remaining target');
    }
    const ideal = remainingUnits / left;
    let pickUnits: number;
    if (random() < 0.28) {
      pickUnits = feasible[Math.floor(Math.pow(random(), 1.25) * feasible.length)];
    } else {
      const scored = feasible.map((d) => ({ d, score: Math.abs(d - ideal) + random() * 18 }));
      scored.sort((a, b) => a.score - b.score);
      pickUnits = scored[0].d;
    }
    amounts.push(pickUnits * divisor);
    remainingUnits -= pickUnits;
  }

  const validation = validateChallengeAmounts(amounts, target, { denominations: D, count });
  if (!validation.valid) {
    throw new Error(`Generated invalid challenge: ${validation.errors.join(', ')}`);
  }
  return shuffle(amounts, random);
}

/**
 * Redistribute only UNCOMPLETED boxes, keeping completed boxes fixed and the
 * total of the entire challenge equal to `target`.
 */
export function redistributeRemaining({
  amounts,
  completed,
  target,
  denominations = [...BOX_DENOMINATIONS],
  random = Math.random,
}: {
  amounts: number[];
  completed: boolean[];
  target: number;
  denominations?: readonly number[] | null;
  random?: () => number;
}): number[] {
  assertPositiveInt(target, 'targetAmount');
  if (amounts.length !== completed.length) {
    throw new Error('amounts and completed arrays must have the same length');
  }
  const completedSum = amounts.reduce((sum, amount, i) => (completed[i] ? sum + amount : sum), 0);
  const openIndexes = amounts.map((_, i) => i).filter((i) => !completed[i]);
  const remainingTarget = target - completedSum;

  if (openIndexes.length === 0) {
    if (completedSum !== target) {
      throw new Error('All boxes are completed but their sum does not match the target');
    }
    return [...amounts];
  }

  const generated = generateExactDenominationAmounts({
    count: openIndexes.length,
    target: remainingTarget,
    denominations: denominations === null ? [...BOX_DENOMINATIONS] : denominations,
    random,
  });

  const result = [...amounts];
  openIndexes.forEach((idx, k) => {
    result[idx] = generated[k];
  });

  const validation = validateChallengeAmounts(result, target);
  if (!validation.valid) {
    throw new Error(`Redistribution failed: ${validation.errors.join(', ')}`);
  }
  return result;
}

export function validateChallengeAmounts(
  amounts: number[],
  target: number,
  { denominations = null, count = null }: { denominations?: readonly number[] | null; count?: number | null } = {}
): { valid: boolean; sum: number; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(amounts)) return { valid: false, sum: 0, errors: ['Amounts must be an array'] };
  if (count !== null && amounts.length !== count) {
    errors.push(`Expected ${count} boxes, received ${amounts.length}`);
  }
  if (!Number.isInteger(target) || target <= 0) errors.push('Target must be a positive integer');

  const sum = amounts.reduce((acc, value) => {
    if (!Number.isInteger(value) || value <= 0) {
      errors.push('All box amounts must be positive integers');
    } else if (denominations && !denominations.includes(value)) {
      errors.push(`Amount ${value} is not an allowed denomination`);
    }
    return acc + (Number.isInteger(value) ? value : 0);
  }, 0);

  if (sum !== target) errors.push(`Box total ₹${sum} does not equal target ₹${target}`);
  return { valid: errors.length === 0, sum, errors: [...new Set(errors)] };
}

export function generateChallengeAmounts({
  challengeType,
  targetAmount = DEFAULT_TARGET,
  boxCount,
  denominations,
  customAmounts = null,
  random = Math.random,
}: {
  challengeType: ChallengeType;
  targetAmount?: number;
  boxCount?: number;
  denominations?: readonly number[];
  customAmounts?: number[] | null;
  random?: () => number;
}): number[] {
  assertPositiveInt(targetAmount, 'targetAmount');
  if (!CHALLENGE_TYPES.includes(challengeType)) {
    throw new Error(`Unknown challenge type: ${challengeType}`);
  }
  if (customAmounts && customAmounts.length) {
    const validation = validateChallengeAmounts(customAmounts, targetAmount, { denominations });
    if (!validation.valid) {
      throw new Error(`Custom amounts invalid: ${validation.errors.join(', ')}`);
    }
    return [...customAmounts];
  }

  const defaults = CHALLENGE_DEFAULTS[challengeType];
  const count = boxCount || defaults.boxCount;

  if (challengeType === '250 Box Challenge') {
    return generateExactDenominationAmounts({
      count,
      target: targetAmount,
      denominations: denominations || BOX_DENOMINATIONS,
      random,
    });
  }
  if (challengeType === '52 Week Challenge') {
    return distributeWeighted({
      count,
      target: targetAmount,
      weights: Array.from({ length: count }, (_, i) => i + 1),
      step: 10,
      random,
    });
  }
  if (challengeType === 'Daily Savings Challenge') {
    return distributeWeighted({
      count,
      target: targetAmount,
      weights: Array.from({ length: count }, (_, i) => 70 + (60 * i) / Math.max(count - 1, 1)),
      step: 5,
      random,
    });
  }
  if (challengeType === 'Monthly Savings Challenge') {
    return distributeWeighted({ count, target: targetAmount, weights: Array(count).fill(1), step: 100, random });
  }
  return distributeWeighted({ count, target: targetAmount, weights: Array(count).fill(1), step: 10, random });
}

export function formatINR(value: number | string | undefined | null): string {
  return `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
}
