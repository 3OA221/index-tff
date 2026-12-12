/**
 * The image strips' arrangement (8.3.5), without the DOM so it can be tested in Node
 * (scripts/test-strips.ts). Rules: a work never stands next to itself in a row, also across the wrap
 * and inside repeats; a work is in one row at a time; the works are dealt over the four rows at
 * random on every build; each work gives its cover and up to two more pictures; within a row the
 * next picture is taken from the work with the most pictures left that is not the last placed (and
 * for the final picture not the first), several tries, the first valid order wins.
 */
export interface Pic {
  id: string;
  src: string;
  ratio: number;
}

export const ROWS = 4;

export function shuffle<T>(a: T[], rand: () => number = Math.random): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** `pics(id)` gives the cover first, then the other pictures. */
export function dealRows(
  ids: string[],
  pics: (id: string) => Pic[],
  rand: () => number = Math.random,
): Pic[][] {
  const rows: string[][] = Array.from({ length: ROWS }, () => []);
  shuffle(ids.slice(), rand).forEach((id, i) => rows[i % ROWS]!.push(id));
  return rows.map((r) => {
    const groups = r.map((id) => {
      const [cover, ...rest] = pics(id);
      return cover ? [cover, ...shuffle(rest, rand)].slice(0, 3) : [];
    });
    // A ring with no work next to itself exists only if no work has more than half the pictures:
    // the largest work gives up extra pictures (never its cover) until that holds.
    for (;;) {
      const total = groups.reduce((a, g) => a + g.length, 0);
      const big = groups.reduce((a, g) => (g.length > a.length ? g : a), [] as Pic[]);
      if (big.length < 2 || 2 * big.length <= total) break;
      big.pop();
    }
    return arrange(groups, rand);
  });
}

export function arrange(groups: Pic[][], rand: () => number = Math.random): Pic[] {
  const total = groups.reduce((a, g) => a + g.length, 0);
  let best: Pic[] = [];
  for (let tries = 0; tries < 30; tries++) {
    const left = shuffle(
      groups.map((g) => shuffle(g.slice(), rand)),
      rand,
    );
    const out: Pic[] = [];
    while (out.length < total) {
      const last = out.at(-1)?.id;
      const first = out[0]?.id;
      const final = out.length === total - 1;
      const ok = left.filter(
        (g) => g.length && g[0]!.id !== last && !(final && g[0]!.id === first),
      );
      if (!ok.length) break;
      const most = Math.max(...ok.map((g) => g.length));
      const top = ok.filter((g) => g.length === most);
      out.push(top[Math.floor(rand() * top.length)]!.pop()!);
    }
    if (out.length === total) return out;
    // shortcut: with a single work in the row no valid order exists; the last try is used as it is.
    best = out.concat(left.flat());
  }
  return best;
}

/** Breaks of the two main rules in one build (for the test). */
export function violations(rows: Pic[][]): { neighbours: number; rowsPerWork: number } {
  let neighbours = 0;
  for (const r of rows) {
    if (new Set(r.map((p) => p.id)).size < 2) continue; // the known limit: a row with one work
    r.forEach((p, i) => {
      if (p.id === r[(i + 1) % r.length]!.id) neighbours++;
    });
  }
  const rowsOf = new Map<string, number>();
  for (const r of rows)
    for (const id of new Set(r.map((p) => p.id))) rowsOf.set(id, (rowsOf.get(id) ?? 0) + 1);
  return { neighbours, rowsPerWork: [...rowsOf.values()].filter((n) => n > 1).length };
}
