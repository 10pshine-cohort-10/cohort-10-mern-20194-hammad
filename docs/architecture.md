# Architecture

How Inkwell is put together, and why. The data model is in [db-schema.md](db-schema.md) and the
API in the [README](../README.md#api).

- [Overview](#overview)
- [Backend layers](#backend-layers)
- [Life of a request](#life-of-a-request)
- [Error handling](#error-handling)
- [Logging](#logging)
- [Authentication](#authentication)
- [Real-time updates](#real-time-updates)
- [AI assistant](#ai-assistant)
- [Files](#files)
- [Background jobs](#background-jobs)
- [Frontend](#frontend)
- [Testing](#testing)

## Overview

```mermaid
flowchart LR
  browser["React app<br/>(browser)"]
  subgraph server["Node.js server"]
    express["Express API"]
    sockets["Socket.IO"]
    jobs["Jobs (node-cron)"]
  end
  browser -- "HTTPS + session cookie" --> express
  sockets -- "events" --> browser
  express --> mongo[("MongoDB")]
  jobs --> mongo
  express --> cloudinary["Cloudinary<br/>(files)"]
  express --> groq["Groq<br/>(AI)"]
  express --> smtp["SMTP<br/>(email)"]
  express -- "changes" --> sockets
```

Cloudinary, Groq and SMTP are optional. Without their settings the app starts and works, and only
the features that need them answer 503.

## Backend layers

```mermaid
flowchart TB
  routes["routes<br/>paths and order of middleware"] --> middlewares["middlewares<br/>auth, validation, limits, uploads"]
  middlewares --> controllers["controllers<br/>HTTP only"]
  controllers --> services["services<br/>business rules, no req or res"]
  services --> repositories["repositories<br/>the only code that uses the models"]
  repositories --> models["Mongoose models"]
```

- **Factories instead of globals.** Every repository, service and controller is made by a function
  that takes what it needs, for example `createNoteService({ notes, labels, files, realtime })`.
  `backend/src/container.ts` connects them in one place, and tests pass fakes instead.
- **Repositories return plain records**, not Mongoose documents, so nothing above them depends on
  the database library.
- **Ownership is part of every query.** Note and label queries always include the user's id. A note
  of someone else is answered like one that doesn't exist (404).

## Life of a request

Saving a note, `PATCH /api/notes/:id`:

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as Middlewares
  participant C as Controller
  participant S as Service
  participant R as Repository
  participant D as MongoDB
  B->>M: PATCH /api/notes/:id
  Note over M: request id and log, security headers,<br/>CORS, rate limit, JSON and cookies
  M->>M: requireAuth: check the session
  M->>M: validate: check params and body with zod
  M->>C: req.user, checked input
  C->>S: update(userId, id, input)
  S->>S: sanitize the HTML, work out the plain text
  S->>R: updateForUser(id, userId, changes)
  R->>D: findOneAndUpdate({ _id, user, trashedAt: null })
  D-->>R: the note
  R-->>S: a plain record
  S-->>C: the note (and an event to the user's other tabs)
  C-->>B: 200 { success: true, data: { note } }
```

The order in `backend/src/app.ts` matters. The request logger comes first, so even a request with a
broken body gets an id and a log line. CORS comes before the rate limiter and the body parser, so
the browser can read their refusals. The error handler comes last.

## Error handling

- Code throws an `AppError` subclass (`NotFoundError`, `ConflictError`, ...) with a status and a
  code such as `NOTE_NOT_FOUND`. `asyncHandler` passes rejected promises on to Express.
- The global handler, `backend/src/middlewares/errorHandler.ts`, turns anything thrown into one
  answer. It also understands zod and Mongoose errors, duplicate keys and broken or too large bodies.

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [] },
  "requestId": "0b8e…"
}
```

- It logs 4xx as `request.rejected` (warning) and 5xx as `request.error` with the stack. In
  production a 5xx answers only "Internal server error".
- Outside requests, an unhandled rejection or exception is logged as fatal and stops the process. On
  `SIGINT` and `SIGTERM` the server closes its connections first.
- In the frontend, `api/client.ts` turns every failure, also a lost connection, into an
  `ApiRequestError`. An error boundary catches errors while rendering.

## Logging

Pino writes JSON, or readable lines in development.

- Each request has an id, returned as `X-Request-Id` and in error bodies. Everything logged through
  `req.log` carries it, and the `userId` after login, so one search finds a whole request.
- What users do is logged as events with ids: `user.registered`, `note.created`,
  `note.attachment_added`, `ai.*`.
- Passwords, tokens, cookies and what notes say are never logged. If a secret were passed to the
  logger by mistake, its redaction list replaces it with `[REDACTED]`.

## Authentication

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as MongoDB
  B->>A: POST /api/auth/login
  A->>D: find the user by email
  A->>A: compare with the bcrypt hash
  A-->>B: Set-Cookie: JWT { sub: user id, tv: tokenVersion }, httpOnly
  B->>A: GET /api/notes (the browser adds the cookie)
  A->>A: verify the signature and expiry
  A->>D: load the user
  A->>A: is tv the user's current tokenVersion?
  A-->>B: 200, or 401
```

- **The cookie is httpOnly**, so scripts in the page can't read the session.
- **`tokenVersion` ends sessions.** Changing or resetting the password increases it, which makes all
  earlier tokens invalid without keeping a list of sessions.
- **Login doesn't reveal who has an account.** An unknown email gets the same answer as a wrong
  password and takes about as long. Login attempts are limited per IP address.
- **Emailed links** (confirming an address, a new password) hold a random token. The database keeps
  only its hash; each works once and expires.

## Real-time updates

```mermaid
sequenceDiagram
  participant T1 as Tab 1
  participant A as API
  participant S as Socket.IO
  participant T2 as Tab 2
  T2->>S: connect (session cookie)
  S->>S: same checks as the API, join room user:id
  T1->>A: PATCH /api/notes/:id (X-Client-Id: tab 1)
  A->>S: note:updated to room user:id
  A-->>T1: 200
  S-->>T1: note:updated, clientId: tab 1 (ignored)
  S-->>T2: note:updated (shown)
```

- The server only sends, and only to the rooms of the user whose data changed.
- Services report changes through a small `RealtimeEmitter`. They don't know about Socket.IO, and an
  event never delays or fails the request.
- Sessions of open sockets are checked again every five minutes. A new password closes them at once.
- After a lost connection the frontend loads its list again, since it may have missed events.

## AI assistant

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Assistant service
  participant G as Groq
  participant N as Note, label and user services
  B->>A: messages, time zone
  loop at most 5 times
    A->>G: conversation and the 8 tools
    alt the model wants tools
      G-->>A: for example search_notes({ query })
      A->>A: check the arguments with zod
      A->>N: call the service for this user
      N-->>A: result or error
    else it answers
      G-->>A: text
    end
  end
  A-->>B: reply, and the list of changes made
```

- **The model never touches the database.** Its tools call the same services as the API, with the
  id of the logged-in user, which the model can't choose.
- **Nothing it can do is final:** it can move a note to the trash, but not delete it for good.
- **Note text is data.** The model is told not to follow instructions found in notes. That can't be
  guaranteed, so the limits above are what protects the user.
- If Groq fails halfway, the answer still lists what was already changed.
- The writing help (title, grammar, labels) asks once, checks the answer and saves nothing.

## Files

Uploads are kept in memory, checked (extension, declared type and first bytes), sent to Cloudinary
under a random name, and then added to the note with one conditional update that enforces the limit
of five. If that update fails, the upload is deleted again. Deleting an attachment, a note or an
account also deletes the files; a failure there is logged and doesn't fail the request.

## Background jobs

| Job                 | When         | What it does                                                      |
| ------------------- | ------------ | ----------------------------------------------------------------- |
| `purgeTrash.job.ts` | Every night  | Deletes notes (and files) in the trash for `TRASH_RETENTION_DAYS` |
| `reminders.job.ts`  | Every minute | Marks due reminders as sent and tells the user's open tabs        |

They run inside the server process. With several servers, they would have to move to one of them.

## Frontend

- **State lives in contexts:** Auth, Theme, Toast, Notes, Labels and Realtime. Notes and labels are
  loaded inside the logged-in part of the app, so logging out clears them.
- **Changes show at once** where they are easy to undo (pin, colour, reorder, reminders), and are
  reverted with a message if the server refuses.
- **The URL holds the search, the filters and the open note**, so a reload keeps them.
- **HTML is sanitized twice:** on the server before saving, and with DOMPurify before showing it.
- Dialogs keep the keyboard focus and give it back, and drag-and-drop works with the keyboard.

## Testing

| Kind              | Tools                              | What it checks                                   |
| ----------------- | ---------------------------------- | ------------------------------------------------ |
| Backend unit      | Mocha, Chai, Sinon                 | One controller, service or repository with fakes |
| Backend API       | Supertest, `mongodb-memory-server` | The real app and queries on a throwaway MongoDB  |
| API documentation | Ajv                                | Every route is described, and real answers fit   |
| Frontend          | Jest, React Testing Library        | Components and pages as a user operates them     |

Groq, Cloudinary and the mail server are always replaced by fakes in tests.
