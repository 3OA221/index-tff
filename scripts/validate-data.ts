/**
 * Content checks (CLAUDE.md 7.6). Runs before `astro build`; each problem is reported
 * with its folder and field, and any error fails the build.
 *   node scripts/validate-data.ts [root folder]   (default: the current folder)
 * Field shapes are checked again by the schemas in src/content.config.ts.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

const root = process.argv[2] ?? process.cwd();
const errors: string[] = [];
const warnings: string[] = [];
const MAX_IMAGE = 3 * 1024 * 1024;

type Data = Record<string, unknown>;
const dirs = (path: string) =>
  existsSync(path)
    ? readdirSync(path)
        .filter((d) => statSync(join(path, d)).isDirectory())
        .sort()
    : [];

function readYaml(path: string, where: string): unknown {
  if (!existsSync(path)) {
    errors.push(`${where}: file is missing`);
    return undefined;
  }
  try {
    return parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${where}: not valid YAML (${(e as Error).message.split('\n')[0]})`);
    return undefined;
  }
}

function required(d: Data, where: string, fields: string[]) {
  for (const f of fields) if (d[f] === undefined) errors.push(`${where}: field "${f}" is missing`);
}

/** A referenced file must exist next to the YAML file (names are case-sensitive). */
function fileRef(dir: string, name: unknown, where: string, field: string): void {
  if (typeof name !== 'string' || !name) {
    errors.push(`${where}: field "${field}" must be a file name`);
    return;
  }
  const path = join(dir, name);
  if (!existsSync(path)) {
    errors.push(`${where}: ${field} "${name}" is missing in the folder`);
    return;
  }
  if (statSync(path).size > MAX_IMAGE && /\.(webp|jpe?g|png)$/i.test(name)) {
    warnings.push(`${where}: ${field} "${name}" is larger than 3 MB`);
  }
}

// Mediums
const mediumList = readYaml(join(root, 'portfolio', 'mediums.yaml'), 'portfolio/mediums.yaml');
const mediumIds = new Set<string>();
if (Array.isArray(mediumList)) {
  for (const m of mediumList as Data[]) {
    if (typeof m.id !== 'string') errors.push('portfolio/mediums.yaml: an entry has no "id"');
    else if (mediumIds.has(m.id))
      errors.push(`portfolio/mediums.yaml: medium "${m.id}" is listed twice`);
    else mediumIds.add(m.id);
  }
} else if (mediumList !== undefined) errors.push('portfolio/mediums.yaml: must be a list');

// Works: every folder whose name is digits (others, such as _template, are ignored).
const workIds = dirs(join(root, 'portfolio')).filter((d) => /^\d+$/.test(d));
const byNumber = new Map<number, string>();
for (const id of workIds) {
  const dir = join(root, 'portfolio', id);
  const where = `portfolio/${id}/work.yaml`;
  const other = byNumber.get(Number(id));
  if (other) errors.push(`portfolio/${id}: same work number as portfolio/${other}`);
  byNumber.set(Number(id), id);

  const description = ['description.txt', 'description.md'].find((f) => existsSync(join(dir, f)));
  if (!description) errors.push(`portfolio/${id}: description.txt (or .md) is missing`);
  else if (!readFileSync(join(dir, description), 'utf8').trim()) {
    errors.push(`portfolio/${id}/${description}: the description is empty`);
  }

  const w = readYaml(join(dir, 'work.yaml'), where) as Data | undefined;
  if (!w || typeof w !== 'object') continue;
  required(w, where, [
    'title',
    'authors',
    'year',
    'study',
    'mediums',
    'format',
    'descriptionLang',
    'images',
    'hasVideo',
    'videos',
    'consent',
  ]);
  if (w.consent !== true)
    errors.push(`${where}: "consent: true" is missing (the author's agreement)`);
  for (const m of (w.mediums as unknown[]) ?? []) {
    if (!mediumIds.has(String(m)))
      errors.push(`${where}: medium "${m}" is not in portfolio/mediums.yaml`);
  }
  const images = Array.isArray(w.images) ? (w.images as Data[]) : [];
  images.forEach((img, i) => {
    fileRef(dir, img.file, where, `images[${i + 1}].file`);
    const alt = (img.alt ?? {}) as Data;
    for (const l of ['cs', 'en']) {
      if (!alt[l])
        warnings.push(`${where}: images[${i + 1}] "${img.file}" has no alt text in "${l}"`);
    }
  });
  if (w.cover !== undefined) fileRef(dir, w.cover, where, 'cover');
  else if (images.length === 0) errors.push(`${where}: a work without images needs "cover"`);
  if (w.preview !== undefined) fileRef(dir, w.preview, where, 'preview');
  for (const v of (w.videos as unknown[]) ?? []) {
    if (typeof v !== 'string' || !/^[\w-]{11}$/.test(v)) {
      errors.push(
        `${where}: video "${v}" is not a YouTube ID (11 characters, the part after v= in the link)`,
      );
    }
  }
}

// Books
const bookIds = dirs(join(root, 'books')).filter((d) => !d.startsWith('_')); // _template is not a book
for (const id of bookIds) {
  const where = `books/${id}/book.yaml`;
  const b = readYaml(join(root, 'books', id, 'book.yaml'), where) as Data | undefined;
  if (!b || typeof b !== 'object') continue;
  required(b, where, [
    'title',
    'authors',
    'year',
    'isbn',
    'pages',
    'description',
    'credits',
    'artmap',
    'cover',
    'edge',
  ]);
  if (b.price === undefined && b.soldOut !== true)
    errors.push(`${where}: "price" or "soldOut: true" is required`);
  fileRef(join(root, 'books', id), b.cover, where, 'cover');
}

// Events
const eventIds = dirs(join(root, 'events'));
for (const id of eventIds) {
  const where = `events/${id}/event.yaml`;
  const e = readYaml(join(root, 'events', id, 'event.yaml'), where) as Data | undefined;
  if (!e || typeof e !== 'object') continue;
  required(e, where, ['date', 'strip', 'title', 'rows']);
  if (e.poster !== undefined) fileRef(join(root, 'events', id), e.poster, where, 'poster');
}

// Playlist: a track with an audio file is published, so it needs consent.
const tracks = readYaml(join(root, 'music', 'playlist.yaml'), 'music/playlist.yaml');
let trackCount = 0;
if (Array.isArray(tracks)) {
  (tracks as Data[]).forEach((t, i) => {
    const where = `music/playlist.yaml: track ${i + 1}`;
    trackCount++;
    required(t, where, ['title', 'artist', 'duration']);
    if (t.file) {
      fileRef(join(root, 'music'), t.file, where, 'file');
      if (t.consent !== true)
        errors.push(`${where}: "consent: true" is missing (the musician's agreement)`);
    }
  });
} else if (tracks !== undefined) errors.push('music/playlist.yaml: must be a list');

for (const w of warnings) console.warn(`Warning: ${w}`);
if (errors.length) {
  console.error(`Data check failed (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `Data check passed: ${workIds.length} works, ${mediumIds.size} mediums, ${bookIds.length} books, ` +
    `${eventIds.length} events, ${trackCount} tracks.`,
);
