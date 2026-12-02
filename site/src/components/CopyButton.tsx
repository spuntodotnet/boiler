'use client'

import { useRef, useState } from 'react'

/** Copies the code block it sits in. */
export function CopyButton() {
  const button = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState(false)
  return (
    <button
      ref={button}
      type="button"
      className="copy"
      aria-label="Copy the code"
      onClick={async () => {
        const code = button.current?.parentElement?.querySelector('pre')?.innerText ?? ''
        await navigator.clipboard.writeText(code.replace(/\n$/, ''))
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}
