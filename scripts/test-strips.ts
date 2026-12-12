/**
 * Strip arrangement rule (8.3.5): 150 builds with all works and 150 with a filter. Counts breaks of
 * the two main rules (a work next to itself in a row, also across the wrap; a work in more than one
 * row) and rows that hold a single work (the known limit). Fails on any break.
 * Run: node scripts/test-strips.ts
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { dealRows, violations, type Pic } from '../src/scripts/app/arrange.ts';

interface Work {
  id: string;
  mediums: string[];
  pics: Pic[];
}
const works: Work[] = readdirSync('portfolio')
  .filter((d) => /^\d+$/.test(d))
  .map((id) => {
    const y = parse(readFileSync(`portfolio/${id}/work.yaml`, 'utf8')) as {
      mediums: string[];
      cover?: string;
      images: { file: string }[];
    };
    const files = y.images.map((i) => i.file);
    const cover = y.cover ?? files[0]!;
    return {
      id,
      mediums: y.mediums,
      pics: [cover, ...files.filter((f) => f !== cover)].map((src) => ({ id, src, ratio: 1 })),
    };
  });
const byId = new Map(works.map((w) => [w.id, w]));

function run(label: string, ids: string[]): void {
  let neighbours = 0;
  let rowsPerWork = 0;
  let single = 0;
  let pictures = 0;
  for (let i = 0; i < 150; i++) {
    const rows = dealRows(ids, (id) => byId.get(id)!.pics);
    const v = violations(rows);
    neighbours += v.neighbours;
    rowsPerWork += v.rowsPerWork;
    single += rows.filter((r) => r.length && new Set(r.map((p) => p.id)).size === 1).length;
    pictures += rows.flat().length;
    // every work gives its cover and at most two more pictures
    for (const id of ids) {
      const mine = rows.flat().filter((p) => p.id === id);
      assert.ok(mine.length >= 1 && mine.length <= 3, `${id}: ${mine.length} pictures`);
      assert.equal(
        mine.filter((p) => p.src === byId.get(id)!.pics[0]!.src).length,
        1,
        `${id}: cover missing`,
      );
    }
  }
  console.log(
    `${label}: ${ids.length} works, 150 builds, ${pictures} pictures placed; next to itself: ${neighbours}; in two rows: ${rowsPerWork}; rows with a single work: ${single}`,
  );
  assert.equal(neighbours, 0);
  assert.equal(rowsPerWork, 0);
}

run(
  'all works',
  works.map((w) => w.id),
);
const medium = 'motion';
run(
  `filter medium=${medium}`,
  works.filter((w) => w.mediums.includes(medium)).map((w) => w.id),
);
console.log('Strip check passed.');
