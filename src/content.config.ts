import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const site = defineCollection({
  loader: glob({ pattern: '**/*.mdoc', base: './content' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
  }),
});

export const collections = { site };
