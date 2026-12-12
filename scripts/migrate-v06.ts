/**
 * One-time move of the v0.5 data into the v0.6 content folders (CLAUDE.md 7.1).
 *   node scripts/migrate-v06.ts <prototype folder>
 * - src/content/projects/NN.json -> portfolio/NN/work.yaml, description.txt, description.en.txt
 * - public/img/NN/<file> -> portfolio/NN/<file> with `git mv` (the *-thumb files are removed:
 *   thumbnails are made at build time)
 * - src/content/facets.json -> portfolio/mediums.yaml
 * - prototype js/books.js, js/events.js, js/tracks.js (+ covers, poster) -> books/, events/, music/
 * Repeatable: the output is written from the sources the same way every time, and files
 * already moved are skipped, so a second run changes nothing.
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { stringify } from 'yaml';

const root = process.cwd();
const proto = process.argv[2];
if (!proto || !existsSync(join(proto, 'js', 'books.js'))) {
  console.error('Usage: node scripts/migrate-v06.ts <prototype folder (with js/books.js)>');
  process.exit(1);
}

const yaml = (data: unknown) => stringify(data, { lineWidth: 0 });
function write(path: string, text: string) {
  mkdirSync(join(path, '..'), { recursive: true });
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return;
  writeFileSync(path, text);
  console.log(`wrote ${path.slice(root.length + 1)}`);
}
const gitMv = (from: string, to: string) => execFileSync('git', ['mv', from, to], { cwd: root });
const gitRm = (path: string) => execFileSync('git', ['rm', '-q', path], { cwd: root });

type L = { cs: string; en: string };
interface OldImage {
  src: string;
  thumb: string;
  alt: L;
}
interface OldProject {
  id: string;
  title: L;
  authors: string[];
  collaborators: unknown[];
  credits: unknown[];
  year: number;
  study: number;
  mediums: string[];
  format: L;
  duration: string | null;
  description: { lang: 'cs' | 'sk'; original: string; en: string };
  socials: unknown[];
  links: unknown[];
  media: {
    images: OldImage[];
    cover: { src: string };
    preview?: string;
    hasVideo: boolean;
    videoEmbed: string[];
  };
}

// Works
const projectDir = join(root, 'src', 'content', 'projects');
const file = (p: string) => basename(p);
for (const name of readdirSync(projectDir)
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  const p = JSON.parse(readFileSync(join(projectDir, name), 'utf8')) as OldProject;
  const dir = join(root, 'portfolio', p.id);
  const m = p.media;
  const images = m.images.map((i) => ({ file: file(i.src), alt: i.alt }));
  const cover = file(m.cover.src);
  write(
    join(dir, 'work.yaml'),
    yaml({
      title: p.title,
      authors: p.authors,
      collaborators: p.collaborators,
      credits: p.credits,
      year: p.year,
      study: p.study,
      mediums: p.mediums,
      format: p.format,
      duration: p.duration,
      descriptionLang: p.description.lang,
      socials: p.socials,
      links: p.links,
      images,
      ...(cover !== images[0]?.file ? { cover } : {}),
      ...(m.preview ? { preview: file(m.preview) } : {}),
      hasVideo: m.hasVideo,
      videos: m.videoEmbed,
      consent: true,
    }),
  );
  write(join(dir, 'description.txt'), p.description.original);
  write(join(dir, 'description.en.txt'), p.description.en);

  const imgDir = join(root, 'public', 'img', p.id);
  if (!existsSync(imgDir)) continue;
  for (const f of readdirSync(imgDir).sort()) {
    const from = join(imgDir, f);
    if (f.endsWith('-thumb.webp')) gitRm(from);
    else gitMv(from, join(dir, f));
  }
}

// Mediums
const facets = JSON.parse(readFileSync(join(root, 'src', 'content', 'facets.json'), 'utf8')) as {
  medium: unknown[];
};
write(join(root, 'portfolio', 'mediums.yaml'), yaml(facets.medium));

// Prototype data: the files assign window.TFF_BOOKS / TFF_EVENTS / TFF_TRACKS.
function protoData<T>(js: string, key: string): T[] {
  const window: Record<string, unknown> = {};
  runInNewContext(readFileSync(join(proto!, 'js', js), 'utf8'), { window });
  return window[key] as T[];
}

interface ProtoBook {
  title: L;
  authors: string;
  year: number;
  price?: number | null;
  soldOut?: boolean;
  isbn: string;
  pages: number;
  desc: L;
  credits: unknown[];
  where: Array<{ url: string }>;
  cover: { img: string; edge: string };
}
for (const b of protoData<ProtoBook>('books.js', 'TFF_BOOKS')) {
  const artmap = b.where.find((w) => w.url.includes('artmap'))!.url;
  const dir = join(root, 'books', artmap.split('/').filter(Boolean).pop()!);
  write(
    join(dir, 'book.yaml'),
    yaml({
      title: b.title,
      authors: b.authors,
      year: b.year,
      ...(typeof b.price === 'number' ? { price: b.price } : {}),
      ...(b.soldOut ? { soldOut: true } : {}),
      isbn: b.isbn,
      pages: b.pages,
      description: b.desc,
      credits: b.credits,
      artmap,
      cover: 'cover.webp',
      edge: b.cover.edge,
    }),
  );
  copyFileSync(join(proto, b.cover.img), join(dir, 'cover.webp'));
}

interface ProtoEvent {
  id: string;
  date: L;
  strip: L;
  title: L;
  who: L | null;
  rows: Array<{ k: L; v: { cs: string[]; en: string[] } }>;
  poster: string | null;
}
const eventFolders: Record<string, string> = {
  '1': '2026-12-09-holomek',
  '2': '2027-02-10-vystava',
};
for (const e of protoData<ProtoEvent>('events.js', 'TFF_EVENTS')) {
  const dir = join(root, 'events', eventFolders[e.id] ?? `event-${e.id}`);
  const poster = e.poster && e.poster !== 'placeholder' ? e.poster : null;
  write(
    join(dir, 'event.yaml'),
    yaml({
      date: e.date,
      strip: e.strip,
      title: e.title,
      who: e.who,
      rows: e.rows.map((r) => ({ label: r.k, lines: r.v })),
      ...(poster ? { poster: 'poster.webp' } : {}),
    }),
  );
  if (poster) copyFileSync(join(proto, poster), join(dir, 'poster.webp'));
}

interface ProtoTrack {
  title: string | L;
  artist: string | L;
  src: string | null;
  spotify?: string;
  soundcloud?: string;
  dur: number;
}
write(
  join(root, 'music', 'playlist.yaml'),
  '# Placeholders until the musicians send their tracks: no file, nothing plays.\n' +
    yaml(
      protoData<ProtoTrack>('tracks.js', 'TFF_TRACKS').map((t) => ({
        title: t.title,
        artist: t.artist,
        file: t.src,
        ...(t.spotify ? { spotify: t.spotify } : {}),
        ...(t.soundcloud ? { soundcloud: t.soundcloud } : {}),
        duration: t.dur,
        consent: false,
      })),
    ),
);
console.log('Migration done.');
