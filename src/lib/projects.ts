import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';

type WorkData = CollectionEntry<'works'>['data'];
export type WorkImage = WorkData['images'][number];
export type Medium = CollectionEntry<'mediums'>['data'];

/** A work with its id (the folder name), resolved cover and description texts. */
export interface Project extends Omit<WorkData, 'cover'> {
  id: string;
  cover: NonNullable<WorkData['cover']>;
  description: { lang: WorkData['descriptionLang']; original: string; en: string | null };
}

const titleCollator = new Intl.Collator('cs');

/** Default order: title A–Z with Czech collation, then id. */
export function compareProjects(a: Project, b: Project): number {
  return titleCollator.compare(a.title.cs, b.title.cs) || a.id.localeCompare(b.id);
}

/** Description texts exactly as written; validate-data.ts makes sure the original exists. */
function readDescription(id: string): { original: string; en: string | null } {
  const dir = join(process.cwd(), 'portfolio', id);
  const original = ['description.txt', 'description.md']
    .map((f) => join(dir, f))
    .find((f) => existsSync(f));
  const en = join(dir, 'description.en.txt');
  return {
    original: original ? readFileSync(original, 'utf8') : '',
    en: existsSync(en) ? readFileSync(en, 'utf8') : null,
  };
}

export async function getProjects(): Promise<Project[]> {
  const entries = await getCollection('works');
  return entries
    .map(({ id, data }) => {
      const cover = data.cover ?? data.images[0]?.file;
      if (!cover) throw new Error(`portfolio/${id}: no cover and no images`);
      return {
        ...data,
        id,
        cover,
        description: { lang: data.descriptionLang, ...readDescription(id) },
      };
    })
    .sort(compareProjects);
}

export async function getMediums(): Promise<Medium[]> {
  return (await getCollection('mediums')).map((e) => e.data);
}

/** Previous and next work in the given order, wrapping at both ends. */
export function neighbours(ordered: Project[], id: string): { prev: Project; next: Project } {
  const i = ordered.findIndex((p) => p.id === id);
  const n = ordered.length;
  return { prev: ordered[(i - 1 + n) % n]!, next: ordered[(i + 1) % n]! };
}

/** Tab title of a work page: "Authors - Title". */
export function workTitle(p: Project): string {
  return `${p.authors.join(', ')} - ${p.title.cs}`;
}

/** Medium labels of a work in one language, in the data's order. */
export function mediumLabels(p: Project, mediums: Medium[], lang: 'cs' | 'en'): string[] {
  return p.mediums.flatMap((id) => {
    const m = mediums.find((x) => x.id === id);
    return m ? [m[lang]] : [];
  });
}
