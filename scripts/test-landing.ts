/**
 * Landing weights (8.2): 1,000 draws without a previous landing and 1,000 chained draws (the last
 * landing never repeats). Prints the counts and fails if a draw repeats or a weight is far off.
 * Run: node scripts/test-landing.ts
 */
import assert from 'node:assert/strict';
import { LANDINGS, pickLanding, randomCube } from '../src/scripts/app/landing.ts';

const N = 1000;
const total = LANDINGS.reduce((a, l) => a + l.weight, 0);
const fresh = new Map<string, number>();
const chained = new Map<string, number>();
let last: string | null = null;
for (let i = 0; i < N; i++) {
  const a = pickLanding(null).key;
  fresh.set(a, (fresh.get(a) ?? 0) + 1);
  const b: string = pickLanding(last).key;
  assert.notEqual(b, last, 'a landing repeated straight away');
  chained.set(b, (chained.get(b) ?? 0) + 1);
  last = b;
}
console.log('key     weight  expected  fresh  chained');
for (const l of LANDINGS) {
  const exp = (N * l.weight) / total;
  const got = fresh.get(l.key) ?? 0;
  console.log(
    `${l.key.padEnd(8)}${String(l.weight).padStart(6)}${exp.toFixed(1).padStart(10)}${String(got).padStart(7)}${String(chained.get(l.key) ?? 0).padStart(9)}`,
  );
  // 5 standard deviations of a binomial count: fails only on a real error, not on chance.
  const sd = Math.sqrt(N * (l.weight / total) * (1 - l.weight / total));
  assert.ok(
    Math.abs(got - exp) < 5 * sd,
    `${l.key}: ${got} draws, expected about ${exp.toFixed(0)}`,
  );
}
const cubes = { d1: 0, d2: 0, d3: 0, crop: 0, whole: 0, strips: 0 };
for (let i = 0; i < N; i++) {
  const c = randomCube();
  cubes[`d${c.density}` as const]++;
  cubes[c.fit]++;
  if (c.strips) cubes.strips++;
}
console.log(
  'randomCube over 1000:',
  cubes,
  '(expected d3 400, d2 350, d1 250, crop 650, whole 350, strips 350)',
);
console.log('Landing check passed.');
