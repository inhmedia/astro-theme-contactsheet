import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { published, publishedSeries } from './lib/originals';
import { slug } from './lib/slug';

/** A field with nothing after the colon counts as not set, and so does an empty list item. The README's list of fields can be copied and left half empty. */
function withoutBlanks(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() ? value : undefined;
  if (Array.isArray(value)) return value.map(withoutBlanks).filter((item) => item !== undefined);
  if (typeof value !== 'object' || value instanceof Date) return value;
  const fields = Object.entries(value ?? {}).map(([key, field]) => [key, withoutBlanks(field)]).filter(([, field]) => field !== undefined);
  return fields.length ? Object.fromEntries(fields) : undefined;
}
const filledIn = (fields: unknown) => withoutBlanks(fields) ?? {};

const DATE = 'Write a date, such as 2026-02-14.';

/** One folder per series: `src/content/series/<name>/`, with an index.md and its pictures. */
const series = defineCollection({
  loader: publishedSeries(
    glob({
      base: './src/content/series',
      pattern: '*/index.md',
      generateId: ({ entry }) => slug(entry.split('/')[0] ?? entry),
    }),
  ),
  schema: z.preprocess(
    filledIn,
    z.object({
      title: z.string(),
      /** Optional H1, when it should differ from the title tag. */
      heading: z.string().optional(),
      /** One or two sentences, shown on the series page and in meta tags. */
      description: z.string(),
      /** Newest series come first. */
      date: z.union([z.date(), z.string()], { error: DATE }).pipe(z.coerce.date({ error: DATE })),
      /** Shown instead of the year of `date`, e.g. "2025 to 2026". */
      years: z.coerce.string().optional(),
      /** Roll number, printed on the film edge. */
      roll: z.coerce.string().optional(),
      /** Number of the first frame. */
      firstFrame: z.number().int().min(0).default(1),
      /** Film name on the edge, when it differs from the one in site.config.ts. */
      edgeText: z.string().optional(),
      /** File names of the photos to circle. */
      finals: z.array(z.string()).default([]),
      /** The photos to show, in order. Without it, every picture in the folder is used. */
      photos: z.array(z.object({ file: z.string(), alt: z.string().optional(), caption: z.string().optional() })).optional(),
      noindex: z.boolean().default(false),
      /** Left out of the built site, but shown by `npm run dev`. */
      draft: z.boolean().default(false),
    }),
  ),
});

/** Standalone pages such as About. */
const pages = defineCollection({
  loader: published(
    glob({
      base: './src/content/pages',
      pattern: '*.{md,mdx}',
      generateId: ({ entry }) => slug(entry.replace(/\.mdx?$/, '')),
    }),
  ),
  schema: ({ image }) =>
    z.preprocess(
      filledIn,
      z
        .object({
          title: z.string(),
          heading: z.string().optional(),
          /** Shown under the heading and in meta tags. */
          description: z.string().optional(),
          /** A photo above the text. It isn't cropped. */
          image: image().optional(),
          imageAlt: z.string().optional(),
          imageCaption: z.string().optional(),
          /** A strip of every final, above the text. */
          finals: z.boolean().default(false),
          /** The form and email address from site.config.ts, after the text. */
          contact: z.boolean().default(false),
          /** Type of page, for structured data. */
          about: z.boolean().default(false),
          noindex: z.boolean().default(false),
          draft: z.boolean().default(false),
        })
        .refine((page) => !page.image || page.imageAlt?.trim(), { path: ['imageAlt'], error: 'Describe the image in imageAlt.' }),
    ),
});

export const collections = { series, pages };
