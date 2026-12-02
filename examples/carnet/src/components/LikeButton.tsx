'use client'

import { hc } from 'hono/client'
import { useState } from 'react'
import type { Api } from '../server/api' // types only: nothing of the server is bundled

// A client component: it calls the API with Hono's typed client, whose paths,
// parameters and responses are inferred from the Zod routes.
export function LikeButton(props: { slug: string; initialLikes: number }) {
  const [likes, setLikes] = useState(props.initialLikes)
  const [pending, setPending] = useState(false)

  async function like() {
    setPending(true)
    setLikes((n) => n + 1) // optimistic
    const client = hc<Api>(`${location.origin}/api`)
    const res = await client.articles[':slug'].like.$post({ param: { slug: props.slug } })
    if (res.status === 200) setLikes((await res.json()).likes)
    setPending(false)
  }

  return (
    <button className="like" onClick={like} disabled={pending} aria-label="Like">
      ♥ {likes}
    </button>
  )
}
