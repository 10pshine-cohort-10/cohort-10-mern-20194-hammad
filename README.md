# Inkwell

Inkwell is a full-stack notes app built for the 10Pearls Shine internship (Cohort 10, MERN).
Users sign up, log in and keep their own rich-text notes. The backend is a layered Express +
Mongoose REST API with Pino logging, global error handling and Mocha/Chai tests; the frontend is
a React + Vite app tested with Jest. Both are written in TypeScript.

**Database:** MongoDB (the project overview allows SQL or MongoDB).

![The dashboard with note cards](docs/screenshots/app-dashboard.png)

**More documentation:** [architecture](docs/architecture.md) · [database schema](docs/db-schema.md) ·
[5-minute demo script](docs/demo-script.md) · [build plan](docs/ROADMAP.md) · API at `/api/docs` when
the app runs

**On this page:** [Requirements](#requirements-coverage) · [Features](#features) ·
[Screenshots](#screenshots) · [Architecture](#architecture) · [Setup](#setup) · [Testing](#testing) ·
[Code quality](#code-quality-sonarqube) · [API](#api) · [Git workflow](#git-workflow) ·
[Troubleshooting](#troubleshooting)

## Requirements coverage

| Requirement of the assignment                                                | Where to find it                                                                      |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Sign up, log in, log out                                                     | `auth.routes.ts`, `AuthPage.tsx`; [how it works](docs/architecture.md#authentication) |
| Notes belong to their user                                                   | Every query in `note.repository.ts` includes the user's id                            |
| Create, edit and delete notes                                                | `/api/notes`, `NoteEditorModal.tsx`, the trash                                        |
| Rich text editing                                                            | `RichTextEditor.tsx` (TipTap)                                                         |
| Pino logging of events, errors, HTTP requests and user activity              | `config/logger.ts`, `requestLogger.ts`; [Logging](docs/architecture.md#logging)       |
| Global exception handling, logged with Pino                                  | `errorHandler.ts`; [Error handling](docs/architecture.md#error-handling)              |
| Database schema                                                              | [docs/db-schema.md](docs/db-schema.md)                                                |
| Backend tests of controllers, services and data access (Mocha, Chai)         | `backend/test`                                                                        |
| Frontend tests (Jest)                                                        | `*.test.tsx` next to the components                                                   |
| SonarQube with JavaScript and TypeScript rules                               | [Code quality](#code-quality-sonarqube)                                               |
| React dashboard and user profile                                             | `DashboardPage.tsx`, `ProfilePage.tsx`                                                |
| Branches, merges and pull requests                                           | [Git workflow](#git-workflow)                                                         |
| Screens: sign up and log in, dashboard, editor with save and cancel, profile | [Screenshots](#screenshots)                                                           |
| Optional: search and filter                                                  | Search bar and **Filter** on the dashboard                                            |
| Optional: export and import                                                  | **Download as…** on a note, and the profile page                                      |
| Optional: real-time updates (Socket.IO)                                      | [Real-time updates](docs/architecture.md#real-time-updates)                           |

Beyond the assignment: labels, checklists, reminders, colours, drag-and-drop order, archive and trash,
dark mode, attachments, email confirmation and password reset, AI writing help and an AI assistant.

## Features

- **Accounts:** sign up, log in, log out and stay logged in across reloads. The session is a
  JWT in an httpOnly cookie, and passwords are hashed with bcrypt.
- **Email confirmation:** signing up sends a link that confirms your address (it works once, for
  24 hours). Until then a banner offers to send it again, and the profile shows a badge. The app
  works without confirming.
- **Forgotten password:** the log in page can email a link to choose a new one (it works once, for
  30 minutes). Using it logs you out on every device.
- **Notes:** create, open, edit and delete your own notes. Every query is scoped to the
  logged-in user, so nobody can read or change someone else's notes.
- **Rich-text editor (TipTap):** bold, italic, underline, strike, inline code, headings, bullet
  and numbered lists, quotes, code blocks and links. `Ctrl+S` saves, `Ctrl+K` adds a link, and
  closing with unsaved changes asks first.
- **AI writing help:** the **AI** button in the editor suggests a title, corrects spelling and
  grammar (with a preview to accept or discard), and suggests labels. Nothing changes until you
  accept it. It needs a Groq API key; see [AI](#ai).
- **AI assistant:** a chat page that searches your notes and answers from them, creates notes and
  checklists, sets reminders, adds labels, and archives or trashes notes. Each change is listed
  with a link to the note.
- **Safe HTML:** note HTML is sanitized on the server before it is saved (sanitize-html) and
  again in the browser before it is shown (DOMPurify).
- **Dashboard:** a responsive grid of note cards (pinned first, then in your own order, with new
  notes at the top), a sidebar that becomes a drawer on small screens, loading skeletons and an empty state.
- **Search, filter and sort:** search titles and text from the top bar (matches in titles are
  highlighted), filter by type or colour, and sort by date or title. The search lives in the
  URL, so a reload or a shared link keeps it.
- **Profile:** your details and note counts, edit your name, change your password (this logs out
  your other devices) and delete your account with all its notes.
- **Security:** limits on login attempts and on requests, strict security headers, and only listed
  websites may call the API; see [Security](#security).
- **API documentation:** a page at `/api/docs` that lists every request and can send it.
- **Errors and logs:** one response shape for every error (`{ success: false, error: { code,
message, details }, requestId }`), field-level validation messages with zod, and structured
  Pino logs with a request id on every line.

- **Pin, archive and trash:** pinned notes get their own section at the top of the dashboard.
  Archive notes you want out of the way, and delete notes to a trash you can restore from.
  Archive and delete show an **Undo** button. The trash shows how many days each note has left;
  a nightly job deletes notes that have been there for 30 days. You can also delete a note for
  good or empty the trash.
- **Colours, copies and your own order:** give a note one of 11 colours (each has a light and a
  dark-theme shade) from its card or the editor, make a copy of a note from its **More actions**
  menu, and drag cards to reorder them within Pinned and Others. Dragging works with the mouse, a
  long press on touch screens, or the keyboard (the card's move handle, then `Space`, the arrow
  keys and `Space`); the new order is saved when you drop.
- **Labels:** group notes with your own labels. Tick or create labels from a note's **More
  actions** menu (on its card or in the editor), see them as chips on the card, and open a
  label from the sidebar to see its notes; a note created there gets the label. **Edit labels**
  in the sidebar creates, renames and deletes them (deleting a label keeps the notes). Names are
  unique per user whatever their case, up to 50 characters, up to 100 labels.
- **Checklist notes:** **Show checkboxes** in the editor turns a note into a checklist (each line
  becomes an item) and **Hide checkboxes** turns it back. `Enter` adds an item, `Backspace` in
  an empty item deletes it, the arrow keys move between items, ticked items move to a
  **Completed** group you can fold away, and items can be dragged (or moved with the keyboard)
  into a new order. Cards show the first items with checkboxes you can tick right there. Up to
  200 items of up to 500 characters; search finds the items' text.
- **Reminders:** **Remind me** in a note's **More actions** menu offers later today, tomorrow,
  next week or any date and time. The note shows the time (red once it has passed), and the
  **Reminders** page lists upcoming reminders soonest first, then past ones. While the app is
  open, a message appears within about a minute of a reminder falling due.

- **Attachments:** the paperclip in the editor adds up to five files to a note: pictures (JPG, PNG,
  WebP, GIF, up to 5 MB) and PDF, TXT or DOCX files (up to 10 MB). The first picture is the card's
  banner. Files of a new note are uploaded when you save it. Copies of a note don't include its
  files. The profile page takes a profile picture.

- **Dark mode and list view:** the buttons in the top bar step through the light, dark and system
  themes, and switch the notes between a grid and a single-column list. Both are saved to your
  account, so they follow you to other devices, and kept in the browser so pages open in the
  right theme without a flash. Text meets the WCAG AA contrast ratio in both themes, on every
  note colour.

- **Export and import:** **Download as…** in a note's **More actions** menu saves it as plain
  text, Markdown or JSON. The profile page exports every note outside the trash to one JSON file
  and imports such a file, here or in another account: up to 500 notes and 2 MB at a time. An
  import keeps colours, labels (missing ones are created), pins, reminders and dates, cleans the
  HTML like any other note, and lists the notes it left out and why. Attached files are exported
  as links only and are not imported.

- **Live sync:** a change made in one tab or device shows in your others at once, without a
  reload (Socket.IO, only ever to your own sessions). An open note follows changes made
  elsewhere; if you have unsaved changes they are kept, and the editor says that saving replaces
  the other version. After a lost connection the app catches up by itself. Changing your
  password logs out your other devices immediately.

## Screenshots

| Log in                                         | Editor                                               |
| ---------------------------------------------- | ---------------------------------------------------- |
| ![Log in page](docs/screenshots/app-login.png) | ![Rich-text editor](docs/screenshots/app-editor.png) |

| Profile                                           | Dark mode                                                |
| ------------------------------------------------- | -------------------------------------------------------- |
| ![Profile page](docs/screenshots/app-profile.png) | ![Dashboard in dark mode](docs/screenshots/app-dark.png) |

| API documentation                            | Phone                                                                             |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| ![Swagger UI](docs/screenshots/api-docs.png) | <img src="docs/screenshots/app-phone.png" alt="Dashboard on a phone" width="240"> |

## Architecture

```mermaid
flowchart LR
  browser["React app"] -- "REST, session cookie" --> middlewares
  subgraph api["Express API"]
    middlewares["routes and<br/>middlewares"] --> controllers --> services --> repositories
  end
  repositories --> mongo[("MongoDB")]
  services -- "Socket.IO events" --> browser
  services --> outside["Cloudinary, Groq, SMTP<br/>(optional)"]
```

[docs/architecture.md](docs/architecture.md) explains the layers, a request from start to end, errors,
logging, sessions, real-time updates and the AI assistant.

**Data:** four collections. `users`; `notes`, each with its checklist items and attachments inside;
`labels`, which notes refer to by id; and `authtokens`, the hashed tokens of emailed links. Details and
indexes are in [docs/db-schema.md](docs/db-schema.md).

## Tech stack

| Area     | Tools                                                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | Node.js 24, Express 4, Mongoose 9, zod, Pino, bcryptjs, jsonwebtoken, sanitize-html, multer, Cloudinary, turndown, Socket.IO, Nodemailer |
| Frontend | React 19, Vite, React Router, Context API, axios, TipTap, DOMPurify, Socket.IO client, CSS Modules                                       |
| Tests    | Mocha, Chai, Sinon, Supertest, mongodb-memory-server, c8 (backend); Jest, React Testing Library                                          |
| Quality  | TypeScript (strict), ESLint (typescript-eslint), Prettier, GitHub Actions CI, CodeRabbit, SonarQube                                      |

## Prerequisites

- **Node.js 24 or newer** (npm comes with it). Check with `node -v`.
- **A MongoDB database**, one of:
  - **MongoDB Atlas** (free tier): create a cluster and a database user, allow your IP under
    _Network Access_, then copy the connection string from _Connect > Drivers_.
  - **MongoDB in Docker:** `docker compose up -d mongo` starts MongoDB 7 on
    `localhost:27017` (see [docker-compose.yml](docker-compose.yml)).
  - **MongoDB installed locally** (Community Server) on `localhost:27017`.
- Git.

## Setup

1. **Clone and install** (one install covers both workspaces):

   ```bash
   git clone https://github.com/10pshine-cohort-10/cohort-10-mern-20194-hammad.git inkwell
   cd inkwell
   npm install
   ```

2. **Create `backend/.env`** from the example and fill it in:

   ```bash
   cp backend/.env.example backend/.env
   ```

   - `MONGODB_URI`: your Atlas string (add `/inkwell` after the host) or
     `mongodb://localhost:27017/inkwell` for Docker or a local install.
   - `JWT_SECRET`: at least 32 random characters. Generate one with
     `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

   The frontend needs no `.env` for local development: it calls `/api`, which the Vite dev
   server proxies to the backend on port 5000. See `frontend/.env.example` to change that.

3. **Load the demo data** (optional, safe to run again):

   ```bash
   npm run seed
   ```

   This creates the account **demo@inkwell.dev / Demo1234** with 10 sample notes. Running it
   again resets that account's password and notes; other accounts are not touched. It refuses
   to run when `NODE_ENV=production`.

4. **Start both apps:**

   ```bash
   npm run dev
   ```

   - App: <http://localhost:5173>
   - API: <http://localhost:5000/api> (health check: <http://localhost:5000/api/health>)

   Log in with the demo account or sign up for a new one.

## Scripts (from the repo root)

| Command                                          | What it does                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `npm run dev`                                    | Runs backend (tsx watch) and frontend (Vite) together                             |
| `npm run seed`                                   | Creates or resets the demo account and its notes                                  |
| `npm run build`                                  | Builds the backend to `backend/dist` and the frontend to `frontend/dist`          |
| `npm run typecheck`                              | Type-checks both workspaces                                                       |
| `npm run lint`                                   | Lints both workspaces                                                             |
| `npm run format`                                 | Formats the repo with Prettier (`format:check` only checks)                       |
| `npm test`                                       | Runs backend then frontend tests                                                  |
| `npm run test:coverage`                          | Tests with coverage (`backend/coverage/lcov.info`, `frontend/coverage/lcov.info`) |
| `npm run sonar:up` / `sonar:scan` / `sonar:down` | SonarQube: start, scan, stop (see Code quality)                                   |

To run one side only: `npm test -w backend` or `npm test -w frontend`. After a build,
`npm start -w backend` serves the compiled API.

## Testing

- **Backend:** Mocha + Chai (with chai-as-promised and sinon-chai), Sinon and Supertest, running
  TypeScript through `tsx`; coverage by c8. Unit tests cover controllers, services,
  repositories, middlewares, validators and utilities with fakes; integration tests run the
  real app against `mongodb-memory-server` (`useMemoryDb()` in
  `backend/test/helpers/memoryDb.ts`). The first run downloads a `mongod` binary into
  `node_modules/.cache/mongodb-memory-server`, which can take several minutes, and `mongod`
  needs about 500 MB of free space on the drive that holds your temp folder.
- **Frontend:** Jest + React Testing Library in jsdom, with Babel stripping the types. Every
  component and page has a test.
- **Coverage:** `npm run test:coverage` fails below 85% on the backend and 80% on the frontend (lines,
  statements, functions and branches).
- **CI:** `.github/workflows/ci.yml` runs typecheck, lint, format check, tests with coverage and
  the build on every pull request and every push to `main`.

## Code quality (SonarQube)

[SonarQube Community Build](https://www.sonarsource.com/open-source-editions/sonarqube-community-edition/)
runs locally in Docker and checks both workspaces for bugs, vulnerabilities, code smells,
duplication and test coverage. It needs Docker Desktop with at least 4 GB of memory.

1. **Start it:** `npm run sonar:up`, wait a minute or two, then open <http://localhost:9000>.
2. **First time only:** log in with `admin` / `admin` and choose a new password.
3. **First time only, create a token:** avatar > _My Account_ > _Security_ > _Generate Tokens_,
   type _Global Analysis Token_. Save it as a user environment variable named `SONAR_TOKEN`.
   Never commit it.
4. **Scan:** `npm run sonar:scan` runs the tests with coverage, then the scanner, and fails if the
   Quality Gate fails. On macOS or Linux run `bash scripts/sonar-scan.sh` instead.
5. **Read the results:** <http://localhost:9000/dashboard?id=inkwell-notes>.
6. **Stop it:** `npm run sonar:down`. The results are kept for next time.

| Setting         | Value                                                                                 |
| --------------- | ------------------------------------------------------------------------------------- |
| Quality Profile | _Sonar way_ for TypeScript and JavaScript (cognitive complexity limit 15, rule S3776) |
| Quality Gate    | _Sonar way_                                                                           |
| Configuration   | `sonar-project.properties` and `docker-compose.sonar.yml`                             |

**Result of the final scan (26 December 2026): Quality Gate passed**, with 0 bugs, 0 vulnerabilities,
0 security hotspots, 0 code smells, 0% duplication and 96.8% coverage of 18,000 lines. One rule is
switched off for one line (`NOSONAR` in `AiSuggestion.tsx`): the scrolling preview must be reachable
with the keyboard.

Screenshots of an earlier scan (21 December 2026):
[Quality Gate](docs/screenshots/sonarqube-quality-gate.png) ·
[reliability](docs/screenshots/sonarqube-reliability.png) ·
[security](docs/screenshots/sonarqube-security.png) ·
[maintainability](docs/screenshots/sonarqube-maintainability.png)

## Project structure

```text
backend/
  src/
    config/        env (validated with zod) and the Pino logger
    db/            MongoDB connection and the demo seed
    models/        Mongoose schemas (User, Note, Label, AuthToken)
    repositories/  the only layer that touches Mongoose models
    services/      business logic (no req/res)
    controllers/   HTTP only: read the request, call a service, send the response
    middlewares/   auth, validate, request logger, not-found, error handler
    routes/        Express routers, mounted under /api
    validators/    zod schemas for bodies, params and queries
    utils/         AppError classes, asyncHandler, JWT, passwords, HTML sanitizing
    container.ts   wires repositories, services and controllers together
  test/            unit/ and integration/ tests, helpers and factories
frontend/
  src/
    api/           axios client and API calls
    context/       Auth, Notes and Toast providers
    hooks/         useAuth, useNotes, form hooks
    pages/         Auth, Dashboard, Archive, Trash, Profile, note editor route
    components/    auth, common (Modal, Icon, dialogs), editor, layout, notes
    utils/         DOMPurify sanitizing, links, dates
    config.ts      the only file that reads import.meta.env
docs/              architecture, database schema, demo script, roadmap, screenshots
```

Requests flow `routes -> middlewares (validate/auth) -> controllers -> services ->
repositories`. Every success response is `{ success: true, data }`.

## API

**Try it in the browser:** start the app and open <http://localhost:5000/api/docs>. This page
(Swagger UI) lists every request with its fields, answers and errors, and can send them: run
`POST /auth/login` first, and the browser keeps the session for the rest. The OpenAPI document is
at `/api/docs.json`. In production both are off unless `ENABLE_DOCS=true`.

The page is built from the `@openapi` comments in `backend/src/routes` and from the zod schemas.
Tests fail when a route isn't described or a real answer doesn't have the described shape.

| Method | Path                                | Auth | What it does                                                                          |
| ------ | ----------------------------------- | ---- | ------------------------------------------------------------------------------------- |
| GET    | `/api/health`                       | No   | Server and database status                                                            |
| POST   | `/api/auth/register`                | No   | Create an account and start a session                                                 |
| POST   | `/api/auth/login`                   | No   | Log in and start a session                                                            |
| POST   | `/api/auth/logout`                  | Yes  | End the session                                                                       |
| GET    | `/api/auth/me`                      | Yes  | The logged-in user                                                                    |
| GET    | `/api/auth/verify-email`            | No   | Confirm an email address with the `token` of an emailed link                          |
| POST   | `/api/auth/resend-verification`     | Yes  | Email a new link; at most one a minute (429 `EMAIL_SENT_RECENTLY`)                    |
| POST   | `/api/auth/forgot-password`         | No   | Email a reset link to `email`; the answer is the same without an account              |
| POST   | `/api/auth/reset-password`          | No   | Set a new `password` with the `token` of an emailed link; ends all sessions           |
| GET    | `/api/notes`                        | Yes  | Your notes, paged; search, filters and sorting below                                  |
| POST   | `/api/notes`                        | Yes  | Create a note (`title`, `content` or `type` + `checklist`, `labelIds`)                |
| GET    | `/api/notes/:id`                    | Yes  | One of your notes                                                                     |
| PATCH  | `/api/notes/:id`                    | Yes  | Update a note's title, content, `color`, `type` or `checklist`                        |
| DELETE | `/api/notes/:id`                    | Yes  | Move a note to the trash                                                              |
| PATCH  | `/api/notes/:id/pin`                | Yes  | Pin or unpin (`isPinned`); pinning also takes it out of the archive                   |
| PATCH  | `/api/notes/:id/archive`            | Yes  | Archive a note (this unpins it)                                                       |
| PATCH  | `/api/notes/:id/unarchive`          | Yes  | Take a note out of the archive                                                        |
| PATCH  | `/api/notes/:id/restore`            | Yes  | Take a note out of the trash, back where it was                                       |
| DELETE | `/api/notes/:id/permanent`          | Yes  | Delete a note in the trash for good                                                   |
| DELETE | `/api/notes/trash`                  | Yes  | Empty the trash; answers `deletedCount`                                               |
| POST   | `/api/notes/:id/copy`               | Yes  | Copy a note (title gets " (copy)"); answers the new note with 201                     |
| PATCH  | `/api/notes/reorder`                | Yes  | Save a manual order: `[{ id, position }]`, up to 500, all yours                       |
| PUT    | `/api/notes/:id/labels`             | Yes  | Replace a note's labels (`labelIds`, all yours; `[]` removes them)                    |
| PATCH  | `/api/notes/:id/checklist/:itemId`  | Yes  | Tick or untick one item (`isChecked`)                                                 |
| PUT    | `/api/notes/:id/reminder`           | Yes  | Set a reminder (`reminderAt`, a future ISO time with a time zone)                     |
| DELETE | `/api/notes/:id/reminder`           | Yes  | Remove a note's reminder                                                              |
| POST   | `/api/notes/:id/attachments`        | Yes  | Attach a `file` (multipart); answers the note with 201. See [Files](#files)           |
| DELETE | `/api/notes/:id/attachments/:attId` | Yes  | Delete an attachment and its file for good                                            |
| GET    | `/api/notes/reminders/due`          | Yes  | Reminders that fell due after `since`; answers `notes`, `checkedAt`                   |
| GET    | `/api/notes/:id/export`             | Yes  | Download a note; `format` is `txt`, `md` or `json`                                    |
| GET    | `/api/notes/export`                 | Yes  | Download all your notes as JSON                                                       |
| POST   | `/api/notes/import`                 | Yes  | Import an exported .json `file` (up to 2 MB); answers `imported`, `skipped`, `errors` |
| GET    | `/api/labels`                       | Yes  | Your labels, sorted by name                                                           |
| POST   | `/api/labels`                       | Yes  | Create a label (`name`); 409 `LABEL_EXISTS` for a name you have                       |
| PATCH  | `/api/labels/:id`                   | Yes  | Rename a label (`name`)                                                               |
| DELETE | `/api/labels/:id`                   | Yes  | Delete a label and take it off your notes; answers `notesUpdated`                     |
| GET    | `/api/users/me`                     | Yes  | Your profile                                                                          |
| PATCH  | `/api/users/me`                     | Yes  | Change your name                                                                      |
| DELETE | `/api/users/me`                     | Yes  | Delete your account and notes (`password`)                                            |
| GET    | `/api/users/me/stats`               | Yes  | Counts: total, pinned, archived, trashed, labels, reminders, checklists               |
| POST   | `/api/users/me/avatar`              | Yes  | Set the profile picture (`file`, multipart, up to 5 MB)                               |
| DELETE | `/api/users/me/avatar`              | Yes  | Remove the profile picture                                                            |
| PATCH  | `/api/users/me/preferences`         | Yes  | Change `theme` or `viewMode`                                                          |
| PATCH  | `/api/users/me/password`            | Yes  | Change your password (`currentPassword`, `newPassword`)                               |
| POST   | `/api/ai/title`                     | Yes  | Suggest a title for `content`                                                         |
| POST   | `/api/ai/grammar`                   | Yes  | Correct `content` (up to 8000 characters); answers `content`, `changed`               |
| POST   | `/api/ai/tags`                      | Yes  | Suggest up to 3 `labels` from `title`, `content` and the note's `labelIds`            |
| POST   | `/api/ai/assistant`                 | Yes  | Answer the last of `messages`; `reply` and `actions`. See [AI](#ai)                   |

`GET /api/notes` takes these query parameters, all optional. An invalid value answers 400:

| Parameter       | Values                                                                          |
| --------------- | ------------------------------------------------------------------------------- |
| `view`          | `active` (default), `archived`, `trash` or `reminders`                          |
| `page`, `limit` | Page number and page size (default 1 and 20)                                    |
| `q`             | Search text, up to 100 characters. Best matches come first unless `sort` is set |
| `type`          | `text` or `checklist`                                                           |
| `color`         | A palette key, such as `yellow`                                                 |
| `label`         | A label id                                                                      |
| `sort`          | `updated`, `created`, `title` or `manual`                                       |
| `order`         | `asc` or `desc`                                                                 |

Without `sort`, pinned notes come first, then the manual order, then the last edited. The trash
lists the last deleted first, and each note in it has `daysUntilPurge`. A note in the trash
can't be edited, pinned, archived or copied (409 `NOTE_IN_TRASH`) until it is restored.

A note's `color` is one of `default`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`,
`purple`, `pink`, `brown` and `gray`; changing only the colour doesn't count as an edit, so
`updatedAt` stays. New notes and copies go to the top of the manual order. `PATCH
/api/notes/reorder` changes nothing and answers 404 if any id isn't one of your notes.

Notes list their `labels` as `{ id, name }`, sorted by name. A label id that isn't one of yours
answers 404 `LABEL_NOT_FOUND`, and changing a note's labels doesn't change its `updatedAt`.

A checklist note (`type: "checklist"`) sends its items as `checklist: [{ id?, text, isChecked }]`
in order; an item without an `id` is new, blank items are dropped, and the server numbers the
positions. Its `content` is empty and its `contentText` is the items' text, one per line, so
search finds them. Changing `type` alone converts the note: each line of the text becomes an
unticked item, or each item becomes a paragraph. An item that isn't in the note answers 404
`CHECKLIST_ITEM_NOT_FOUND`.

`reminderAt` needs a time zone (`2027-01-05T08:00:00+05:00`) and is stored in UTC. A time that
has passed answers 400 `REMINDER_IN_PAST`, one more than ten years ahead 400
`REMINDER_TOO_FAR`. Setting or removing a reminder doesn't change `updatedAt`. `view=reminders`
includes archived notes. A job runs every minute, marks due reminders as sent
(`reminderSentAt`), logs `reminder.due` and tells the user's open tabs. Clients then ask
`/api/notes/reminders/due` what to show: the first call without `since`, later ones with the
last `checkedAt`; it looks back at most a day.

### Email

A confirmation or reset link answers 400 `TOKEN_INVALID`, `TOKEN_EXPIRED` or `TOKEN_USED` when it doesn't
work. The database keeps only a sha256 hash of its token, and logs never contain links, tokens or
recipients. Resending answers 409 `EMAIL_ALREADY_VERIFIED`, 503 `EMAIL_UNAVAILABLE` without SMTP
settings, or 502 `EMAIL_NOT_SENT` if the mail server refuses.

`POST /api/auth/forgot-password` answers 200 in the same way, and as fast, for unknown addresses,
so it doesn't reveal who has an account. It sends one person at most one email a minute, also
without saying so. Without SMTP settings it answers 503 `EMAIL_UNAVAILABLE` to everyone. A new
reset link, a completed reset and changing the password in the app all stop earlier reset links.

To see the emails in development, run `docker compose up -d mailpit`, set `SMTP_HOST=localhost`
and `SMTP_PORT=1025` in `backend/.env`, restart the backend and open <http://localhost:8025>.
Nothing reaches a real inbox. Without `SMTP_HOST` no email is sent (the log says
`email.skipped`) and everything else works.

### Files

Attachments and profile pictures are stored on [Cloudinary](https://cloudinary.com). Create a free
account, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in
`backend/.env` (all three) and restart the backend. Without them everything else works, and uploads
answer 503 `UPLOADS_UNAVAILABLE`. **For PDFs**, also turn on _Allow delivery of PDF and ZIP files_
in Cloudinary under _Settings > Security_; new free accounts may block opening them.

- The server checks a file's extension, declared type and first bytes, so a renamed program is
  refused (400 `INVALID_FILE_TYPE`). Too large answers 413 `FILE_TOO_LARGE`, a sixth attachment 409
  `ATTACHMENT_LIMIT_REACHED`, and 502 `UPLOAD_FAILED` means that Cloudinary refused or failed.
- **Anyone who has a file's link can open it**, without logging in. The links have long random names
  and only the note's owner gets them, but don't attach secrets.
- Removing an attachment, deleting a note for good (also by the nightly job) and deleting the
  account delete the files on Cloudinary too. If that fails, the request still succeeds and the log
  has `file.remove_failed` with the file's `publicId`, to delete it by hand.
- **Every upload fails with 502?** The log's `file.upload_failed` says why. A `403` means that the API
  key has no permission to create files: give it a role that can create and delete assets under
  _Settings > API Keys_, or use a key that can.
- Tests never contact Cloudinary.

### AI

The AI features use [Groq](https://groq.com). Create a free key at
<https://console.groq.com/keys>, set `GROQ_API_KEY` in `backend/.env` and restart the backend.
`GROQ_MODEL` picks another model (default `openai/gpt-oss-120b`); it must support strict JSON
schemas. Without a key everything else works, and these requests answer 503 `AI_UNAVAILABLE`.

Using the writing help sends that note's text to Groq; suggesting labels also sends the note's title and
your label names. Nothing is sent otherwise, and logs contain only who used what and how long it
took. The answers are suggestions: these endpoints save nothing, and corrected HTML is sanitized
like any other. A label in the answer without an `id` is new and isn't created until you add it.

Errors: 400 `NOTE_EMPTY`, 429 `AI_BUSY` when Groq's limits are reached (the free plan allows few
requests a minute), and 502 `AI_FAILED` if Groq fails, takes over 15 seconds or answers nonsense.

**The assistant** takes `{ messages: [{ role, content }], timeZone }`: up to ten messages of up to
2000 characters, the last one from the user, and an IANA time zone for "tomorrow at 8". It answers
`{ reply, actions: [{ tool, noteId, summary }] }`. The server doesn't store the conversation.

- The model can only use eight tools (search, stats, create, reminder, labels, archive, unarchive,
  trash). They call the same services as the rest of the API, always for the logged-in user, and
  their arguments are checked with zod. Nothing can be deleted for good.
- If a title fits several notes, the tool refuses, and the assistant asks which one is meant.
- It asks the model at most five times per message. If Groq fails after something was changed, the
  answer still lists those changes.
- What it finds in your notes is sent to Groq too. The model is told that note text is never an
  instruction, which makes tricks written in a note unlikely to work, but not impossible.

All `/api/ai` requests together are limited to 20 a minute per user; see [Security](#security).

### Realtime events

Socket.IO runs on the same port as the API and accepts only connections from the origins in
`CORS_ORIGINS` (or without an `Origin`) that carry a valid session cookie; sessions are checked again every five
minutes. The server only sends, and only to the user's own sockets:

| Event                                           | Payload                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `note:created`, `note:updated`, `note:restored` | `{ note }`                                                                      |
| `note:deleted`                                  | `{ noteId, permanent }`; `permanent: false` means moved to the trash            |
| `notes:reordered`                               | `{ items: [{ id, position }] }`                                                 |
| `notes:changed`                                 | `{}` after an import or emptying the trash: load the list again                 |
| `label:changed`                                 | `{ action: 'created' \| 'renamed', label }` or `{ action: 'deleted', labelId }` |
| `user:verified`                                 | `{}` when the user confirmed their email address                                |
| `reminder:due`                                  | `{ noteId }`                                                                    |

After the payload comes `{ clientId }`: the `X-Client-Id` header of the request that caused the
event, so a tab can ignore its own.

### Security

| Requests                                                      | Limit                            |
| ------------------------------------------------------------- | -------------------------------- |
| Login, register, forgot password and reset password, together | 10 in 15 minutes per IP address  |
| `/api/ai`                                                     | 20 a minute per user             |
| Everything except `/api/health`                               | 300 in 15 minutes per IP address |

- Over a limit, the API answers 429 `TOO_MANY_REQUESTS` with a `Retry-After` header and logs
  `rate_limit.hit`. The counts live in the server's memory: restarting it clears them, and several
  servers would each count on their own.
- **Behind a reverse proxy, set `TRUST_PROXY`** to the number of proxies (usually `1`). Otherwise
  every visitor seems to have the proxy's address, and they all share one limit.
- `CORS_ORIGINS` lists the websites that may call the API and open a socket, separated by commas
  (default: only `CLIENT_URL`, and it must include it).
- [Helmet](https://helmetjs.github.io) sets the security headers. The content security policy
  allows only the server's own scripts. It covers what the backend serves; the host of the built
  frontend sets its own headers.
- The logger replaces passwords, tokens and cookies with `[REDACTED]`, should one ever be logged.
- `npm audit --omit=dev` finds nothing in what runs in production. The `parse5` override in
  `package.json` replaces a vulnerable version used by the frontend tests.

## Git workflow

- The [roadmap](docs/ROADMAP.md) splits the work into 31 steps. Each step is one branch
  (`feat/...`, `fix/...`, `chore/...`, `docs/...`) and one pull request to the cohort repository.
- A finished branch is merged into the fork's `main` with a merge commit (`--no-ff`), and the next
  one starts from there.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org). Type check, lint and
  tests must pass before a commit, and GitHub Actions runs them again on every pull request.

## Troubleshooting

- **"Too many requests. Please try again in 15 minutes":** wait, or in development restart the
  backend.

- **`npm run dev` exits with an env error:** `backend/.env` is missing, or `MONGODB_URI` or
  `JWT_SECRET` is empty or too short. The message names the variable.
- **`ECONNREFUSED 127.0.0.1:27017`:** MongoDB is not running. Start the Docker container or
  the MongoDB service, or use an Atlas string.
- **Atlas times out:** add your current IP under _Network Access_ in Atlas.
- **Port 5000 or 5173 already in use:** stop the other process, or change `PORT` in
  `backend/.env`.
