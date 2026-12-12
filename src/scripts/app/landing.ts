/**
 * Random landing (8.2), without the DOM so it can be tested in Node (scripts/test-landing.ts).
 * Without a hash: cube 3×3 22, 2×2 18, 1×1 8, the same with strips 10 / 8 / 4, room 22, index 8.
 * The last landing is not repeated straight away. Books and the secret room are never a landing.
 */
export type ViewName = 'cube' | 'room' | 'index' | 'books' | 'secret' | 'work';
export interface Landing {
  key: string;
  view: ViewName;
  density?: 1 | 2 | 3;
  strips?: boolean;
  weight: number;
}

export const LANDINGS: readonly Landing[] = [
  { key: 'c3', view: 'cube', density: 3, weight: 22 },
  { key: 'c2', view: 'cube', density: 2, weight: 18 },
  { key: 'c1', view: 'cube', density: 1, weight: 8 },
  { key: 'c3s', view: 'cube', density: 3, strips: true, weight: 10 },
  { key: 'c2s', view: 'cube', density: 2, strips: true, weight: 8 },
  { key: 'c1s', view: 'cube', density: 1, strips: true, weight: 4 },
  { key: 'room', view: 'room', weight: 22 },
  { key: 'index', view: 'index', weight: 8 },
];

/** One weighted draw; `rand` returns [0, 1). */
export function pickWeighted<T>(
  items: readonly T[],
  weight: (x: T) => number,
  rand: () => number,
): T {
  let r = rand() * items.reduce((a, x) => a + weight(x), 0);
  for (const x of items) {
    r -= weight(x);
    if (r < 0) return x;
  }
  return items[items.length - 1]!;
}

export function pickLanding(last: string | null, rand: () => number = Math.random): Landing {
  return pickWeighted(
    LANDINGS.filter((l) => l.key !== last),
    (l) => l.weight,
    rand,
  );
}

/** Coming back to the cube, or Cube in the cube: grid 3×3 40 / 2×2 35 / 1×1 25; crop 65 / whole 35; strips 35 %. */
export function randomCube(rand: () => number = Math.random): {
  density: 1 | 2 | 3;
  fit: 'crop' | 'whole';
  strips: boolean;
} {
  return {
    density: pickWeighted(
      [
        [3, 40],
        [2, 35],
        [1, 25],
      ] as const,
      (x) => x[1],
      rand,
    )[0],
    fit: pickWeighted(
      [
        ['crop', 65],
        ['whole', 35],
      ] as const,
      (x) => x[1],
      rand,
    )[0],
    strips: rand() < 0.35,
  };
}
