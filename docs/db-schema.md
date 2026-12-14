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
  incrementing it (for example after a password change) logs the user out on every device
  without keeping a list of active sessions.
- **Preferences are embedded.** They are a few small fields that are always read with the user.

## Collections still to come

These arrive with their features; the full plan is in [ROADMAP.md](ROADMAP.md#6-mongodb-data-model).

| Collection   | Step | Purpose                                              |
| ------------ | ---- | ---------------------------------------------------- |
| `notes`      | 8    | Notes, with embedded checklist items and attachments |
| `labels`     | 18   | Per-user labels, referenced from notes               |
| `authtokens` | 24   | Hashed, expiring email-verification and reset tokens |

### Why embed some data and reference other data

Checklist items and attachments are always read together with their note and never shared
between notes, so they are **embedded** in the note document: one read loads everything.
Labels are shared by many notes and can be renamed, so notes **reference** them by id. Renaming
a label then changes one document instead of every note that uses it.
