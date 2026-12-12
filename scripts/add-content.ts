/**
 * Adds a work, a track or a book from a folder (Stage 6), then runs the data check.
 *   node scripts/add-content.ts work  <folder>   (npm run add-work -- <folder>)
 *   node scripts/add-content.ts track <folder>   (npm run add-track -- <folder>)
 *   node scripts/add-content.ts book  <folder>   (npm run add-book -- <folder>)
 * work:  work.yaml + images + the description (.txt, .md, .docx, or .pdf with a real text layer)
 *        + optional description.en.txt  ->  portfolio/<next free number>/
 * track: track.yaml + one audio file  ->  music/<file> and a new entry in music/playlist.yaml
 * book:  book.yaml + its cover image  ->  books/<folder name>/
 * The description is converted to plain text without changing the wording and printed for review.
 * If anything fails, nothing is left behind. Prints a Markdown report (posted as a comment on the commit by the workflow).
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { parse, stringify } from 'yaml';

const ROOT = process.cwd();
const IMAGE = /\.(jpe?g|png|webp)$/i;
const AUDIO = /\.(mp3|ogg|m4a)$/i;
const MAX_UPLOAD = 25 * 1024 * 1024;

class Problem extends Error {}
const fail = (msg: string): never => {
  throw new Problem(msg);
};
type Data = Record<string, unknown>;

function readYaml(path: string): Data {
  if (!existsSync(path)) fail(`${basename(path)} is missing in the folder`);
  let d: unknown;
  try {
    d = parse(readFileSync(path, 'utf8'));
  } catch (e) {
    fail(`${basename(path)} is not valid YAML: ${(e as Error).message.split('\n')[0]}`);
  }
  if (!d || typeof d !== 'object' || Array.isArray(d))
    fail(`${basename(path)} must hold fields (name: value)`);
  return d as Data;
}
const natural = new Intl.Collator('en', { numeric: true }).compare;
/** Only the line endings and a byte order mark change; the wording, capitals and typos stay. */
const tidy = (s: string) => s.replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\s+$/, '') + '\n';

async function descriptionText(file: string): Promise<string> {
  const ext = extname(file).toLowerCase();
  if (ext === '.txt' || ext === '.md') return tidy(readFileSync(file, 'utf8'));
  if (ext === '.docx') {
    const { default: mammoth } = await import('mammoth');
    // The HTML output keeps line breaks inside a paragraph (the raw text output drops them).
    const { value } = await mammoth.convertToHtml({ path: file });
    const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
    return tidy(
      value
        .replace(/<br\s*\/?>/g, '\n')
        .replace(/<\/(p|h[1-6]|li)>/g, '\n\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&(amp|lt|gt|quot|#39);/g, (_, k: string) => entities[k]!)
        .replace(/\n{3,}/g, '\n\n'),
    );
  }
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)));
  const { text } = await extractText(pdf, { mergePages: true });
  if (text.replace(/\s/g, '').length < 20)
    fail(
      `${basename(file)} has no text layer (a scan?). Send the description as .txt, .md or .docx.`,
    );
  return tidy(text);
}

/** The data check on the whole repository; returns its output, throws with it on failure. */
function check(): string {
  try {
    return execFileSync(process.execPath, [join(ROOT, 'scripts', 'validate-data.ts'), ROOT], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
  } catch (e) {
    const x = e as { stdout?: string; stderr?: string };
    return fail(`${x.stdout ?? ''}${x.stderr ?? ''}`.trim());
  }
}

function sizeCheck(dir: string, files: string[]): void {
  for (const f of files) {
    if (!existsSync(join(dir, f))) fail(`"${f}" (named in the YAML file) is missing in the folder`);
    if (statSync(join(dir, f)).size > MAX_UPLOAD) fail(`"${f}" is larger than 25 MB`);
  }
}

async function addWork(src: string): Promise<string> {
  const files = readdirSync(src).sort(natural);
  const heic = files.find((f) => /\.hei[cf]$/i.test(f));
  if (heic) fail(`"${heic}" is a HEIC photo: export it as JPG first`);
  const w = readYaml(join(src, 'work.yaml'));
  if (w.consent !== true) fail('work.yaml: "consent: true" is missing (the author\'s agreement)');

  const texts = files.filter(
    (f) => /\.(txt|md|docx|pdf)$/i.test(f) && !/\.en\.txt$/i.test(f) && !/^readme/i.test(f),
  );
  const named = texts.filter((f) => /^description\./i.test(f));
  const pick = named.length === 1 ? named : texts;
  if (pick.length !== 1)
    fail(
      pick.length
        ? `more than one description file (${pick.join(', ')}): name the original "description.*"`
        : 'no description file (.txt, .md, .docx or .pdf)',
    );
  const description = await descriptionText(join(src, pick[0]!));
  if (!description.trim()) fail(`${pick[0]} is empty`);

  // Images: the list in work.yaml, or every image in the folder (name order) when the list is missing.
  const listed = Array.isArray(w.images);
  if (!listed) {
    w.images = files
      .filter((f) => IMAGE.test(f) && f !== w.preview)
      .map((file) => ({ file, alt: { cs: '', en: '' } }));
  }
  const images = w.images as Data[];
  const used = [
    ...new Set([
      ...images.map((i) => String(i.file)),
      ...[w.cover, w.preview].filter((f): f is string => typeof f === 'string'),
    ]),
  ];
  sizeCheck(src, used);
  const unused = files.filter((f) => IMAGE.test(f) && !used.includes(f));

  // shortcut: the next number is the highest existing + 1, so deleting the highest work frees its number; keep a list of retired numbers if that ever matters.
  const ids = readdirSync(join(ROOT, 'portfolio')).filter((d) => /^\d+$/.test(d));
  const next = Math.max(0, ...ids.map(Number)) + 1;
  const id = String(next).padStart(Math.max(2, ...ids.map((d) => d.length)), '0');
  const dest = join(ROOT, 'portfolio', id);
  mkdirSync(dest);
  try {
    for (const f of used) copyFileSync(join(src, f), join(dest, f));
    writeFileSync(join(dest, 'description.txt'), description);
    if (existsSync(join(src, 'description.en.txt')))
      writeFileSync(
        join(dest, 'description.en.txt'),
        tidy(readFileSync(join(src, 'description.en.txt'), 'utf8')),
      );
    // work.yaml as it was written (comments kept), unless the image list had to be filled in.
    if (listed) copyFileSync(join(src, 'work.yaml'), join(dest, 'work.yaml'));
    else writeFileSync(join(dest, 'work.yaml'), stringify(w));
    const out = check();
    return [
      `## New work: portfolio/${id}/`,
      `**${String((w.title as Data)?.cs ?? '')}**, ${[w.authors].flat().join(', ')}`,
      `- images: ${images.length} (${images.map((i) => i.file).join(', ')})`,
      unused.length ? `- not used (not in the image list): ${unused.join(', ')}` : '',
      `- description from \`${pick[0]}\` (check that the text is right):`,
      '',
      '```text',
      description.trimEnd(),
      '```',
      '',
      '```text',
      out.trim(),
      '```',
    ]
      .filter((l) => l !== '')
      .join('\n');
  } catch (e) {
    rmSync(dest, { recursive: true, force: true });
    throw e;
  }
}

function seconds(file: string): number | null {
  try {
    const s = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
      { encoding: 'utf8' },
    );
    return Math.round(Number(s.trim())) || null;
  } catch {
    return null; // ffprobe missing
  }
}

function addTrack(src: string): string {
  const t = readYaml(join(src, 'track.yaml'));
  if (t.consent !== true)
    fail('track.yaml: "consent: true" is missing (the musician\'s agreement)');
  const audio = readdirSync(src).filter((f) => AUDIO.test(f));
  if (audio.length !== 1)
    fail(
      audio.length
        ? `more than one audio file (${audio.join(', ')})`
        : 'no audio file (.mp3, .ogg or .m4a)',
    );
  const file = audio[0]!;
  sizeCheck(src, [file]);
  const dest = join(ROOT, 'music', file);
  if (existsSync(dest)) fail(`music/${file} already exists: rename the file`);
  const duration = seconds(join(src, file)) ?? (typeof t.duration === 'number' ? t.duration : null);
  if (!duration)
    fail('the track length could not be read: add "duration" in seconds to track.yaml');
  const entry = {
    title: t.title,
    artist: t.artist,
    file,
    ...(t.spotify ? { spotify: t.spotify } : {}),
    ...(t.soundcloud ? { soundcloud: t.soundcloud } : {}),
    duration,
    consent: true,
  };
  const list = join(ROOT, 'music', 'playlist.yaml');
  const before = readFileSync(list, 'utf8');
  copyFileSync(join(src, file), dest);
  try {
    writeFileSync(list, before.replace(/\s*$/, '\n') + stringify([entry]));
    const out = check();
    return `## New track: music/${file}\n- ${JSON.stringify(t.title)} by ${JSON.stringify(t.artist)}, ${duration} s\n\n\`\`\`text\n${out.trim()}\n\`\`\``;
  } catch (e) {
    writeFileSync(list, before);
    rmSync(dest, { force: true });
    throw e;
  }
}

function addBook(src: string): string {
  const b = readYaml(join(src, 'book.yaml'));
  const cover =
    typeof b.cover === 'string'
      ? b.cover
      : fail('book.yaml: field "cover" (the cover image file) is missing');
  sizeCheck(src, [cover]);
  const slug = basename(resolve(src))
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug)
    fail('the folder name gives no usable book name: use letters, for example "nazev-knihy"');
  const dest = join(ROOT, 'books', slug);
  if (existsSync(dest)) fail(`books/${slug} already exists: rename the folder`);
  mkdirSync(dest);
  try {
    copyFileSync(join(src, 'book.yaml'), join(dest, 'book.yaml'));
    copyFileSync(join(src, cover), join(dest, cover));
    const out = check();
    return `## New book: books/${slug}/\n- ${JSON.stringify(b.title)}\n\n\`\`\`text\n${out.trim()}\n\`\`\``;
  } catch (e) {
    rmSync(dest, { recursive: true, force: true });
    throw e;
  }
}

const [kind, folder] = process.argv.slice(2);
const adders: Record<string, (src: string) => string | Promise<string>> = {
  work: addWork,
  track: addTrack,
  book: addBook,
};
if (!kind || !adders[kind] || !folder) {
  console.error('Usage: node scripts/add-content.ts work|track|book <folder>');
  process.exit(2);
}
if (!existsSync(folder) || !statSync(folder).isDirectory()) {
  console.error(`${folder}: no such folder`);
  process.exit(2);
}
try {
  console.log(await adders[kind](resolve(folder)));
} catch (e) {
  if (!(e instanceof Problem)) throw e;
  console.error(`Could not add the ${kind} from ${folder}:\n${e.message}`);
  process.exit(1);
}
