# Inkwell

Inkwell is a full-stack notes app built for the 10Pearls Shine internship (Cohort 10, MERN).
Users sign up, log in and keep their own rich-text notes, with search, labels, reminders and
real-time sync planned. The backend is a layered Express + Mongoose REST API with Pino
logging, global error handling and Mocha/Chai tests; the frontend is a React + Vite app tested
with Jest. Both are written in TypeScript.

**Database:** MongoDB (the project overview allows SQL or MongoDB).

> This README is a stub. Setup and run instructions arrive with the demo-ready step.
> The full build plan is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Repository layout

```text
backend/    Express + Mongoose API (TypeScript)
frontend/   React + Vite client (TypeScript)
docs/       Roadmap, database schema, architecture notes, screenshots
scripts/    Helper scripts (SonarQube scan)
```

## Scripts (from the repo root)

| Command             | What it does                       |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Runs backend and frontend together |
| `npm run typecheck` | Type-checks both workspaces        |
| `npm run lint`      | Lints both workspaces              |
| `npm run format`    | Formats the repo with Prettier     |
| `npm test`          | Runs backend then frontend tests   |
