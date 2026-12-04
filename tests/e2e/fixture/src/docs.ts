// The docs of /help: pages written here (no CMS in CI), with what a CMS gives — sub-pages, a mention of another
// page, an image, headings, a toggle, a table.
import { createDocs, staticSource } from '@spunto/boiler/docs'

// a 1×1 PNG
const pixel = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (ch) => ch.charCodeAt(0),
)

export const docs = createDocs({
  source: staticSource(
    [
      {
        id: 'start',
        title: 'Getting started',
        blocks: [
          { id: 's1', type: 'paragraph', indent: 0, text: [{ text: 'Read ' }, { text: 'Billing', mention: 'billing' }, { text: ' next.' }] },
          { id: 's2', type: 'image', indent: 0, fileId: 'pixel', alt: 'A pixel' },
          { id: 's3', type: 'heading', level: 2, indent: 0, text: [{ text: 'Install' }] },
          { id: 's4', type: 'code', indent: 0, code: 'npm i acme', language: 'sh' },
          { id: 's5', type: 'toggle', indent: 0, text: [{ text: 'More' }] },
          { id: 's6', type: 'paragraph', indent: 1, text: [{ text: 'Hidden until opened.' }] },
        ],
        children: [
          {
            id: 'billing',
            title: 'Billing',
            blocks: [
              { id: 'b1', type: 'paragraph', indent: 0, text: [{ text: 'Plans and invoices.' }] },
              { id: 'b2', type: 'table', indent: 0, headerRow: true, rows: [[[{ text: 'Plan' }], [{ text: 'Price' }]], [[{ text: 'Free' }], [{ text: '0' }]]] },
            ],
          },
        ],
      },
    ],
    { pixel: { type: 'image/png', body: pixel } },
  ),
})
