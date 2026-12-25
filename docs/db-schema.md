# Database schema

Inkwell stores its data in MongoDB through Mongoose. Each collection below lists the fields the
app relies on. All collections have `createdAt` and `updatedAt` (Mongoose `timestamps`).

Every repository returns plain objects with `id` instead of `_id`, and never returns the password
hash except to the login check.

## users

Created in step 5 (`backend/src/models/user.model.ts`).

| Field                  | Type    | Rules                                                    |
| ---------------------- | ------- | -------------------------------------------------------- |
| `name`                 | String  | Required, trimmed, 2-50 characters                       |
| `email`                | String  | Required, **unique index**, stored lowercase and trimmed |
| `passwordHash`         | String  | Required, bcrypt (12 rounds), `select: false`            |
| `avatarUrl`            | String  | Optional                                                 |
| `preferences.theme`    | String  | `light` \| `dark` \| `system`, default `system`          |
| `preferences.viewMode` | String  | `grid` \| `list`, default `grid`                         |
| `isVerified`           | Boolean | Default `false` (email verification arrives in step 24)  |
| `tokenVersion`         | Number  | Default `0`, never negative                              |

Indexes: `{ email: 1 }` unique.

### Design notes

- **The password is never stored.** Only a bcrypt hash is kept, and the field is excluded from
  every query unless a query asks for it with `select('+passwordHash')`. Only the login check
  does. `toJSON` also removes it, in case a document is ever serialized directly.
- **Emails are case-insensitive.** They are lowercased before saving and before every lookup,
  so `Ada@Example.com` and `ada@example.com` are the same account, and the unique index
  enforces that even if two sign-ups race.
- **`tokenVersion` ends sessions.** Each login token (JWT) carries the user's `tokenVersion` at
  the time it was issued. Every authenticated request compares it with the current value, so
  incrementing it (a password change does, in the same update as the new hash) logs the user out on every device
  without keeping a list of active sessions.
- **Preferences are embedded.** They are a few small fields that are always read with the user.
  `PATCH /api/users/me/preferences` sets each one separately, so changing the theme on one device
  never undoes a view change made on another.

## notes

Created in step 8 (`backend/src/models/note.model.ts`). Every field the later steps need exists
from the start with a default, so no data migration is needed when those features arrive.

| Field            | Type             | Rules                                                                                                                 |
| ---------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| `user`           | ObjectId → users | Required, indexed. The owner; every query filters on it                                                               |
| `title`          | String           | Trimmed, at most 255 characters, default `''`                                                                         |
| `content`        | String           | Sanitized HTML (`utils/sanitize.ts`), at most 100,000 chars                                                           |
| `contentText`    | String           | Plain text of `content`, or a checklist's items one per line; for search, previews and export                         |
| `type`           | String           | `text` \| `checklist`, default `text`. A checklist keeps `content` empty; a text note keeps `checklist` empty         |
| `checklist`      | Embedded array   | `{ _id, text (≤ 500), isChecked, position }`, at most 200 items, positions numbered 0, 1, 2… in order                 |
| `color`          | String           | `default`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `brown` or `gray`; default `default` |
| `labels`         | ObjectId[]       | References the user's `labels`, default `[]`; API responses fill in `{ id, name }`                                    |
| `isPinned`       | Boolean          | Default `false` (step 15)                                                                                             |
| `isArchived`     | Boolean          | Default `false` (step 15)                                                                                             |
| `trashedAt`      | Date \| null     | Default `null`; set when moved to the trash (step 15)                                                                 |
| `position`       | Number           | Manual order, lowest first; a new note or copy gets the user's lowest − 1                                             |
| `reminderAt`     | Date \| null     | When to remind the user (UTC), default `null`                                                                         |
| `reminderSentAt` | Date \| null     | When the reminders job sent it; `null` again when the reminder changes                                                |
| `attachments`    | Embedded array   | `{ _id, url, publicId, kind, originalName, mimeType, sizeBytes }` (step 26)                                           |

Indexes:

- `{ user: 1, isArchived: 1, trashedAt: 1, isPinned: -1, position: 1 }`: the dashboard,
  archive and trash lists.
- `{ trashedAt: 1 }`: the nightly purge of notes trashed more than `TRASH_RETENTION_DAYS`
  (30) days ago.
- `{ user: 1, reminderAt: 1 }`: the Reminders page and a user's due reminders.
- `{ reminderSentAt: 1, reminderAt: 1 }`: the every-minute job, which looks for due reminders not
  sent yet across all users.
- `{ user: 1, labels: 1 }`: notes with a label.
- Text index on `title` and `contentText` (title weighted 5×) for search (step 14).

### Design notes

- **Ownership is enforced in one place.** The note repository is the only code that queries
  notes, and every query includes `{ user: <logged-in user id> }`. A note that belongs to someone
  else is treated exactly like a note that doesn't exist (404 `NOTE_NOT_FOUND`), so ids can't be
  probed.
- **HTML is cleaned before it is stored.** The server keeps only the tags the editor produces
  and only `http`, `https` and `mailto` links, and it adds `rel="noopener noreferrer"` to every
  link. Scripts, event handlers such as `onerror`, and styles are removed even if a client skips
  the editor. The frontend sanitizes again before rendering.
- **`contentText` is derived, never sent by clients.** The server computes it from the cleaned
  HTML on every save, so search and previews never see markup.
- **The trash is a date, not a separate collection.** Moving a note to the trash sets
  `trashedAt` and unpins it; restoring clears it. `isArchived` is kept, so a restored note goes
  back to the archive if it came from there. Pinning, archiving and trashing don't change
  `updatedAt`, which stays the time of the last real edit.
- **The storage `publicId` of an attachment is not returned** by the API. The server only needs
  it to delete the file.

## labels

Created in step 18 (`backend/src/models/label.model.ts`).

| Field       | Type             | Rules                                          |
| ----------- | ---------------- | ---------------------------------------------- |
| `user`      | ObjectId → users | Required. The owner; every query filters on it |
| `name`      | String           | Required, trimmed, 1 to 50 characters          |
| `createdAt` | Date             | Set by Mongoose                                |
| `updatedAt` | Date             | Set by Mongoose                                |

Indexes:

- `{ user: 1, name: 1 }`, **unique**, with collation `{ locale: 'en', strength: 2 }`: one label
  of each name per user, whatever the case ("Work" and "work" are the same name). It also serves
  "the user's labels, by name". Two users can both have a "Work" label.

### Design notes

- **Notes reference labels by id** (see below), so renaming a label changes one document. Note
  queries `populate` the names.
- **Deleting a label** deletes the label document, then `$pull`s its id from that user's notes
  with one `updateMany` (both filtered by the user). The notes themselves stay. If the second
  step failed, notes would keep an id that no longer matches a label; `populate` leaves it out.
- **Labels are checked on the server.** Creating a note with `labelIds` or `PUT
/api/notes/:id/labels` first counts how many of the ids are the user's labels; if any is
  missing, nothing changes (404 `LABEL_NOT_FOUND`).
- **A user can have at most 100 labels** (409 `LABEL_LIMIT_REACHED`). Deleting an account
  deletes its labels with its notes.

## Collections still to come

These arrive with their features; the full plan is in [ROADMAP.md](ROADMAP.md#6-mongodb-data-model).

| Collection   | Step | Purpose                                              |
| ------------ | ---- | ---------------------------------------------------- |
| `authtokens` | 24   | Hashed, expiring email-verification and reset tokens |

### Why embed some data and reference other data

Checklist items and attachments are always read together with their note and never shared
between notes, so they are **embedded** in the note document: one read loads everything.
Labels are shared by many notes and can be renamed, so notes **reference** them by id. Renaming
a label then changes one document instead of every note that uses it.
