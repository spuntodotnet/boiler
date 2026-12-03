# Kanban — server actions

An example of [Spunto Boiler](https://boiler.spunto.net/docs/examples/kanban): a board whose columns and cards are Server
Components, and whose changes are server actions — from forms that work without JavaScript (add, move with the arrows,
delete) and from drag and drop when JavaScript is there. The same board is a JSON API.

```sh
npx degit spuntodotnet/boiler/examples/kanban my-board && cd my-board
npm install && npm run dev
```

| | |
|---|---|
| `src/pages/BoardPage.tsx` | the board: server components, forms of bound server actions |
| `src/actions.ts` | the server actions (`'use server'`) |
| `src/components/` | the client components: the add form (`useActionState`) and the drag and drop |
| `src/board.ts` | the data, in memory, with its Zod schemas |
| `src/api.ts` | `/api/cards`, at `/api/docs` |
