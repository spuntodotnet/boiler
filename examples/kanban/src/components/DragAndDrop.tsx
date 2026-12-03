'use client'

import { type ReactNode, useState, useTransition } from 'react'
import type { Status } from '../board'

// Drag and drop, on top of the forms: a column calls the same server action as
// the arrows, and dims until the page that comes back shows the card moved.
export function DropZone(props: { status: Status; move: (id: string, status: Status) => Promise<void>; children: ReactNode }) {
  const [over, setOver] = useState(false)
  const [pending, startTransition] = useTransition()
  return (
    <section
      className="column"
      data-over={over || undefined}
      data-pending={pending || undefined}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('text/x-card')) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const id = e.dataTransfer.getData('text/x-card')
        if (id) startTransition(() => props.move(id, props.status))
      }}
    >
      {props.children}
    </section>
  )
}

// What it wraps (the card's text, its forms) stays a server component.
export function Draggable(props: { id: string; children: ReactNode }) {
  const [dragging, setDragging] = useState(false)
  return (
    <li
      className="card"
      draggable
      data-dragging={dragging || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-card', props.id)
        e.dataTransfer.effectAllowed = 'move'
        setDragging(true)
      }}
      onDragEnd={() => setDragging(false)}
    >
      {props.children}
    </li>
  )
}
