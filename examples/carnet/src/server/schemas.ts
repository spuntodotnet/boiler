// The Zod schemas: one source for the API's validation, the server actions',
// the TypeScript types and the OpenAPI document (through `.meta()`).
import { z } from 'zod'

export const Article = z
  .object({
    slug: z.string().meta({ example: 'rsc-without-next' }),
    title: z.string().meta({ example: 'Server Components without Next.js' }),
    date: z.iso.date().meta({ example: '2026-12-02' }),
    excerpt: z.string().meta({ description: 'The standfirst, shown in lists' }),
    body: z.string().meta({ description: 'The text, paragraphs separated by a blank line' }),
    likes: z.number().int().nonnegative(),
  })
  .meta({ id: 'Article', description: 'An article of the Carnet' })
export type Article = z.infer<typeof Article>

export const ArticleSummary = Article.omit({ body: true }).meta({
  id: 'ArticleSummary',
  description: 'An article, without its text',
})

export const SlugParam = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, { error: 'Invalid article id' })
    .meta({ description: 'The article id', example: 'rsc-without-next' }),
})

export const Likes = z
  .object({ likes: z.number().int().meta({ description: 'The new total' }) })
  .meta({ id: 'Likes' })

export const SubscribeInput = z
  .object({
    email: z.email({ error: 'Invalid email address' }).meta({ example: 'you@example.com' }),
  })
  .meta({ id: 'SubscribeInput' })

export const Subscribers = z
  .object({ count: z.number().int().meta({ description: 'How many subscribers' }) })
  .meta({ id: 'Subscribers' })

export const ApiError = z.object({ error: z.string() }).meta({ id: 'Error' })
