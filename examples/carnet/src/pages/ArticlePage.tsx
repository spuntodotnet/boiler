import { LikeButton } from '../components/LikeButton'
import type { Article } from '../server/schemas'
import { formatDate } from './Layout'

export function ArticlePage({ article }: { article: Article }) {
  return (
    <article className="article">
      <a href="/" className="back">← All articles</a>
      <time dateTime={article.date}>{formatDate(article.date)}</time>
      <h1>{article.title}</h1>
      {article.body.split('\n\n').map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      <LikeButton slug={article.slug} initialLikes={article.likes} />
      <p className="muted">
        The same article as JSON:{' '}
        <a href={`/api/articles/${article.slug}`}>/api/articles/{article.slug}</a>
      </p>
    </article>
  )
}
