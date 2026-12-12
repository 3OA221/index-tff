import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { parse } from 'yaml';

// Content folders at the top level (CLAUDE.md 7). Files that must exist and plain error
// messages are checked first by scripts/validate-data.ts; these schemas check field shapes.

const localized = z.object({ cs: z.string().min(1), en: z.string().min(1) }).strict();
const text = z.union([z.string().min(1), localized]);

const person = z.object({ name: z.string().min(1), role: localized.nullable() }).strict();

/** The folder name is the work id: digits only ('01', '20', '105'). */
const works = defineCollection({
  loader: glob({
    pattern: '[0-9]*/work.yaml',
    base: './portfolio',
    generateId: ({ entry }) => entry.split('/')[0]!,
  }),
  schema: ({ image }) =>
    z
      .object({
        title: localized,
        authors: z.array(z.string().min(1)).min(1),
        collaborators: z.array(person),
        credits: z.array(person),
        year: z.number().int().min(2000).max(2100),
        study: z.number().int().min(1).max(4),
        mediums: z.array(z.string().min(1)).min(1),
        format: localized,
        duration: z.string().min(1).nullable(),
        descriptionLang: z.enum(['cs', 'sk']),
        socials: z.array(z.object({ label: z.string().min(1), url: z.url() }).strict()),
        links: z.array(z.object({ label: localized, url: z.url() }).strict()),
        // Alt texts may be empty (7.6: a missing alt text is a warning, shown by validate-data.ts).
        images: z.array(
          z
            .object({ file: image(), alt: z.object({ cs: z.string(), en: z.string() }).strict() })
            .strict(),
        ),
        cover: image().optional(),
        preview: image().optional(),
        hasVideo: z.boolean(),
        videos: z.array(z.string().regex(/^[\w-]{11}$/, 'YouTube video ID')),
        consent: z.literal(true),
      })
      .strict(),
});

const mediums = defineCollection({
  loader: file('portfolio/mediums.yaml'),
  schema: z
    .object({ id: z.string().min(1), cs: z.string().min(1), en: z.string().min(1) })
    .strict(),
});

const books = defineCollection({
  loader: glob({
    pattern: '[!_]*/book.yaml', // not _template
    base: './books',
    generateId: ({ entry }) => entry.split('/')[0]!,
  }),
  schema: ({ image }) =>
    z
      .object({
        title: localized,
        authors: z.string().min(1),
        year: z.number().int(),
        price: z.number().positive().optional(),
        soldOut: z.literal(true).optional(),
        // The cover picture is a flat scan with no photographed edge: the book card adds a soft one.
        flatCover: z.literal(true).optional(),
        isbn: z.string().min(1),
        pages: z.number().int().positive(),
        description: localized,
        credits: z.array(z.object({ role: localized, name: text }).strict()),
        artmap: z.url(),
        cover: image(),
        edge: z.string().regex(/^#[0-9a-f]{6}$/i),
      })
      .strict()
      .refine((b) => b.price !== undefined || b.soldOut, 'price or soldOut: true is required'),
});

const events = defineCollection({
  loader: glob({
    pattern: '*/event.yaml',
    base: './events',
    generateId: ({ entry }) => entry.split('/')[0]!,
  }),
  schema: ({ image }) =>
    z
      .object({
        date: localized,
        strip: localized,
        title: localized,
        who: localized.nullable(),
        rows: z.array(
          z
            .object({
              label: localized,
              lines: z
                .object({ cs: z.array(z.string().min(1)), en: z.array(z.string().min(1)) })
                .strict(),
            })
            .strict(),
        ),
        poster: image().optional(),
      })
      .strict(),
});

/** music/playlist.yaml is a plain list; the id is the position (1, 2, ...). */
const tracks = defineCollection({
  loader: file('music/playlist.yaml', {
    parser: (src) => (parse(src) as object[]).map((t, i) => ({ id: String(i + 1), ...t })),
  }),
  schema: z
    .object({
      id: z.string(),
      title: text,
      artist: text,
      file: z.string().min(1).nullable(),
      spotify: z.url().optional(),
      soundcloud: z.url().optional(),
      duration: z.number().positive(),
      consent: z.boolean(),
    })
    .strict(),
});

export const collections = { works, mediums, books, events, tracks };
