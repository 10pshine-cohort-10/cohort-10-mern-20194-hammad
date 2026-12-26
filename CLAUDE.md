# CLAUDE.md

Standing rules for every step of the Inkwell Notes App. The full plan is in
[docs/ROADMAP.md](docs/ROADMAP.md); each step there is one branch and one pull request.

## Repos and pull requests

- UPSTREAM (original repo): `10pshine-cohort-10/cohort-10-mern-20194-hammad`.
- My fork: `HammadAjmal10/cohort-10-mern-20194-hammad` (remote `origin`; UPSTREAM is remote `upstream`).
- PRs go from my fork to UPSTREAM `main`:
  `gh pr create --repo 10pshine-cohort-10/cohort-10-mern-20194-hammad --base main --head HammadAjmal10:<branch>`
- Merge mode: **B**. Merge finished branches into my fork's `main` with `--no-ff` and branch the
  next step from it, until I say otherwise.
- CodeRabbit does not auto-review UPSTREAM (it has fewer than 10 stars). Right after opening a
  PR, comment `@coderabbitai review` on it:
  `gh pr comment <N> --repo 10pshine-cohort-10/cohort-10-mern-20194-hammad --body "@coderabbitai review"`
- Never edit `.coderabbit.yaml` (it belongs to the original repo).
- Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`, `refactor:`).

## Language: TypeScript

- Strict mode in both workspaces. No `any` (use `unknown` and narrow it).
- No `// @ts-ignore`; `@ts-expect-error` only with a comment saying why.
- Explicit return types on exported functions.
- Request/response types come from zod schemas with `z.infer`, never written twice.
- Mongoose models are typed with an interface + `Schema<T>` + `Model<T>`.
- React components declare a `Props` type (this replaces PropTypes).
- Shared API response types live in `backend/src/types/api.ts` and `frontend/src/types/`.
- `npm run typecheck` must pass before every commit.

## Stack

- Backend: Express 4 (`express@4`, never upgrade to 5) + Mongoose 9 (9.13.4+, for driver security fixes), run with `tsx` in dev and
  built with `tsc` to `dist/` (CommonJS output).
- Frontend: React + Vite (react-ts), React Router, Context API, axios.
- Tests: Mocha/Chai/Sinon on the backend (`mongodb-memory-server` for integration tests),
  Jest + React Testing Library on the frontend (not Vitest).
- Logging: Pino. Quality: ESLint (typescript-eslint), Prettier, SonarQube.
- TypeScript is pinned to 5.x because typescript-eslint does not support 7.x yet.

## Backend architecture

- Layers: routes -> middlewares (validate/auth) -> controllers (HTTP only) -> services
  (business logic, no req/res) -> repositories (the ONLY layer touching Mongoose models).
- Repositories and services are factories that take their dependencies
  (e.g. `createNoteRepository(NoteModel)`), so tests can pass fakes.
- Every note/label query is scoped by the logged-in user's id.
- Async controllers are wrapped in `asyncHandler`; throw `AppError` subclasses and let the
  global `errorHandler` respond.
- Validate input with zod schemas in `validators/` through the `validate` middleware.
- Sanitize note HTML on the server (`utils/sanitize.ts`) before saving.
- Response shape: `{ success: true, data }` or
  `{ success: false, error: { code, message, details }, requestId }`.

## Logging

- Use the shared pino logger, never `console.log`.
- User activities: `req.log.info({ userId, noteId, action }, 'note.created')`.
- Never log passwords, tokens, cookies or note content.

## Frontend

- Only `frontend/src/config.ts` reads `import.meta.env`.
- No React file over ~300 lines; split into components.
- Render note HTML only through `utils/sanitizeHtml.ts` (DOMPurify).

## Tests

- Every backend change gets Mocha tests (controller/service/repository as relevant).
- Every React component/page gets a Jest test.
- Coverage target: 80% or more on both sides.

## Housekeeping

- Keep `backend/.env.example`, `frontend/.env.example` and `docs/db-schema.md` current.
- Before finishing: `npm run typecheck`, `npm run lint`, `npm test`.
- End every task with a summary of what was built and the files changed.
