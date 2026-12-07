import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      year: z.number().int().min(1990).max(2100),
      categories: z.array(z.string()).min(1),
      role: z.string(),
      team: z.string().default('Solo'),
      duration: z.string(),
      tools: z.array(z.string()).default([]),
      /** One sentence. Shown in the index and as the meta description. */
      summary: z.string().max(180),
      status: z.enum(['Live', 'Built', 'Archived', 'Concept', 'Open source']),
      featured: z.boolean().default(false),
      order: z.number().int().default(99),
      accent: z.string().optional(),
      cover: image(),
      coverAlt: z.string(),
      gallery: z
        .array(
          z.object({
            src: image(),
            alt: z.string(),
            caption: z.string().optional(),
            /** Set true to span both gallery columns. */
            wide: z.boolean().default(false),
          })
        )
        .default([]),
      links: z
        .object({
          live: z.string().url().optional(),
          repo: z.string().url().optional(),
        })
        .default({}),
      demo: z
        .object({
          /** Same-origin path or absolute URL shown in the framed iframe. */
          embed: z.string().optional(),
          /** Screenshot shown instead of the frame when the demo refuses framing. */
          poster: image().optional(),
          posterAlt: z.string().optional(),
          label: z.string().optional(),
          note: z.string().optional(),
          /** Desktop frame height; mobile demos use the fixed phone viewport. */
          height: z.number().int().min(320).max(1200).default(680),
          /** Mobile demos open in a phone-sized viewport instead of a browser frame. */
          device: z.enum(['desktop', 'mobile']).default('desktop'),
        })
        .default({}),
    }),
});

export const collections = { projects };