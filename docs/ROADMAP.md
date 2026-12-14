# Notes App: Complete Build Roadmap (10Pearls Shine, MERN + TypeScript) · v3

**Repo:** `cohort-10-mern-20194-hammad` (your fork, cloned locally)
**Final deadline:** Mon, Jan 11, 2027, 11:59 PM
**Tooling:** VS Code + Claude Code, GitHub CLI (`gh`, logged in as `HammadAjmal10`)
**Language:** TypeScript (backend and frontend)
**Database:** MongoDB + Mongoose
**Original repo (UPSTREAM):** `10pshine-cohort-10/cohort-10-mern-20194-hammad`
**Plan size:** 31 steps. Each step = 1 branch = 1 pull request.

> **How to use this:** there are no dates. Do the steps in order, and start the next one as soon as the previous one is pushed and its PR is open. You can do 1 step or 6 steps in a day. **After step 11 you have a working demo**, and after step 14 every _required_ item in the assignment is done. Everything after that is extra polish and features.

> Working name in this doc: **Inkwell**. Pick your own name, logo and accent color. Do not reuse "Jotter", its lightbulb logo or its orange branding, because mentors compare submissions.

---

## Table of contents

0. [What changed in v3](#0-what-changed-in-v3)
1. [Step 0: let Claude Code set up your PC](#1-step-0-let-claude-code-set-up-your-pc)
2. [Decisions and flags](#2-decisions-and-flags)
3. [Lessons from the Jotter repo](#3-lessons-from-the-jotter-repo)
4. [Tech stack](#4-tech-stack)
5. [Full directory structure (created in step 1)](#5-full-directory-structure-created-in-step-1)
6. [MongoDB data model](#6-mongodb-data-model)
7. [API surface](#7-api-surface)
8. [The per-step submission loop](#8-the-per-step-submission-loop)
9. [Reusable Claude Code prompts](#9-reusable-claude-code-prompts)
10. [Demo checkpoints](#10-demo-checkpoints)
11. [The 31 steps](#11-the-31-steps)
12. [Spec coverage checklist](#12-spec-coverage-checklist)
13. [Final submission checklist](#13-final-submission-checklist)

---

## 0. What changed in v3

**v3 (TypeScript):**

- **TypeScript everywhere**: `.ts` on the backend, `.tsx` on the frontend. The original repo's `.coderabbit.yaml` flags missing TypeScript types as HIGH, so plain JavaScript would get HIGH findings on every PR. See Flag 6.
- **Express pinned to v4** (`express@4`). Plain `npm i express` now installs Express 5, where `req.query` can't be overwritten, which would break the step 3 validation middleware.
- **Node 24** in `.nvmrc` and CI, to match your PC (Node 24 is the current LTS).
- UPSTREAM is filled in: `10pshine-cohort-10/cohort-10-mern-20194-hammad`.
- The mentor message now also asks whether TypeScript is fine.

**v2:**

- **MongoDB + Mongoose** instead of MySQL. The assignment overview allows "SQL database or MongoDB". (The tech stack list says MySQL, so mention in your README that you chose MongoDB under the overview's allowance. See Flag 1.)
- **No calendar.** Steps run back-to-back, as fast as you can go.
- **Demo-first order.** Auth, notes CRUD, dashboard and rich-text editor come first, so steps 1 to 11 give you a demo-ready app.
- **Step 0** tells your local Claude Code how to install Node, Docker etc. and run commands on your PC without asking every time.
- **Section 3** lists what to copy and what to do better than your friend's Jotter repo (I read through it).

---

## 1. Step 0: let Claude Code set up your PC

I can't control your PC from this chat, but **Claude Code in your VS Code can**, because it runs on your machine. You give it permission once, and then it can install tools and run commands for the whole project.

### 1a. Give Claude Code permission to run project commands

In your repo folder, create `.claude/settings.local.json` (this file stays on your PC; step 1 adds it to `.gitignore`). You can paste this whole block into Claude Code and say _"create this file"_:

```json
{
  "permissions": {
    "defaultMode": "acceptEdits",
    "allow": [
      "Bash(npm *)",
      "Bash(npx *)",
      "Bash(node *)",
      "Bash(git *)",
      "Bash(gh *)",
      "Bash(docker *)",
      "Bash(winget *)",
      "PowerShell(npm *)",
      "PowerShell(npx *)",
      "PowerShell(node *)",
      "PowerShell(git *)",
      "PowerShell(gh *)",
      "PowerShell(docker *)",
      "PowerShell(winget *)"
    ],
    "deny": [
      "Bash(git *--force*)",
      "Bash(git * -f*)",
      "Bash(git *--hard*)",
      "Bash(git *push*+*)",
      "PowerShell(git *--force*)",
      "PowerShell(git * -f*)",
      "PowerShell(git *--hard*)",
      "PowerShell(git *push*+*)",
      "Read(./.env)",
      "Read(./backend/.env)"
    ]
  }
}
```

What this does:

- `acceptEdits` lets Claude Code create and edit files in the repo without asking each time.
- The `allow` list lets it run npm, git, gh, docker, node and winget commands without asking.
- The `deny` list blocks any git command containing `--force`, `-f` or `--hard`, and any push with a `+branch` refspec, wherever they appear (so `git -C . reset --hard` is caught too). That covers force-pushes, hard resets, `git clean -f` and `git checkout -f`, the git commands that can lose your work. Pattern rules are a safety net, not a guarantee: still review any push, reset or clean Claude Code proposes.
- The `Read` rules stop Claude Code's file-reading tool from opening `.env`, but they are **not** a secret boundary: allowed commands such as `node` or `npm` can still read the file. Never paste secrets into the chat, and keep production secrets out of this machine's `.env`. What keeps `.env` files **out of git** is `.gitignore`, which step 1 sets up. Check `git status` never lists a `.env` file before you commit.

Rule syntax is from the [Claude Code permissions docs](https://code.claude.com/docs/en/permissions). Restart the Claude Code session after saving. Claude Code also has a "bypass permissions" mode with zero prompts, but the docs recommend it only inside containers or VMs, so I don't recommend it on your own laptop.

### 1b. Setup prompt (paste into Claude Code)

```text
Set up my Windows PC for a MERN project. For each tool, first check whether it is
installed and its version, and only install or upgrade what is missing or too old.
Use winget where possible and tell me before anything needs a restart.
1. Node.js 24 LTS and npm (I already have v24).   winget id: OpenJS.NodeJS.LTS
2. Git for Windows.                                winget id: Git.Git
3. GitHub CLI (already installed; just confirm `gh auth status`).
4. Docker Desktop (needed for SonarQube later).    winget id: Docker.DockerDesktop
5. MongoDB Compass (GUI to look at my data).       winget id: MongoDB.Compass.Full
6. mongosh (Mongo shell).                          winget id: MongoDB.Shell
Then in this repo:
7. Run `git remote -v`, then add the original repo as the `upstream` remote and fetch it:
   git remote add upstream https://github.com/10pshine-cohort-10/cohort-10-mern-20194-hammad.git
   git fetch upstream
8. Show me `git log --oneline -5` and list what files already exist.
Finish with a table: tool, version, status.
```

What you still do by hand:

- Click **Yes** on Windows admin (UAC) pop-ups during installs.
- Docker Desktop may ask you to enable WSL 2 and restart once.
- Create a free **MongoDB Atlas** cluster (see Flag 2), because that needs your browser sign-in.

---

## 2. Decisions and flags

### Flag 1: MongoDB vs the spec wording

The assignment says "SQL database **or MongoDB** integration" in the overview, but lists MySQL in the tech stack and titles one feature "MySQL or PostgreSQL Database". You chose MongoDB, which the overview allows, and your friend's MongoDB project shows it's used in this program. To be safe:

- Add one line to your README: _"Database: MongoDB (the project overview allows SQL or MongoDB)."_
- The "design a database schema" item is still graded. Section 6 gives you a real schema: Mongoose schemas with validation, references, indexes (including a text index and a TTL index), and a `docs/db-schema.md`.

### Flag 2: Where MongoDB runs

**Recommended: MongoDB Atlas free tier (M0).** Nothing to install, works on any laptop, and your demo works anywhere. Sign up at mongodb.com/atlas, create a free cluster, create a database user, allow your IP (or `0.0.0.0/0` for the demo), and copy the connection string into `backend/.env` as `MONGODB_URI`.

**Alternative:** local MongoDB in Docker (`docker-compose.yml` in step 2 includes a `mongo:7` service). Use it if your internet is unreliable.

**Tests never touch Atlas.** They use `mongodb-memory-server` (an in-memory MongoDB that downloads once) or fake models.

### Flag 3: Ask your mentor how PRs get merged (send today)

With 31 PRs, it matters whether the mentor **merges** each PR into the original repo:

- **Mode A (mentor merges each PR):** sync your fork's `main` from upstream after each merge and branch the next step from it. Every PR shows only its own changes.
- **Mode B (PRs stay open for review only):** merge each finished branch into **your fork's** `main` yourself, and branch the next step from it. Later PRs will also show earlier unmerged work. Still fine.

Message to send:

> Hi! Two quick questions about the Notes App:
>
> 1. I'm submitting in small PRs, one feature per branch (around 30). Will you merge each PR into the original repo after review, or should I keep them open and build each new branch on top of the previous one?
> 2. Is TypeScript fine for this project? I'm planning TypeScript for both the Node backend and the React frontend.
>
> Thanks!

Use **Mode B** until they answer. Both modes are in section 8.

### Flag 4: Graded items that are easy to miss

- Pino logs for **HTTP request and response**, **errors**, **important events**, and **user activities** (`userId` + action on login, create, update, delete).
- **Global** exception middleware, with exceptions logged through Pino.
- Mocha/Chai tests for **controllers, services AND the data-access layer** (repositories).
- **Jest** for the frontend (not Vitest, even though Vite is the bundler).
- **SonarQube** with JS/TS rules configured.
- **Git branching and merging**: your 31 well-named branches and PRs are the evidence.
- Optional spec extras: **Socket.IO real-time**, **export/import**, **search and filter**. All in the plan.

### Flag 5: Understand your code

Your mentor reviews _you_, not Claude Code. After each step, read the diff and run the "Explain" prompt (9.4). For the demo, be ready to explain the request flow, auth, and error handling. With TypeScript, also be ready to explain `interface` vs `type`, generics like `Request<Params, ResBody, ReqBody>`, and how `z.infer` turns a zod schema into a type.

### Flag 6: TypeScript and the original repo's CodeRabbit config

The original repo ships a `.coderabbit.yaml` (from 10PShine; **don't edit it**). It tells CodeRabbit to:

- flag missing TypeScript types as **HIGH**, so the project is TypeScript;
- flag `async`/`await` without `try/catch` as MEDIUM. Our controllers use `asyncHandler`, which forwards errors to the global error middleware, so that's handled. If CodeRabbit still flags it, reply on the PR once: _"Errors are forwarded by asyncHandler to the global errorHandler middleware (see src/utils/asyncHandler.ts)."_ Since it's MEDIUM, it doesn't block you;
- check prop validation on React components. TypeScript props interfaces cover this, so you don't need PropTypes.

How TypeScript runs here: you write `.ts`/`.tsx`. On the backend, `tsx` runs TypeScript directly in development and `tsc` compiles to `dist/` for production. On the frontend, Vite handles TypeScript out of the box. `tsc --noEmit` (the `typecheck` script) checks types on every PR in CI. Node and the browser still run plain JavaScript in the end; the types are checked and removed at build time.

If your mentor answers "JavaScript only", tell Claude Code to convert. Early on that's quick.

---

## 3. Lessons from the Jotter repo

I read [github.com/ajawad06/jotter](https://github.com/ajawad06/jotter). It's a solid reference for scope. Copy the good patterns, and do these things better, because CodeRabbit and SonarQube will flag them:

| Area                | What Jotter does                                                                                                                          | What you do                                                                                                                           |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Testable data layer | Repositories are factories that take the Mongoose model (`createNoteRepository(Model)`), so tests pass a fake model. **Good, copy this.** | Same pattern for every repository and service.                                                                                        |
| Repo layout         | npm workspaces, `backend/` + `frontend/`, Sonar via Docker Compose with a Postgres DB, GitHub Actions CI. **Good.**                       | Same.                                                                                                                                 |
| Frontend size       | One `DashboardPage.jsx` of **about 2,700 lines** holds almost the whole UI. Sonar flags this as high complexity, and it's hard to review. | Split into small components (`NoteCard`, `NotesGrid`, `NoteEditorModal`, `Sidebar`...) and a `NotesContext`. No file over ~300 lines. |
| Auth token          | JWT stored in `localStorage` (readable by any injected script).                                                                           | JWT in an **httpOnly cookie**.                                                                                                        |
| Rich text safety    | Note HTML rendered with `dangerouslySetInnerHTML` and **no sanitizing** on either side (XSS risk; CodeRabbit marks this CRITICAL).        | `sanitize-html` on the server before saving and `DOMPurify` before rendering.                                                         |
| Editor              | `react-quill`, which is unmaintained and breaks on React 19.                                                                              | **TipTap**.                                                                                                                           |
| Config              | Falls back to `"dev_jwt_secret"` if `JWT_SECRET` is missing.                                                                              | Validate env with `zod` and **refuse to start** without a strong secret.                                                              |
| Error responses     | `{ success, message }` only.                                                                                                              | `{ success, error: { code, message, details }, requestId }` so logs and responses can be matched.                                     |
| Logger              | Redacts only the `Authorization` header.                                                                                                  | Also redact cookies, passwords, tokens, password hashes.                                                                              |
| Input validation    | Manual checks in controllers.                                                                                                             | `zod` schemas + a `validate` middleware, plus Mongoose `sanitizeFilter` against query injection.                                      |
| Labels              | Plain strings copied onto each note.                                                                                                      | A `labels` collection with ids, so rename and delete work properly.                                                                   |

---

## 4. Tech stack

| Layer          | Choice                                                                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo       | npm workspaces (`backend`, `frontend`)                                                                                                                                              |
| Language       | **TypeScript 5** (strict mode), `typescript-eslint`                                                                                                                                 |
| Backend        | Node.js 24 LTS, **Express 4** (`express@4` + `@types/express@4`), `tsx` for dev, `tsc` build to `dist/` (CommonJS output)                                                           |
| Database       | MongoDB (Atlas M0 or Docker `mongo:7`), **Mongoose 9** (9.13.4+; every 8.x bundles a MongoDB driver with critical advisories)                                                       |
| Validation     | `zod` (schemas also give the TypeScript types via `z.infer`)                                                                                                                        |
| Auth           | `bcryptjs`, `jsonwebtoken`, httpOnly cookie, `cookie-parser`                                                                                                                        |
| Logging        | `pino`, `pino-http`, `pino-pretty` (dev only)                                                                                                                                       |
| Rich text      | TipTap (frontend), `sanitize-html` (backend), `dompurify` (frontend)                                                                                                                |
| Frontend       | React + Vite (`react-ts` template), React Router, Context API, `axios`                                                                                                              |
| Drag and drop  | `@dnd-kit/core`, `@dnd-kit/sortable`                                                                                                                                                |
| Real-time      | `socket.io`, `socket.io-client`                                                                                                                                                     |
| Scheduled jobs | `node-cron` (trash purge, reminders)                                                                                                                                                |
| Email          | `nodemailer` (dev uses a local mail catcher; links are never logged)                                                                                                                |
| Uploads        | `multer` + `cloudinary`                                                                                                                                                             |
| AI             | Groq API (OpenAI-compatible, tool calling)                                                                                                                                          |
| Security       | `helmet`, `express-rate-limit`, `cors`                                                                                                                                              |
| API docs       | `swagger-jsdoc`, `swagger-ui-express` at `/api/docs`                                                                                                                                |
| Backend tests  | `mocha` (running `.ts` through `tsx`), `chai@4`, `sinon`, `sinon-chai`, `chai-as-promised`, `supertest`, `mongodb-memory-server`, `c8`, plus `@types/*` for each                    |
| Frontend tests | `jest`, `babel-jest` with `@babel/preset-typescript`, `@types/jest`, `jest-environment-jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` |
| Quality        | SonarQube (Docker), ESLint, Prettier, GitHub Actions                                                                                                                                |

---

## 5. Full directory structure (created in step 1)

Step 1 creates **every folder below** with a `.gitkeep`, so later steps only add files. The number after a file is the step that writes it.

```text
cohort-10-mern-20194-hammad/
├── .claude/
│   └── settings.local.json                 # 0 (git-ignored, your PC only)
├── .github/
│   ├── workflows/
│   │   └── ci.yml                          # 4
│   └── pull_request_template.md            # 1
├── backend/
│   ├── src/
│   │   ├── types/
│   │   │   ├── express.d.ts                # 5: adds req.user to Express's Request
│   │   │   └── api.ts                      # 3: ApiSuccess<T>, ApiError response types
│   │   ├── app.ts                          # 2: builds the Express app (no listen)
│   │   ├── server.ts                       # 2: connects DB, starts HTTP (+ Socket.IO in 23)
│   │   ├── config/
│   │   │   ├── env.ts                      # 2: zod-validated env
│   │   │   ├── logger.ts                   # 2: pino + redaction
│   │   │   ├── swagger.ts                  # 30
│   │   │   ├── cloudinary.ts               # 26
│   │   │   └── mailer.ts                   # 24
│   │   ├── db/
│   │   │   ├── connect.ts                  # 2: mongoose connect/disconnect + events
│   │   │   └── seed.ts                     # 11: demo user + notes
│   │   ├── models/
│   │   │   ├── user.model.ts               # 5
│   │   │   ├── note.model.ts               # 8 (fields used by 15, 17-20, 26)
│   │   │   ├── label.model.ts              # 18
│   │   │   └── authToken.model.ts          # 24 (TTL index)
│   │   ├── repositories/                   # data-access layer: only place that touches models
│   │   │   ├── user.repository.ts          # 5
│   │   │   ├── note.repository.ts          # 8
│   │   │   ├── label.repository.ts         # 18
│   │   │   └── authToken.repository.ts     # 24
│   │   ├── services/                       # business logic, no req/res
│   │   │   ├── auth.service.ts             # 5
│   │   │   ├── note.service.ts             # 8
│   │   │   ├── user.service.ts             # 12
│   │   │   ├── label.service.ts            # 18
│   │   │   ├── exportImport.service.ts     # 22
│   │   │   ├── realtime.service.ts         # 23
│   │   │   ├── email.service.ts            # 24
│   │   │   ├── upload.service.ts           # 26
│   │   │   ├── ai.service.ts               # 27
│   │   │   └── assistant/
│   │   │       ├── assistant.service.ts    # 28
│   │   │       └── tools.ts                # 28
│   │   ├── controllers/
│   │   │   ├── health.controller.ts        # 2
│   │   │   ├── auth.controller.ts          # 5
│   │   │   ├── note.controller.ts          # 8
│   │   │   ├── user.controller.ts          # 12
│   │   │   ├── label.controller.ts         # 18
│   │   │   ├── exportImport.controller.ts  # 22
│   │   │   ├── attachment.controller.ts    # 26
│   │   │   └── ai.controller.ts            # 27, 28
│   │   ├── routes/
│   │   │   ├── index.ts                    # 2: mounts all under /api
│   │   │   ├── health.routes.ts            # 2
│   │   │   ├── auth.routes.ts              # 5
│   │   │   ├── note.routes.ts              # 8
│   │   │   ├── user.routes.ts              # 12
│   │   │   ├── label.routes.ts             # 18
│   │   │   └── ai.routes.ts                # 27
│   │   ├── middlewares/
│   │   │   ├── requestLogger.ts            # 2: pino-http
│   │   │   ├── errorHandler.ts             # 3: global exception handler
│   │   │   ├── notFound.ts                 # 3
│   │   │   ├── validate.ts                 # 3: zod
│   │   │   ├── auth.ts                     # 5: requireAuth
│   │   │   ├── upload.ts                   # 26: multer
│   │   │   └── rateLimiter.ts              # 29
│   │   ├── validators/
│   │   │   ├── common.schemas.ts           # 3: objectId, pagination
│   │   │   ├── auth.schemas.ts             # 5
│   │   │   ├── note.schemas.ts             # 8
│   │   │   ├── user.schemas.ts             # 12
│   │   │   └── label.schemas.ts            # 18
│   │   ├── jobs/
│   │   │   ├── purgeTrash.job.ts           # 15
│   │   │   └── reminders.job.ts            # 20
│   │   ├── sockets/
│   │   │   └── index.ts                    # 23
│   │   └── utils/
│   │       ├── AppError.ts                 # 3
│   │       ├── asyncHandler.ts             # 3
│   │       ├── jwt.ts                      # 5
│   │       ├── cookies.ts                  # 5
│   │       ├── sanitize.ts                 # 8: sanitize-html config
│   │       ├── htmlToText.ts               # 8
│   │       └── tokens.ts                   # 24
│   ├── test/
│   │   ├── setup.ts                        # 4
│   │   ├── helpers/
│   │   │   ├── memoryDb.ts                 # 4: mongodb-memory-server start/stop/clear
│   │   │   ├── factories.ts                # 4
│   │   │   └── mockReqRes.ts               # 4
│   │   ├── unit/
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── repositories/
│   │   │   ├── middlewares/
│   │   │   └── utils/
│   │   └── integration/                    # supertest + memory DB
│   ├── .env.example                        # 2 (grows as steps add env vars)
│   ├── .mocharc.json                       # 4
│   ├── .c8rc.json                          # 4
│   ├── tsconfig.json                       # 1: strict, CommonJS output to dist/
│   ├── tsconfig.build.json                 # 2: excludes test/
│   ├── eslint.config.mjs                   # 1
│   └── package.json
├── frontend/
│   ├── public/
│   │   └── logo.svg                        # 6 (your own logo)
│   ├── src/
│   │   ├── main.tsx                        # 6
│   │   ├── App.tsx                         # 6: routes
│   │   ├── config.ts                       # 6: ONLY file that reads import.meta.env
│   │   ├── vite-env.d.ts                   # 6
│   │   ├── types/
│   │   │   └── models.ts                   # 7, 9: User, Note, Label... shared UI types
│   │   ├── api/
│   │   │   ├── client.ts                   # 6
│   │   │   ├── auth.api.ts                 # 7
│   │   │   ├── notes.api.ts                # 9
│   │   │   ├── user.api.ts                 # 12
│   │   │   ├── labels.api.ts               # 18
│   │   │   ├── attachments.api.ts          # 26
│   │   │   └── ai.api.ts                   # 27
│   │   ├── context/
│   │   │   ├── AuthContext.tsx             # 7
│   │   │   ├── NotesContext.tsx            # 9
│   │   │   └── ThemeContext.tsx            # 21
│   │   ├── hooks/
│   │   │   ├── useAuth.ts                  # 7
│   │   │   ├── useNotes.ts                 # 9
│   │   │   ├── useDebounce.ts              # 14
│   │   │   └── useSocket.ts                # 23
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── AppLayout.tsx           # 9
│   │   │   │   ├── Sidebar.tsx             # 9
│   │   │   │   └── Topbar.tsx              # 9
│   │   │   ├── auth/
│   │   │   │   ├── LoginForm.tsx           # 7
│   │   │   │   ├── SignupForm.tsx          # 7
│   │   │   │   └── ProtectedRoute.tsx      # 7
│   │   │   ├── notes/
│   │   │   │   ├── NoteCard.tsx            # 9
│   │   │   │   ├── NotesGrid.tsx           # 9
│   │   │   │   ├── EmptyState.tsx          # 9
│   │   │   │   ├── SearchBar.tsx           # 14
│   │   │   │   ├── NoteActions.tsx         # 16
│   │   │   │   ├── ColorPicker.tsx         # 17
│   │   │   │   ├── LabelPicker.tsx         # 18
│   │   │   │   ├── Checklist.tsx           # 19
│   │   │   │   ├── ReminderPicker.tsx      # 20
│   │   │   │   └── AttachmentList.tsx      # 26
│   │   │   ├── editor/
│   │   │   │   ├── NoteEditorModal.tsx     # 10
│   │   │   │   ├── RichTextEditor.tsx      # 10
│   │   │   │   ├── EditorToolbar.tsx       # 10
│   │   │   │   └── AiAssistMenu.tsx        # 27
│   │   │   └── common/
│   │   │       ├── Button.tsx              # 6
│   │   │       ├── Modal.tsx               # 6
│   │   │       ├── Spinner.tsx             # 6
│   │   │       ├── Toast.tsx               # 6
│   │   │       ├── ErrorBoundary.tsx       # 6
│   │   │       └── ConfirmDialog.tsx       # 10
│   │   ├── pages/
│   │   │   ├── AuthPage.tsx                # 7
│   │   │   ├── DashboardPage.tsx           # 9
│   │   │   ├── ProfilePage.tsx             # 12
│   │   │   ├── ArchivePage.tsx             # 16
│   │   │   ├── TrashPage.tsx               # 16
│   │   │   ├── LabelPage.tsx               # 18
│   │   │   ├── RemindersPage.tsx           # 20
│   │   │   ├── VerifyEmailPage.tsx         # 24
│   │   │   ├── ForgotPasswordPage.tsx      # 25
│   │   │   ├── ResetPasswordPage.tsx       # 25
│   │   │   ├── AssistantPage.tsx           # 28
│   │   │   └── NotFoundPage.tsx            # 6
│   │   ├── styles/
│   │   │   ├── variables.css               # 6: tokens, light + dark
│   │   │   └── global.css                  # 6
│   │   └── utils/
│   │       ├── formatDate.ts               # 9
│   │       ├── sanitizeHtml.ts             # 10: DOMPurify wrapper
│   │       ├── storage.ts                  # 21
│   │       └── download.ts                 # 22
│   ├── __mocks__/
│   │   ├── fileMock.ts                     # 4
│   │   └── config.ts                       # 4: replaces src/config.ts in Jest
│   ├── babel.config.cjs                    # 4
│   ├── jest.config.cjs                     # 4
│   ├── jest.setup.ts                       # 4
│   ├── tsconfig.json                       # 6: from the Vite react-ts template
│   ├── tsconfig.app.json                   # 6
│   ├── tsconfig.node.json                  # 6
│   ├── eslint.config.mjs                   # 1
│   ├── index.html                          # 6
│   ├── vite.config.ts                      # 6
│   ├── .env.example                        # 6
│   └── package.json
├── scripts/
│   ├── sonar-scan.ps1                      # 13 (Windows)
│   └── sonar-scan.sh                       # 13
├── docs/
│   ├── ROADMAP.md                          # 1 (this file)
│   ├── screenshots/                        # 11, 31
│   ├── db-schema.md                        # 5, updated as models change
│   ├── demo-script.md                      # 11
│   └── architecture.md                     # 31
├── docker-compose.yml                      # 2: optional local mongo:7
├── docker-compose.sonar.yml                # 13
├── sonar-project.properties                # 13
├── CLAUDE.md                               # 1: rules Claude Code follows every step
├── .editorconfig                           # 1
├── .gitignore                              # 1
├── tsconfig.base.json                      # 1: shared strict compiler options
├── .nvmrc                                  # 1 (24)
├── .prettierrc                             # 1
├── package.json                            # 1: workspaces + scripts
└── README.md                               # 1 stub, 11 run guide, 31 final
```

---

## 6. MongoDB data model

All collections use `timestamps: true` (`createdAt`, `updatedAt`). Every repository maps `_id` to `id` and never returns `passwordHash`.

```text
users
  name: String (2-50, required)
  email: String (unique index, lowercase, trimmed)
  passwordHash: String (select: false)
  avatarUrl: String
  preferences: { theme: 'light'|'dark'|'system' (default 'system'),
                 viewMode: 'grid'|'list' (default 'grid') }
  isVerified: Boolean (default false)
  tokenVersion: Number (default 0)   -- bump to log out everywhere

notes
  user: ObjectId → users (required, indexed)
  title: String (max 255)
  content: String (sanitized HTML, max ~100k chars)
  contentText: String (plain text, for search/export/previews)
  type: 'text'|'checklist' (default 'text')
  checklist: [{ _id, text (max 500), isChecked, position }]   -- embedded
  color: String (palette key, default 'default')
  labels: [ObjectId → labels]
  isPinned: Boolean, isArchived: Boolean
  trashedAt: Date | null
  position: Number
  reminderAt: Date | null, reminderSentAt: Date | null
  attachments: [{ _id, url, publicId, kind: 'image'|'file',
                  originalName, mimeType, sizeBytes }]          -- embedded
  INDEXES:
    { user: 1, isArchived: 1, trashedAt: 1, isPinned: -1, position: 1 }
    { user: 1, reminderAt: 1 }
    { user: 1, labels: 1 }
    TEXT index { title: 'text', contentText: 'text' } (weights: title 5)

labels
  user: ObjectId → users
  name: String (max 50)
  UNIQUE index { user: 1, name: 1 } with collation { locale: 'en', strength: 2 }
  (case-insensitive unique)

authtokens                                -- email verification + password reset
  user: ObjectId → users
  type: 'verify_email'|'reset_password'
  tokenHash: String (sha256, raw token never stored)
  expiresAt: Date  -- TTL index { expiresAt: 1 }, expireAfterSeconds: 0
  usedAt: Date | null
```

Why embed vs reference: checklist items and attachments are always read with their note and never shared, so they're embedded. Labels are shared across notes and can be renamed, so they're referenced. Put this reasoning in `docs/db-schema.md`; mentors like seeing it.

---

## 7. API surface

Everything is under `/api`. All `/notes`, `/labels`, `/users`, `/ai` routes need auth.

| Method           | Path                                                                                                              | Step      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- | --------- |
| GET              | `/health`                                                                                                         | 2         |
| POST             | `/auth/register`, `/auth/login`, `/auth/logout` · GET `/auth/me`                                                  | 5         |
| GET/POST         | `/notes` (GET: `view=active\|archived\|trash\|reminders`, `q`, `label`, `color`, `type`, `sort`, `page`, `limit`) | 8, 14, 15 |
| GET/PATCH/DELETE | `/notes/:id`                                                                                                      | 8, 15     |
| GET/PATCH/DELETE | `/users/me` · GET `/users/me/stats` · PATCH `/users/me/password`                                                  | 12        |
| PATCH            | `/notes/:id/pin`, `/archive`, `/unarchive`, `/restore` · DELETE `/notes/:id/permanent`, `/notes/trash`            | 15        |
| POST             | `/notes/:id/copy` · PATCH `/notes/reorder`                                                                        | 17        |
| CRUD             | `/labels`, `/labels/:id` · PUT `/notes/:id/labels`                                                                | 18        |
| PATCH            | `/notes/:id/checklist/:itemId`                                                                                    | 19        |
| PUT/DELETE       | `/notes/:id/reminder`                                                                                             | 20        |
| PATCH            | `/users/me/preferences`                                                                                           | 21        |
| GET              | `/notes/:id/export?format=txt\|md\|json`, `/notes/export` · POST `/notes/import`                                  | 22        |
| GET              | `/auth/verify-email?token=` · POST `/auth/resend-verification`                                                    | 24        |
| POST             | `/auth/forgot-password`, `/auth/reset-password`                                                                   | 25        |
| POST/DELETE      | `/notes/:id/attachments`, `/notes/:id/attachments/:attId` · POST `/users/me/avatar`                               | 26        |
| POST             | `/ai/title`, `/ai/grammar`, `/ai/tags`                                                                            | 27        |
| POST             | `/ai/assistant`                                                                                                   | 28        |
| GET              | `/docs`, `/docs.json`                                                                                             | 30        |

Response shapes (from step 3 on):

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "NOT_FOUND", "message": "Note not found", "details": [] }, "requestId": "..." }
```

---

## 8. The per-step submission loop

This is the flow from the assignment: branch, push, PR from fork to original, fix CodeRabbit HIGH/CRITICAL, assign mentor. Claude Code can run all of it (prompts in section 9). `UPSTREAM` means the original repo, `10pshine-cohort-10/cohort-10-mern-20194-hammad`.

**1. Branch from an up-to-date base**

Mode B (default):

```bash
git checkout main
git pull origin main
git checkout -b feat/notes-crud-api
```

Mode A (mentor merges each PR):

```bash
git checkout main
git fetch upstream
git merge upstream/main
git push origin main
git checkout -b feat/notes-crud-api
```

**2. Build:** paste the step's prompt from section 11 into Claude Code.

**3. Verify:** `npm run lint`, `npm test`, `npm run dev`, then click through the feature.

**4. Ship:** paste the Ship prompt (9.2). It commits, pushes, and opens the PR:

```bash
gh pr create --repo UPSTREAM --base main --head HammadAjmal10:feat/notes-crud-api \
  --title "feat(notes): notes CRUD API" --body-file .github/pr-body.md
```

**5. Start the next step right away.** CodeRabbit does **not** review automatically on the original repo (it skips repos with fewer than 10 stars), so the Ship prompt comments `@coderabbitai review` on each new PR. The review takes a few minutes, so you don't need to wait. In Mode B, the Ship prompt has already merged the branch into your `main`, so the next step builds on it.

**6. When CodeRabbit has commented:** paste the CodeRabbit fix prompt (9.3) for that PR. It checks out that branch, fixes HIGH and CRITICAL issues, pushes, and comes back to where you were. MEDIUM issues are optional but encouraged.

**7. Mode B merge into your fork's main** (the Ship and CodeRabbit prompts do this for you):

```bash
git checkout main
git merge --no-ff feat/notes-crud-api -m "Merge branch 'feat/notes-crud-api'"
git push origin main
```

**8. Assign the mentor** once HIGH/CRITICAL are fixed:

```bash
gh pr edit <PR_NUMBER> --repo UPSTREAM --add-assignee <MENTOR_GITHUB_USERNAME>
```

If forks can't assign (permission error), use `--add-reviewer <MENTOR>`, or assign it on the PR page in the browser, or comment `@mentor ready for review`.

---

## 9. Reusable Claude Code prompts

### 9.1 Start of a session

```text
Read CLAUDE.md, README.md and docs/ROADMAP.md, then run git status,
git branch --show-current and git log --oneline -10. Tell me the current branch, the last
finished step from the roadmap, and which of my open PRs on UPSTREAM still have
unresolved CodeRabbit comments (gh pr list --repo UPSTREAM --author HammadAjmal10).
Don't code yet.
```

### 9.2 Ship

```text
Ship this step:
1. Run npm run typecheck, npm run lint and npm test from the root. Fix anything that fails.
2. Commit the remaining work with Conventional Commit messages (split into logical commits).
3. Push the branch to origin with upstream tracking.
4. Write .github/pr-body.md from .github/pull_request_template.md, filled with what this
   branch really does, how to test it, and the test results.
5. Open the PR from my fork to UPSTREAM:
   gh pr create --repo <UPSTREAM> --base main --head HammadAjmal10:<branch> --title "<title from docs/ROADMAP.md>" --body-file .github/pr-body.md
6. Delete .github/pr-body.md and print the PR URL.
7. Trigger CodeRabbit (it doesn't auto-review this repo):
   gh pr comment <N> --repo <UPSTREAM> --body "@coderabbitai review"
8. Mode B: checkout main, merge this branch with --no-ff, push origin main.
```

### 9.3 CodeRabbit fix

```text
CodeRabbit reviewed PR #<N> on <UPSTREAM>. If `git status --porcelain` shows uncommitted
changes, stash them with a unique message (git stash push -u -m "coderabbit-<N>") and
remember that you did; if the tree is clean, create no stash. Then check out that PR's branch.
1. Fetch the review:
   gh api repos/<UPSTREAM>/pulls/<N>/comments --jq '.[] | {id, path, line, body}'
   gh pr view <N> --repo <UPSTREAM> --comments
2. Make a table: file, line, severity (CRITICAL/HIGH/MEDIUM/LOW/nitpick), one-line
   summary, agree or disagree.
3. Fix every CRITICAL and HIGH. Fix MEDIUM if small and safe. If you disagree with a
   HIGH/CRITICAL finding, explain why to me before skipping it.
4. Add or update tests for each fix, run lint and tests.
5. Commit "fix: address CodeRabbit review (#<N>)" and push to the same branch.
6. Mode B: merge the branch into main again and push main.
7. Return to the branch I was on (rebase or merge main into it if it was branched from
   main). Only if you created a stash above, find its stash@{n} by the "coderabbit-<N>"
   message in git stash list and pop exactly that entry (never a bare git stash pop, which
   could apply an older, unrelated stash). Show the table with a "fixed in commit" column.
Don't reply to or resolve GitHub comments unless I ask.
```

### 9.4 Explain (for reviews and the demo)

```text
Explain what this branch added as if I must defend it in a code review: the path of a
request through route -> middleware -> controller -> service -> repository -> MongoDB,
the main design choices, and the 3 questions a mentor is most likely to ask, with answers.
```

### PR description template (step 1 saves it as `.github/pull_request_template.md`)

```markdown
## Summary

<what and why, 2-4 lines>

## Changes

- ...

## How to test

1. ...

## Tests

- Backend: `npm test -w backend` -> X passing, coverage Y%
- Frontend: `npm test -w frontend` -> X passing

## Screenshots

<UI steps only>

## Checklist

- [ ] Lint passes
- [ ] Tests added/updated and passing
- [ ] No secrets committed; .env.example updated
- [ ] Logging added for important events/errors
- [ ] CodeRabbit HIGH/CRITICAL resolved
```

---

## 10. Demo checkpoints

You can stop at any checkpoint and have something solid to show.

| After step                 | What you can demo                                                                                                                                     | Spec items covered                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **5**                      | Postman/curl: register, login, `/auth/me`, a bad request returning a clean error, Pino logs in the terminal, `npm test` green                         | Auth API, logging, exception handling, Mocha tests                   |
| **11** ★ **First demo**    | Full app in the browser: sign up, log in, dashboard, create/edit/delete rich-text notes, log out. Seeded demo account. README run guide. Tests green. | Screens 1 to 3, auth, CRUD, rich text, logging, errors, Mocha + Jest |
| **14** ★ **Spec complete** | + Profile page, SonarQube dashboard, search and filter                                                                                                | Every required item + Screen 4 + one optional extra                  |
| **21**                     | Keep-style app: pin, archive, trash, colors, drag-and-drop, labels, checklists, reminders, dark mode                                                  | Polish                                                               |
| **23**                     | + Export/import, real-time sync across two browser tabs                                                                                               | All 3 optional spec extras                                           |
| **31**                     | Everything incl. email flows, attachments, AI assist, assistant, Swagger, 80%+ coverage, Sonar gate passing                                           | Final                                                                |

**Demo script** (step 11 writes it to `docs/demo-script.md`): log in as the seeded user, show the dashboard, create a note with headings and bold, edit it, delete it, show the terminal's Pino logs for those actions, trigger a validation error, run `npm test`, and show a PR where CodeRabbit's review was fixed.

---

## 11. The 31 steps

Every prompt assumes `CLAUDE.md` from step 1 exists, so the coding rules aren't repeated. After each build prompt: Ship (9.2), and later the CodeRabbit fix (9.3).

### Stage A: Demo MVP (steps 1 to 11)

#### Step 1 · `chore/project-skeleton`

- **Goal:** npm workspaces monorepo, the whole directory tree, lint/format, PR template, and CLAUDE.md.
- **PR title:** `chore: set up monorepo skeleton and project conventions`

```text
We're building a full-stack Notes App (MERN: MongoDB, Express, React, Node) for the 10Pearls
Shine internship. Create branch chore/project-skeleton.
1. Root package.json "inkwell" (private), workspaces ["backend","frontend"], scripts:
   dev (both via concurrently), dev:backend, dev:frontend, build, typecheck (tsc --noEmit in
   both workspaces), lint, format, test (backend then frontend), test:coverage, seed,
   sonar:up, sonar:scan, sonar:down (until step 13 they only print "Sonar setup is not
   available yet (step 13)" and exit 1). Scripts for things that
   don't exist yet use `npm run <x> -w <ws> --if-present`. Do NOT add typecheck/build
   scripts inside the workspaces yet (tsc fails with "No inputs were found" while there
   are no .ts files); step 2 adds them for backend and step 6 for frontend.
2. TypeScript: install typescript as a root dev dependency. tsconfig.base.json with
   strict: true, noUncheckedIndexedAccess, noImplicitOverride, exactOptionalPropertyTypes
   off, esModuleInterop, skipLibCheck, forceConsistentCasingInFileNames.
   backend/tsconfig.json extends it (module and moduleResolution "nodenext",
   target ES2022, outDir dist, rootDir ., includes src and test).
   backend/package.json (CommonJS output) and frontend/package.json with placeholders only;
   the frontend tsconfigs come from the Vite template in step 6.
3. Create EVERY folder in the structure below with a .gitkeep.
4. .gitignore (node_modules, .env* but keep .env.example, coverage, dist, .scannerwork,
   .github/pr-body.md, .claude/settings.local.json), .editorconfig, .nvmrc (24),
   .prettierrc, ESLint flat configs (eslint.config.mjs) using typescript-eslint
   recommended-type-checked (backend: node + mocha globals; frontend: browser, react,
   react-hooks, jest globals); @typescript-eslint/no-explicit-any as error.
5. .github/pull_request_template.md: copy the "PR description template" from ROADMAP.md
   section 9.
6. Move ROADMAP.md (I put it in the repo root) to docs/ROADMAP.md.
7. CLAUDE.md with standing rules for every future step:
   - UPSTREAM is 10pshine-cohort-10/cohort-10-mern-20194-hammad, my fork is HammadAjmal10/cohort-10-mern-20194-hammad. PRs go from
     my fork to UPSTREAM main via gh pr create --repo UPSTREAM --head HammadAjmal10:<branch>.
     Merge mode: B (merge finished branches into my fork's main) until I say otherwise.
   - Never edit .coderabbit.yaml (it belongs to the original repo).
   - Language: TypeScript, strict mode, in both workspaces. No `any` (use `unknown` and
     narrow it). No `// @ts-ignore`; `@ts-expect-error` only with a comment saying why.
     Explicit return types on exported functions. Request/response types come from zod
     schemas with z.infer, never written twice. Mongoose models are typed with an
     interface + Schema<T> + Model<T>. React components declare a Props type.
     Shared API response types live in backend/src/types/api.ts and frontend/src/types/.
     `npm run typecheck` must pass before every commit.
   - Stack: Express 4 (express@4, never upgrade to 5) + Mongoose backend run with tsx in
     dev and built with tsc, React + Vite (react-ts) frontend, Mocha/Chai/Sinon
     backend tests (mongodb-memory-server for integration), Jest + RTL frontend tests,
     Pino logging, SonarQube.
   - Layers: routes -> middlewares (validate/auth) -> controllers (HTTP only) -> services
     (business logic) -> repositories (ONLY layer touching Mongoose models). Repositories
     and services are factories taking their dependencies (e.g. createNoteRepository(NoteModel))
     so tests can pass fakes.
   - Every note/label query is scoped by the logged-in user's id.
   - Async controllers wrapped in asyncHandler; throw AppError subclasses.
   - Log with the shared pino logger, never console.log. User activities:
     req.log.info({ userId, noteId, action }, 'note.created'). Never log passwords, tokens,
     cookies or note content.
   - Every backend change gets Mocha tests (controller/service/repository as relevant);
     every React component/page gets a Jest test. Coverage >= 80%.
   - Validate input with zod in validators/. Sanitize note HTML on the server.
   - Only frontend/src/config.ts reads import.meta.env.
   - No React file over ~300 lines; split into components.
   - Response shape { success, data } / { success:false, error:{ code, message, details }, requestId }.
   - Conventional Commits. Keep .env.example and docs/db-schema.md current.
   - End every task with a summary of what was built and the files changed.
8. README.md stub with name, one-paragraph description, and the line
   "Database: MongoDB (the project overview allows SQL or MongoDB)".
Run npm install, npm run typecheck and npm run lint.

Directory structure: use ROADMAP.md section 5 exactly.
```

---

#### Step 2 · `chore/backend-foundation`

- **Goal:** Express app, env validation, Pino logger + HTTP logging, MongoDB connection, health check.
- **PR title:** `chore(backend): bootstrap Express with Pino logging, MongoDB connection and health check`

```text
Branch chore/backend-foundation. Follow CLAUDE.md.
1. Install: express@4, mongoose@^9.13.4, dotenv, zod, pino, pino-http, cors, cookie-parser;
   dev: tsx, pino-pretty, @types/express@4, @types/cors, @types/cookie-parser,
   @types/node. tsconfig.build.json extends tsconfig.json with rootDir src, include src
   only, so the build output is dist/server.js (not dist/src/server.js).
   Scripts: dev = tsx watch src/server.ts, build = tsc -p tsconfig.build.json,
   start = node dist/server.js, typecheck = tsc --noEmit.
2. config/env.ts: dotenv + zod: NODE_ENV, PORT (5000), LOG_LEVEL, CLIENT_URL
   (http://localhost:5173), MONGODB_URI (required). Fail fast with a clear message.
   Export a frozen object.
3. config/logger.ts: pino; pino-pretty only in development; redact authorization,
   cookie, set-cookie headers and *.password, *.passwordHash, *.token; base { service, env }.
4. middlewares/requestLogger.ts: pino-http with a crypto.randomUUID requestId (also sent
   as X-Request-Id), log level by status (5xx error, 4xx warn, else info), log method,
   url, statusCode, responseTime; skip /api/health.
5. db/connect.ts: connect(uri) / disconnect() with mongoose.set('strictQuery', true) and
   mongoose.set('sanitizeFilter', true); log connected/disconnected/error events.
6. app.ts builds the app (json limit 1mb, cookie-parser, cors with credentials for
   CLIENT_URL, requestLogger, /api routes) and exports it. server.ts: connect DB, listen,
   log server.started; handle SIGINT/SIGTERM (close server + DB), unhandledRejection and
   uncaughtException (log fatal, exit).
7. GET /api/health -> { success:true, data:{ status:'ok', db:'up'|'down', uptime, timestamp } }.
8. docker-compose.yml with an optional mongo:7 service + volume for local dev.
9. backend/.env.example with comments (Atlas string example and local Docker string).
Start it against my MONGODB_URI and show the /api/health response and a log line.
```

---

#### Step 3 · `feat/global-error-handling`

- **Goal:** Global exception middleware logged with Pino, consistent JSON errors, zod validation middleware.
- **PR title:** `feat(core): add global exception handling, validation middleware and error logging`

```text
Branch feat/global-error-handling. Follow CLAUDE.md.
1. utils/AppError.ts: AppError(message, statusCode, code, details) + BadRequestError,
   UnauthorizedError, ForbiddenError, NotFoundError, ConflictError, TooManyRequestsError.
2. utils/asyncHandler.ts (typed so it keeps the RequestHandler generics).
   validators/common.schemas.ts: objectId (24-hex), pagination. types/api.ts: ApiSuccess<T>,
   ApiErrorBody.
3. middlewares/validate.ts: validate({ body, query, params }) with zod; failure ->
   BadRequestError code VALIDATION_ERROR with field details; replaces values with parsed data.
4. middlewares/notFound.ts for unknown routes.
5. middlewares/errorHandler.ts (last in app.ts): handle AppError, ZodError, Mongoose
   ValidationError (400), CastError (400 INVALID_ID), duplicate key E11000 (409 with the
   field name), JSON SyntaxError (400), everything else 500. Log through req.log: warn for
   4xx, error with stack for 5xx. Body { success:false, error:{ code, message, details },
   requestId }. No stack or internal messages in production.
6. Unit tests for each error class, asyncHandler, validate, notFound and every branch of
   errorHandler. If the Mocha setup isn't there yet, add the minimum (mocha, chai@4, sinon,
   supertest, their @types packages, and a test script that runs .ts through tsx);
   step 4 completes it. One integration test for a 404 route.
```

---

#### Step 4 · `test/testing-setup-and-ci`

- **Goal:** Full test infrastructure for both sides, coverage output for Sonar, and CI.
- **PR title:** `test: add Mocha/Chai and Jest test infrastructure with coverage and CI`

```text
Branch test/testing-setup-and-ci. Follow CLAUDE.md.
BACKEND
1. Dev deps: mocha, chai@4, chai-as-promised, sinon, sinon-chai, supertest, c8,
   mongodb-memory-server, and @types/mocha, @types/chai@4, @types/chai-as-promised,
   @types/sinon, @types/sinon-chai, @types/supertest. Configure Mocha to run TypeScript
   through tsx (check the current tsx docs for the Mocha setup). .mocharc.json: spec
   test/**/*.test.ts, extension ts, require test/setup.ts, recursive, timeout 20000 for
   the first memory-server download. Make sure c8 maps coverage back to the .ts sources.
2. test/setup.ts: chai plugins, NODE_ENV=test, logger silent, sinon.restore afterEach.
   test/helpers/memoryDb.ts: start/stop/clear for integration tests.
   helpers/mockReqRes.ts and factories.ts.
3. .c8rc.json: include src/**, exclude server.ts and db/seed.ts, reporters text + lcov.
4. Tests: health controller (unit), GET /api/health integration (memory DB), env validation.
FRONTEND (the Vite app comes in step 6; set up Jest now so it's ready)
5. Dev deps: jest, @types/jest, jest-environment-jsdom, babel-jest, @babel/preset-env,
   @babel/preset-react, @babel/preset-typescript, @testing-library/react,
   @testing-library/jest-dom, @testing-library/user-event, identity-obj-proxy.
   (Babel strips types for speed; type errors are caught by npm run typecheck.)
6. babel.config.cjs (Jest only, with the TypeScript preset), jest.config.cjs (ts/tsx
   test files, jsdom, CSS -> identity-obj-proxy, images ->
   __mocks__/fileMock.ts, map src/config.ts -> __mocks__/config.ts, lcov coverage),
   jest.setup.ts, and one sanity test.
ROOT + CI
7. npm test runs both; npm run test:coverage writes backend/coverage/lcov.info and
   frontend/coverage/lcov.info.
8. .github/workflows/ci.yml: on pull_request and push, Node 24, npm ci, typecheck, lint,
   test:coverage, build.
Run everything and show pass counts.
```

---

#### Step 5 · `feat/auth-api`

- **Goal:** Register, login, logout, current user; JWT in an httpOnly cookie; activity logging.
- **PR title:** `feat(auth): add register, login, logout and session endpoints with JWT cookies`

```text
Branch feat/auth-api. Follow CLAUDE.md.
1. Env: JWT_SECRET (zod: min 32 chars, no default), JWT_EXPIRES_IN (1d), COOKIE_SECURE.
2. models/user.model.ts exactly as ROADMAP section 6 (users), typed with an IUser interface,
   Schema<IUser> and Model<IUser>. toJSON strips passwordHash. types/express.d.ts adds
   req.user (id, name, email) to Express's Request.
3. user.repository.ts (factory): create, findByEmail (with passwordHash, login only),
   findById, updateById, incrementTokenVersion, deleteById; maps _id -> id.
4. auth.service.ts (factory): register (409 if email exists, bcryptjs 12 rounds), login
   (same "Invalid email or password" for unknown email and wrong password), getCurrentUser.
   JWT payload { sub, tv }.
5. utils/jwt.ts, utils/cookies.ts (httpOnly, sameSite=lax, secure in production,
   maxAge = expiry, name "token").
6. middlewares/auth.ts requireAuth: cookie (fallback Bearer), verify, load user, reject on
   tokenVersion mismatch, set req.user and req.log = req.log.child({ userId }).
7. Routes POST /api/auth/register, /login, /logout; GET /api/auth/me with zod schemas
   (name 2-50, email, password 8-72 with a letter and a number).
8. Activity logs: user.registered, user.logged_in, user.logged_out, user.login_failed
   (email domain only).
9. Tests: repository (fake model), service (stub repo/bcrypt/jwt), controller (stub
   service), middleware (every failure case), integration register -> me -> logout
   (memory DB). Update docs/db-schema.md.
Show me curl examples for each endpoint.
```

---

#### Step 6 · `chore/frontend-foundation`

- **Goal:** Vite + React app with routing, design tokens, API client and base components.
- **PR title:** `chore(frontend): bootstrap React + Vite app with routing and API client`

```text
Branch chore/frontend-foundation. Follow CLAUDE.md.
1. Set up Vite + React with the react-ts template (TypeScript) in frontend without deleting existing folders or the
   Jest config from step 4 (jest.config.cjs, jest.resolver.cjs, babel.config.cjs, jest.setup.ts,
   __mocks__). Merge the template's tsconfig settings into the existing frontend/tsconfig.json
   (keep "types": jest + @testing-library/jest-dom; add vite/client). React 19 is already
   installed. Install react-router-dom, axios.
2. src/config.ts: API_URL (VITE_API_URL, default /api), SOCKET_URL. Keep
   __mocks__/config.ts exporting the same names; add src/config.test.ts proving Jest loads
   the stand-in (jest.resolver.cjs).
3. types/models.ts: ApiError and the shared shapes (User now, Note later).
   api/client.ts: typed axios helpers (get<T>, post<T>...), withCredentials, 10s timeout, interceptor that unwraps
   { success, data } and normalizes errors to { code, message, details };
   setUnauthorizedHandler() hook for the auth step.
4. styles/variables.css: my own design tokens (calm accent color, NOT orange), spacing,
   radius, shadows, type scale; light theme + [data-theme="dark"] block.
   styles/global.css: reset + base.
5. components/common: Button (variants, loading), Modal (role=dialog, aria-modal, Esc,
   focus trap), Spinner, Toast (context + hook), ErrorBoundary.
6. App.tsx routes: "/" placeholder, "/auth" placeholder, "*" NotFoundPage. My own simple
   SVG logo in public/logo.svg, tab title "Inkwell".
7. vite.config.ts: port 5173, proxy /api and /socket.io to http://localhost:5000.
8. Jest tests for Button, Modal, Toast, ErrorBoundary, NotFoundPage, client error handling.
```

---

#### Step 7 · `feat/auth-ui`

- **Goal:** Sign up / Log in screen (spec Screen 1), session restore, protected routes.
- **PR title:** `feat(auth-ui): add sign up and log in screens with protected routes`

```text
Branch feat/auth-ui. Follow CLAUDE.md.
1. api/auth.api.ts: register, login, logout, me.
2. AuthContext: user, status ('loading'|'authenticated'|'guest'), login, register,
   logout; restore session via /auth/me on load; register the 401 handler to log out
   and redirect to /auth.
3. AuthPage: split-screen (brand panel with my logo + form card), tabs between LoginForm
   and SignupForm, client validation matching the backend, show/hide password, inline
   field + server errors, loading state, labelled and keyboard accessible.
4. ProtectedRoute: guests -> /auth (remember target); logged-in users on /auth -> "/".
   Redirect to the dashboard after login/signup. Temporary dashboard placeholder with
   "Hello, <name>" and a Log out button.
5. Jest tests: validation, submit success/failure, ProtectedRoute, session restore
   (mock the api module).
```

---

#### Step 8 · `feat/notes-crud-api`

- **Goal:** Notes CRUD scoped to the user; sanitized rich-text HTML; activity logs.
- **PR title:** `feat(notes): add notes CRUD API with per-user ownership and HTML sanitization`

```text
Branch feat/notes-crud-api. Follow CLAUDE.md.
1. models/note.model.ts with ALL fields and indexes from ROADMAP section 6 (later steps
   use pin/archive/trash/position/reminder/type/checklist/attachments; create them now
   with defaults; labels is an empty ObjectId array until step 18).
2. utils/sanitize.ts: sanitize-html allowlist for the editor output (p, h1-h3, strong,
   em, u, s, ul, ol, li, blockquote, code, pre, br, a[href http/https/mailto only, add
   rel="noopener noreferrer" target=_blank]). utils/htmlToText.ts -> contentText.
3. note.repository.ts (factory): findAllByUser(userId, { page, limit }), findByIdForUser,
   create, updateForUser, deleteForUser. Every query includes { user: userId }.
4. note.service.ts: list, get (404 if missing OR not owned, same message), create
   (sanitize, contentText, require title or content), update, delete (hard delete for now;
   trash arrives in step 15).
5. Routes GET/POST /api/notes, GET/PATCH/DELETE /api/notes/:id behind requireAuth; zod:
   valid ObjectId, title <= 255, content <= 100k, page/limit (limit max 100).
   List response { items, page, limit, total }.
6. Logs: note.created, note.updated, note.deleted with { userId, noteId }.
7. Tests at all three layers + integration: user B can't read/edit/delete user A's note;
   <script> and onerror are stripped; invalid id -> 400.
```

---

#### Step 9 · `feat/notes-dashboard`

- **Goal:** Dashboard (spec Screen 2): the user's notes, a create button, the app shell.
- **PR title:** `feat(dashboard): add notes dashboard with layout, note cards and empty state`

```text
Branch feat/notes-dashboard. Follow CLAUDE.md.
1. api/notes.api.ts. NotesContext + useNotes: fetch, loading/error, optimistic delete
   with rollback.
2. AppLayout: collapsible Sidebar (Notes for now; other links get added by later steps)
   and Topbar (logo, search placeholder, avatar menu with Profile and Log out).
3. DashboardPage: "Take a note..." bar + New note button; responsive masonry grid of
   NoteCard (title, text preview clamped, updated date, delete button); EmptyState;
   skeleton loaders; error state with retry. Clicking a card will open the editor
   (next step).
4. Responsive to 360px; sidebar becomes a drawer on mobile.
5. Jest: renders notes (mocked API), empty, loading, error, delete.
```

---

#### Step 10 · `feat/rich-text-editor`

- **Goal:** Note editor modal (spec Screen 3): rich text, Save and Cancel, create and edit.
- **PR title:** `feat(editor): add rich text note editor modal with save and cancel`

```text
Branch feat/rich-text-editor. Follow CLAUDE.md. Check the current TipTap React docs first.
1. Install @tiptap/react, @tiptap/pm, @tiptap/starter-kit and the extensions for
   underline, link and placeholder (check whether StarterKit already includes them in the
   current version), plus dompurify.
2. RichTextEditor + EditorToolbar: H1, H2, bold, italic, underline, strike, bullet and
   numbered lists, quote, code block, link, undo/redo; aria-pressed states; shortcuts.
3. NoteEditorModal: title + editor, Save and Cancel. Create mode from "Take a note",
   edit mode from a NoteCard; /notes/:id opens the modal over the dashboard (survives
   refresh). Save -> API -> back to dashboard. Cancel/Esc/backdrop asks to discard only
   if there are unsaved changes (ConfirmDialog). Ctrl+S saves. Saving/error states.
4. NoteCard renders a sanitized HTML preview via utils/sanitizeHtml.ts (DOMPurify).
5. Jest: mock RichTextEditor in modal tests; smoke-test the editor; test create, edit,
   cancel-with-changes, Ctrl+S, DOMPurify stripping scripts.
```

---

#### Step 11 · `chore/demo-ready` ★ first demo

- **Goal:** Seed data, a README anyone can follow, a demo script, first screenshots.
- **PR title:** `chore: add demo seed data, run guide and demo script`

```text
Branch chore/demo-ready. Follow CLAUDE.md.
1. backend/src/db/seed.ts (npm run seed): idempotently create demo@inkwell.dev /
   Demo1234 and ~10 varied rich-text notes. Refuse to run when NODE_ENV=production.
2. README: features so far, tech stack, prerequisites, setup (Atlas or Docker Mongo,
   .env from .env.example, npm install, npm run seed, npm run dev), test commands,
   project structure, and the "Database: MongoDB (overview allows SQL or MongoDB)" note.
3. docs/demo-script.md: a 5-minute click-through (sign up, log in, create/edit/delete a
   rich-text note, show Pino logs in the terminal, trigger a validation error, run npm test,
   show a PR with CodeRabbit fixed).
4. Do a full manual run, list any rough UI edges, then fix them.
5. Tell me exactly which screenshots to take and save to docs/screenshots/.
```

---

### Stage B: Spec complete (steps 12 to 14)

#### Step 12 · `feat/user-profile`

- **Goal:** Profile screen (spec Screen 4): details, stats, edit name, change password, delete account, log out.
- **PR title:** `feat(profile): add user profile with stats, password change and account deletion`

```text
Branch feat/user-profile. Follow CLAUDE.md.
1. GET /api/users/me; PATCH /api/users/me (name); GET /api/users/me/stats (total, pinned,
   archived, trashed, labels, reminders, checklists via one aggregation);
   PATCH /api/users/me/password (current password required, bump tokenVersion, re-issue
   cookie); DELETE /api/users/me (password confirmation, delete all their notes/labels/
   tokens, clear cookie). Log each as a user activity.
2. ProfilePage: avatar with initials, name inline edit, email, member since, stats cards,
   Change password form, Log out, Danger zone delete with type-your-email confirm.
3. Tests at all layers + UI tests.
```

---

#### Step 13 · `chore/sonarqube-setup`

- **Goal:** SonarQube locally with JS rules and coverage import; first scan.
- **PR title:** `chore(quality): integrate SonarQube with coverage and TypeScript rules`

```text
Branch chore/sonarqube-setup. Follow CLAUDE.md.
1. docker-compose.sonar.yml: sonarqube community + postgres:16 DB service + volumes,
   and a sonar-scanner-cli service under a "scan" profile that reads SONAR_TOKEN from env.
2. sonar-project.properties: key inkwell-notes, sources backend/src,frontend/src, tests
   backend/test + frontend/src/**/*.test.tsx, exclusions (node_modules, coverage, dist,
   db/seed.ts), lcov paths for both workspaces.
3. scripts/sonar-scan.ps1 (Windows) and .sh: run test:coverage then the scanner.
4. Replace the placeholder root scripts with real ones: sonar:up
   (`docker compose -f docker-compose.sonar.yml up -d sonarqube`), sonar:scan
   (`powershell -ExecutionPolicy Bypass -File scripts/sonar-scan.ps1`), sonar:down.
5. README "Code quality": start SonarQube, log in (admin/admin, then change it), create a
   token, run a scan; Quality Profile "Sonar way" for TypeScript (and JavaScript) with cognitive complexity
   15; Quality Gate "Sonar way".
6. Start SonarQube with Docker, then tell me the exact clicks to create the token. After
   I set it as an env var, run the scan and fix any Bugs or Vulnerabilities it finds.
```

---

#### Step 14 · `feat/search-filter-sort` ★ spec complete

- **Goal:** Search, filter and sort (spec optional feature).
- **PR title:** `feat(search): add text search, filters and sorting for notes`

```text
Branch feat/search-filter-sort. Follow CLAUDE.md.
1. GET /api/notes supports q (MongoDB $text search on the text index, sorted by textScore;
   fall back to an escaped case-insensitive regex on title/contentText for 1-2 char
   queries), color, type, label (ready for step 18), sort=updated|created|title|manual,
   order=asc|desc. zod-validated; escape regex input.
2. SearchBar in the Topbar with 300 ms debounce (useDebounce), query kept in the URL
   (?q=), Esc clears. Filter/sort popover (color, type, sort). Highlight matches in titles.
   "No results for ..." state.
3. Tests for query building, regex escaping, validation and the debounced UI.
```

---

### Stage C: Keep-style organization (steps 15 to 21)

#### Step 15 · `feat/pin-archive-trash-api`

- **PR title:** `feat(notes): add pin, archive and trash with restore and 30-day auto-purge`

```text
Branch feat/pin-archive-trash-api. Follow CLAUDE.md.
1. GET /api/notes?view=active|archived|trash (default active, combines with search).
   Active: not archived, not trashed; pinned first, then position, then updatedAt desc.
   Trash: trashedAt desc with daysUntilPurge.
2. DELETE /api/notes/:id now moves to trash (sets trashedAt, unpins). Add PATCH
   /:id/pin, /:id/archive (unpins), /:id/unarchive, /:id/restore; DELETE /:id/permanent
   (only from trash); DELETE /api/notes/trash (empty). Editing a trashed note -> 409.
3. jobs/purgeTrash.job.ts: node-cron daily 03:00 deletes notes trashed more than
   TRASH_RETENTION_DAYS (30) ago; logs count. Started from server.ts only.
4. Activity logs + tests for every endpoint and the job (sinon fake timers).
```

#### Step 16 · `feat/pin-archive-trash-ui`

- **PR title:** `feat(notes-ui): add pinned section, archive and trash views with note actions`

```text
Branch feat/pin-archive-trash-ui. Follow CLAUDE.md.
1. NoteActions on card hover/focus and in the editor: pin, archive/unarchive, trash,
   and an overflow menu (copy/labels/export come later).
2. Dashboard "Pinned" and "Others" sections.
3. ArchivePage and TrashPage with sidebar links. Trash: "deleted in N days", Restore,
   Delete forever and Empty trash with ConfirmDialog.
4. Undo toasts for archive and trash. Optimistic updates with rollback. Jest tests.
```

#### Step 17 · `feat/note-colors-copy-reorder`

- **PR title:** `feat(notes): add note colors, duplicate note and drag-and-drop ordering`

```text
Branch feat/note-colors-copy-reorder. Follow CLAUDE.md.
1. Backend: color must be a palette key (default, red, orange, yellow, green, teal, blue,
   purple, pink, brown, gray). POST /api/notes/:id/copy (title + " (copy)", content, color,
   type, checklist, labels). PATCH /api/notes/reorder with [{ id, position }] via bulkWrite,
   every filter includes { user }; reject the batch if any id isn't the user's.
2. Frontend: ColorPicker (light + dark variants via CSS variables) in NoteActions and the
   editor; "Make a copy"; @dnd-kit sortable grid within Pinned and Others, keyboard
   accessible, persisted on drop.
3. Tests (mock dnd-kit in Jest where needed).
```

#### Step 18 · `feat/labels`

- **PR title:** `feat(labels): add labels with note tagging and label filtering`

```text
Branch feat/labels. Follow CLAUDE.md.
1. models/label.model.ts per ROADMAP section 6 (case-insensitive unique per user).
   Label repository/service/controller/routes: GET/POST /api/labels, PATCH/DELETE
   /api/labels/:id (deleting pulls the id from all the user's notes with updateMany).
   PUT /api/notes/:id/labels { labelIds } (all must belong to the user).
   Note responses populate labels { id, name }. The ?label= filter works.
2. Frontend: Sidebar label list + "Edit labels" modal; LabelPicker (search, checkboxes,
   "Create 'xyz'") in the overflow menu and editor; label chips on cards; LabelPage at
   /labels/:id.
3. Tests at all layers + UI. Update docs/db-schema.md.
```

#### Step 19 · `feat/checklist-notes`

- **PR title:** `feat(notes): add checklist notes`

```text
Branch feat/checklist-notes. Follow CLAUDE.md.
1. Notes of type 'checklist' accept checklist [{ _id?, text, isChecked, position }]
   (max 200 items, text <= 500); contentText is built from item texts for search.
   PATCH /api/notes/:id/checklist/:itemId toggles one item.
2. Editor: Text/Checklist toggle (converting keeps text lines). Enter adds, Backspace on
   an empty item removes it, checked items move to a collapsible "Completed" group, drag
   to reorder.
3. NoteCard shows the first items with tickable checkboxes.
4. Tests.
```

#### Step 20 · `feat/reminders`

- **PR title:** `feat(reminders): add note reminders with reminders view and due notifications`

```text
Branch feat/reminders. Follow CLAUDE.md.
1. PUT /api/notes/:id/reminder { reminderAt } (future, ISO with offset, stored UTC, resets
   reminderSentAt); DELETE /api/notes/:id/reminder; view=reminders lists upcoming then past.
2. jobs/reminders.job.ts every minute: find due, unsent reminders, set reminderSentAt,
   log reminder.due. GET /api/notes/reminders/due for client polling (replaced by
   Socket.IO in step 23).
3. ReminderPicker (Later today, Tomorrow 8 AM, Next week, custom), reminder chip on cards
   (red when overdue), RemindersPage, 60 s polling toast.
4. Tests with fake timers.
```

#### Step 21 · `feat/preferences-dark-mode`

- **PR title:** `feat(ui): add dark mode and grid/list view preferences`

```text
Branch feat/preferences-dark-mode. Follow CLAUDE.md.
1. PATCH /api/users/me/preferences { theme, viewMode }.
2. ThemeContext: data-theme on <html>, follows prefers-color-scheme for 'system', cached
   in localStorage (utils/storage.ts) to avoid a flash, synced with the server after login.
3. Topbar toggles for theme and grid/list. Check WCAG AA contrast in dark mode, including
   note colors.
4. Tests.
```

---

### Stage D: Spec extras (steps 22 to 23)

#### Step 22 · `feat/export-import`

- **PR title:** `feat(data): add note export and JSON import`

```text
Branch feat/export-import. Follow CLAUDE.md.
1. GET /api/notes/:id/export?format=txt|md|json (Content-Disposition, slugified filename).
   GET /api/notes/export: all notes as { version:1, exportedAt, notes:[...] } with label
   names, checklist, color, flags (attachment URLs only).
2. POST /api/notes/import (multipart .json, max 2 MB): zod-validate, sanitize HTML, create
   missing labels, insertMany({ ordered:false }), cap 500 notes, return
   { imported, skipped, errors }.
3. UI: "Download as..." in the overflow menu; Export all / Import on the profile page
   with a result summary.
4. Tests incl. malformed files and HTML injection in imports.
```

#### Step 23 · `feat/realtime-sync`

- **PR title:** `feat(realtime): sync notes across tabs and devices with Socket.IO`

```text
Branch feat/realtime-sync. Follow CLAUDE.md.
1. Attach Socket.IO to the HTTP server (CORS CLIENT_URL, credentials). Authenticate the
   handshake from the JWT cookie with the same checks as requireAuth; join room user:<id>;
   reject unauthenticated sockets.
2. realtime.service.ts emitToUser(userId, event, payload), injected into note/label
   services (no-op in tests). Events: note:created, note:updated, note:deleted,
   note:restored, notes:reordered, label:changed, reminder:due (from the reminders job;
   remove step 20's polling).
3. useSocket connects after login and disconnects on logout; NotesContext applies events
   idempotently and ignores events caused by this tab (X-Client-Id header).
4. Tests: socket auth, services emit (stubbed), reducer applies events.
```

---

### Stage E: Account extras (steps 24 to 26)

#### Step 24 · `feat/email-verification`

- **PR title:** `feat(auth): add email verification with resend and unverified banner`

```text
Branch feat/email-verification. Follow CLAUDE.md.
1. models/authToken.model.ts with the TTL index (ROADMAP section 6). utils/tokens.ts:
   32-byte random token, sha256 hash, timingSafeEqual compare.
2. config/mailer.ts (nodemailer from SMTP_* env). In development, point SMTP_* at a local
   mail catcher (Mailpit in docker-compose.yml, web UI on :8025) and open the email there.
   If SMTP isn't configured, log only "email.skipped" with the template name: NEVER log
   the link, token or recipient address. HTML + text templates.
3. On register: verify_email token (24 h) and email CLIENT_URL/verify-email?token=...
   GET /api/auth/verify-email?token= (single use, expiry checked) sets isVerified.
   POST /api/auth/resend-verification (auth, 1/min per user, invalidates older tokens).
4. VerifyEmailPage (success/expired/invalid), unverified banner with Resend, verified
   badge on profile.
5. Tests.
```

#### Step 25 · `feat/password-reset`

- **PR title:** `feat(auth): add forgot and reset password flow`

```text
Branch feat/password-reset. Follow CLAUDE.md.
1. POST /api/auth/forgot-password { email }: same 200 response whether or not the email
   exists; if it does, a reset_password token (30 min) is emailed as
   CLIENT_URL/reset-password?token=...
2. POST /api/auth/reset-password { token, password }: validate, set hash, mark used,
   invalidate other reset tokens, bump tokenVersion, log user.password_reset.
3. ForgotPasswordPage and ResetPasswordPage; "Forgot password?" link on login.
4. Tests.
```

#### Step 26 · `feat/attachments`

- **PR title:** `feat(attachments): add image and file attachments via Cloudinary`

```text
Branch feat/attachments. Follow CLAUDE.md.
1. multer memory storage: images <= 5 MB, files <= 10 MB, max 5 per note, MIME +
   extension allowlist (jpeg, png, webp, gif, pdf, txt, docx).
2. upload.service streams to Cloudinary (folder inkwell/<userId>) and stores into
   note.attachments; deleting an attachment, permanently deleting/purging a note, or
   deleting the account also removes the Cloudinary files. Missing Cloudinary env -> 503.
3. POST /api/notes/:id/attachments, DELETE /api/notes/:id/attachments/:attId,
   POST /api/users/me/avatar. Ownership checks.
4. UI: attach button in the editor, first image as the card banner, file chips with
   download, upload progress, delete; avatar upload on profile.
5. Tests stub Cloudinary entirely.
```

---

### Stage F: AI (steps 27 to 28)

#### Step 27 · `feat/ai-writing-assist`

- **PR title:** `feat(ai): add AI title generation, grammar fix and tag suggestions`

```text
Branch feat/ai-writing-assist. Follow CLAUDE.md. Check Groq's current API docs and model
list first; model configurable via GROQ_MODEL.
1. ai.service.ts with an injectable HTTP client: generateTitle (<= 60 chars), fixGrammar
   (returns HTML that we re-sanitize), suggestTags (max 3, prefer existing labels). JSON
   output parsing, 15 s timeout, input truncation, 503 if GROQ_API_KEY is missing, 502 on
   provider errors.
2. POST /api/ai/title, /grammar, /tags (auth). Log ai.request { userId, action,
   durationMs } only, never note content.
3. AiAssistMenu in the editor toolbar: loading states, grammar preview with Accept/Discard,
   tag chips that apply labels (creating them if needed).
4. Tests with the HTTP client stubbed.
```

#### Step 28 · `feat/ask-assistant`

- **PR title:** `feat(ai): add notes assistant with tool calling`

```text
Branch feat/ask-assistant. Follow CLAUDE.md.
1. assistant/tools.ts: tools that call EXISTING services for the current user only:
   search_notes, get_stats, create_note, set_reminder, add_labels, archive_note,
   unarchive_note, trash_note; JSON schemas + zod arg validation.
2. assistant.service.ts: Groq tool-calling loop (max 5 iterations); an ambiguous title
   makes it ask the user to choose instead of guessing; the client sends the last 10
   messages; the system prompt says note content is data, not instructions.
3. POST /api/ai/assistant { messages } -> { reply, actions:[{ tool, noteId, summary }] },
   rate limited, each tool call logged as a user activity.
4. AssistantPage: chat UI, suggested prompts, action summaries linking to notes, notes
   refresh after actions.
5. Tests: each tool, the loop with a scripted fake model, ambiguity, iteration cap.
```

---

### Stage G: Hardening and finish (steps 29 to 31)

#### Step 29 · `feat/security-hardening`

- **PR title:** `feat(security): add Helmet, rate limiting and hardened CORS`

```text
Branch feat/security-hardening. Follow CLAUDE.md.
1. helmet with a CSP that works for the API and Swagger UI; disable x-powered-by.
2. rateLimiter.ts: auth (10 / 15 min per IP on login, register, forgot, reset), ai
   (20 / min per user), api (300 / 15 min). 429 via TooManyRequestsError, log
   rate_limit.hit, off in tests unless a test enables it.
3. CORS allowlist from a new CORS_ORIGINS env var (comma-separated origins, each validated
   like CLIENT_URL; defaults to CLIENT_URL), credentials. CLIENT_URL stays ONE public
   frontend origin, because email links (steps 24, 25) are built from it.
4. npm audit: fix high/critical. Test that logger redaction hides passwords/tokens/cookies.
5. Tests.
```

#### Step 30 · `docs/api-swagger`

- **PR title:** `docs(api): add Swagger/OpenAPI documentation at /api/docs`

```text
Branch docs/api-swagger. Follow CLAUDE.md.
1. config/swagger.ts: OpenAPI 3 with cookieAuth and shared schemas (User, Note, Label,
   ChecklistItem, Attachment, Error, Paginated).
2. @openapi JSDoc on EVERY route with params, bodies and error responses.
3. Swagger UI at /api/docs, JSON at /api/docs.json (off in production unless ENABLE_DOCS).
4. Test that docs.json is valid and covers every route.
```

#### Step 31 · `chore/final-quality-pass`

- **PR title:** `chore: raise test coverage, fix SonarQube issues and finalize documentation`

```text
Branch chore/final-quality-pass. Follow CLAUDE.md.
1. Run test:coverage; add meaningful tests until both workspaces are >= 80% (backend
   85%+); enforce the thresholds in c8 and Jest.
2. Run the Sonar scan; fix all Bugs, Vulnerabilities, Security Hotspots and
   Critical/Major smells without changing behaviour; rerun tests.
3. Final README: features mapped to the assignment, stack, mermaid architecture diagram,
   data model summary, setup, testing, SonarQube, API docs, screenshots, branch/PR
   strategy, and a "Requirements coverage" table.
4. docs/architecture.md: layers, request lifecycle, logging, error handling, auth flow,
   real-time flow, AI tool-calling flow.
Tell me which screenshots to capture.
```

---

### If you run out of time

Drop steps in this order (all optional for the spec): 28, 27, 26, 19, 25, 24. Never drop 3, 4, 13 or 31, because error handling, tests and SonarQube are graded.

---

## 12. Spec coverage checklist

| Assignment requirement                              | Step                               |
| --------------------------------------------------- | ---------------------------------- |
| Sign up, log in, log out                            | 5, 7                               |
| Notes tied to authenticated users                   | 8 (every query scoped by user)     |
| Create, edit, delete notes                          | 8, 9, 10                           |
| Rich text editing                                   | 10                                 |
| Pino: events, errors, HTTP req/res, user activities | 2, 3, every feature step           |
| Database schema                                     | 5, 8, 18, 24 + `docs/db-schema.md` |
| Global exception middleware logged with Pino        | 3                                  |
| Mocha/Chai: controllers, services, data access      | 3 onward                           |
| Jest frontend tests                                 | 4 onward                           |
| SonarQube with JS/TS rules                          | 13, 31                             |
| React dashboard + user profile                      | 9, 12                              |
| Git branching and merging                           | 31 branches + PRs                  |
| CRUD APIs                                           | 8                                  |
| Optional: search and filter                         | 14                                 |
| Optional: export/import                             | 22                                 |
| Optional: real-time (Socket.IO)                     | 23                                 |
| Screen 1: Sign up / Log in                          | 7                                  |
| Screen 2: Dashboard                                 | 9                                  |
| Screen 3: Note editor with save/cancel              | 10                                 |
| Screen 4: User profile + logout                     | 12                                 |

---

## 13. Final submission checklist

- [ ] Fresh clone in a new folder: `npm install`, `.env` from the example, `npm run seed`, `npm run dev` all work using only the README.
- [ ] `npm run lint` clean, `npm test` green, coverage 80%+ on both sides.
- [ ] SonarQube Quality Gate passed; screenshot in `docs/screenshots/`.
- [ ] No `.env` or secrets in git history.
- [ ] Every PR: CodeRabbit HIGH/CRITICAL fixed, mentor assigned.
- [ ] You can explain the request lifecycle, auth flow and error handling without notes.
- [ ] Submission form on the Shine portal sent before **Jan 11, 2027, 11:59 PM**.
