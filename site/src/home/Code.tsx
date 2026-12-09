import { highlightCode } from '@spunto/design-system/docs/highlight'
import { cn } from '@spunto/design-system/marketing'

// A snippet of the home, coloured on the server (shiki, through the design system's `highlightCode`): no
// highlighter goes to the browser. The marketing kit's `CodeBlock` is deliberately plain and `Steps` prints a
// `$` before a command — these are files, so they get their colours and their name. Always on the code
// surface, dark in both themes: styles.css picks shiki's dark colours (`.snippet`).
export async function Code({ code, file, className }: { code: string; file?: string; className?: string }) {
  const html = await highlightCode(code, 'tsx')
  return (
    <figure translate="no" className={cn('snippet m-0 min-w-0', className)}>
      <div className="overflow-hidden rounded-[calc(var(--radius)*2)] border border-white/10 bg-code-surface shadow-[0_24px_60px_-28px_rgb(0_0_0/0.6)]">
        {html ? (
          <div className="night-scroll overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-[1.7] md:text-[13px]" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="night-scroll overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-[1.7] text-stone-200 md:text-[13px]">{code}</pre>
        )}
      </div>
      {file && <figcaption className="mt-2.5 font-mono text-xs text-surface-muted">{file}</figcaption>}
    </figure>
  )
}
