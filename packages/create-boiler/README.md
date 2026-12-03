# @spunto/create-boiler

Creates a [Boiler](https://boiler.spunto.net) app: a Hono app whose pages are React Server Components, built by Vite.

```sh
npm create @spunto/boiler@latest my-app
cd my-app
npm run dev
```

`pnpm create @spunto/boiler`, `yarn create @spunto/boiler` and `bun create @spunto/boiler` work too: the dependencies
are installed with the package manager that ran it.

```
create-boiler [folder] [--no-install] [--no-git]
```

| | |
|---|---|
| `folder` | where to create the app (asked when missing); it must not exist, or be empty |
| `--no-install` | don't install the dependencies |
| `--no-git` | don't `git init` (it is skipped anyway inside a Git repository) |

With npm, flags go after `--`: `npm create @spunto/boiler@latest my-app -- --no-install`.

Docs: https://boiler.spunto.net/docs/quickstart · MIT
