// What the session said when the last note was written, and how many were (actions.ts).
export const notes: { by: string; count: number } = { by: '', count: 0 }
// What the actions of action-response.spec.ts did: kept apart from the notes, which other tests count.
export const left: { count: number } = { count: 0 }
