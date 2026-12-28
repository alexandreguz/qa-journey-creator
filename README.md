# QA Journey Creator

Create manual end-to-end test **journeys** in the browser, check them as you write, run them,
and share a single-file checklist with testers.

**Open the app:** https://alexandreguz.github.io/qa-journey-creator/

It is a static web app. Nothing has to be installed, and there is no server: your projects
stay in your browser, and files are read from and saved to your own disk.

> **Status:** early. The foundation is in place: projects, file open and save, validation and
> the journeys format. Next come the form editor, then Run mode and the exported checklist.
> See the [issues](https://github.com/alexandreguz/qa-journey-creator/issues).

## Key ideas

| Term         | Meaning                                                                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Journey**  | A chain of cases that follows **one record** through every place it touches, in the order a tester meets them: a customer signs up in the shop → the API stores the user → the admin lists them → the welcome email arrives. |
| **Stage**    | Cases that happen at the same point of a journey, such as "Sign up" or "Payment".                                                                                                                                            |
| **Case**     | One scenario to run by hand, such as "Pay with a test card".                                                                                                                                                                 |
| **Check**    | One thing to verify in a case, such as "`GET /api/orders/{{ORDER_ID}}` returns `paid`".                                                                                                                                      |
| **Layer**    | Where the tester looks to verify a check: web app, API, admin, email, logs…                                                                                                                                                  |
| **Variable** | A value produced during the run that later checks need, written as `{{ORDER_ID}}`.                                                                                                                                           |
| **Refs**     | Ids of the source test plan (wiki, Jira, TestRail…) a case covers. **Coverage** makes sure every source id is covered.                                                                                                       |
| **Owner**    | Who runs a journey, so testers can split the work.                                                                                                                                                                           |

The file format is described in [docs/format.md](docs/format.md). Existing `journeys.yaml`
files in this format open as they are.

## Using it

1. **Create or open a project** on the home screen: start from scratch, open a `.yaml` or
   `.json` file, import one from a public URL, or open the example.
2. **Review the problems** the app finds: duplicate ids, layers or variables that are not
   declared, `{{VAR}}` typos, source ids no case covers, and more. Each problem says where it is.
3. **Save.** Your work is also kept in the browser automatically, so a closed tab never loses
   it.

### Browser support

| Browser                                  | Open and save                                                                                                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome, Edge and other Chromium browsers | Saves **in place** to the file you opened, and warns if the file changed on disk. You can also link the project folder so coverage and test files are checked. |
| Firefox, Safari                          | Opens with a file picker and saves by **downloading** the file. Coverage files cannot be read, so coverage from files shows as a warning.                      |

The header always says where your next save goes.

YAML comments: saving keeps the `# yaml-language-server: $schema=…` first line, which gives
autocomplete in VS Code. Other comments are removed, and the app asks before doing it.

## Development

Requirements: Node 22 (see `.nvmrc`; Volta users get it automatically).

```bash
npm install
npm run dev          # http://localhost:5173/qa-journey-creator/
```

| Script                               | What it does                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `npm run dev`                        | Development server                                                                          |
| `npm run build`                      | Typecheck and production build to `dist/`                                                   |
| `npm run preview`                    | Serve the production build                                                                  |
| `npm test`                           | Unit and component tests (Vitest)                                                           |
| `npm run test:coverage`              | Tests with coverage; the domain must stay at 90% or more of lines                           |
| `npm run test:e2e`                   | End-to-end and accessibility tests (Playwright; run `npx playwright install chromium` once) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                                                         |
| `npm run format`                     | Prettier                                                                                    |
| `npm run schema`                     | Regenerates `public/schema/journeys.schema.json` and `docs/format.md` from the Zod schema   |

### Architecture

```
src/
  domain/     The journeys format: Zod schema, normalization, validation, ids, YAML/JSON.
              Pure TypeScript, no React or browser APIs (enforced by ESLint), fully unit-tested.
  storage/    IndexedDB (projects, runs) and file access (File System Access API or fallbacks).
  app/        Shell, routing (hash URLs for GitHub Pages), theme, error handling, services.
  features/   Screens: projects (home and project page), editor, run.
```

- **One schema, three uses.** `src/domain/schema.ts` gives the TypeScript types, parses
  imported files at runtime, and generates the published JSON Schema and `docs/format.md`.
  CI fails when the generated files are out of date.
- **Drafts are allowed.** A project can be invalid while it is being written. `normalize`
  never throws, and `validate` reports every problem with a stable code and its exact path.
- **Services through context.** Screens get storage and file access from a React context,
  so component tests use an in-memory database and fake files.

### Deploy

Every push to `main` runs the CI checks and, when they pass, deploys to GitHub Pages
(`.github/workflows/pages.yml`). In the
repository settings, Pages must use **GitHub Actions** as its source.

## License

MIT
