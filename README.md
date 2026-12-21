# Project Deadline Tracker

A minimal full-stack app for tracking client projects, deadlines, budgets and statuses.

## 1. How to Run Locally

Requirements: Node.js 22+ and npm.

```bash
cd backend
npm install
npm start
```

Then open **http://localhost:5000/projects**.

## 1.1 Deploy the Frontend on Vercel

The repository includes a `vercel.json` configured to deploy the files in `frontend/` as a static Vercel project. API requests are proxied to the Render backend at `https://project-deadline-tracker-pri7.onrender.com`:

```bash
npx vercel
```

For the production deployment, choose the repository root as the Vercel project root and use the default settings. Vercel will use `frontend/` as the output directory.

Render is configured as an API-only service (`SERVE_FRONTEND=false`), while local development continues to serve the frontend from Express. Visit `/api/projects` on Render for the API; open the Vercel URL for the frontend.

- Locally, the Express server serves both the API (`/api/projects`) and the frontend (`/projects`), so there is a single command and no CORS setup.
- The SQLite database file is created automatically at `backend/data/projects.db` and seeded with the five supplied projects on first launch. Delete that file to reset the data.
- Environment variables (all optional, see `backend/.env.example`): `PORT` (default `5000`), `DB_PATH` (default `backend/data/projects.db`).

API summary:

| Method | Endpoint | Notes |
| ------ | -------- | ----- |
| GET | `/api/projects` | Optional `?status=active`. Invalid status returns 400. |
| POST | `/api/projects` | Validates all fields, returns 201 or 400 with `{ error, errors[] }`. |
| PATCH | `/api/projects/:id/status` | Body `{ "status": "completed" }`. 400 for invalid status, 404 if not found. |
| DELETE | `/api/projects/:id` | Deletes a project, returns 204 or 404 if not found. |

Edge-case decisions:

- **No deadline (`null`)**: shown as "No deadline" and never treated as overdue.
- **`spentAmount === budget`**: treated as **within budget** (not over-budget) because nothing has exceeded the allocation; it gets a neutral "At limit" badge. Over-budget means `spentAmount > budget` only.
- **Overdue**: a non-completed project whose deadline date is before today's local date (date-only comparison, so a project due today is not overdue). Completed projects are never flagged.
- **Empty filter results**: a dedicated empty message ("No on hold projects found.").
- **Server validation errors**: the server's messages are shown in a red alert above the form.

## 2. Stack Choice

Node.js + Express, SQLite (`better-sqlite3`) and a dependency-free HTML/CSS/vanilla-JS frontend: it needs only `npm install` and one command to run, SQLite gives real persistence and `CHECK` constraints without a separate database server, and a no-build frontend keeps the code easy to read and explain.

## 3. Decision 1 — Tasks Model

Option B (a separate Task collection with a `projectId` reference), because tasks can grow without bound and need to be queried, updated and paginated independently without rewriting the whole project record.

## 4. Decision 2 — Sort Order

Sort by deadline with the nearest first (projects without a deadline last), because the purpose of a deadline tracker is to surface what needs attention soonest.

## 5. Bug Hunt

```js
function isOverdue(project) {
  return new Date(project.deadline) < new Date();
}
```

**Bug 1 — Timezone handling:** `new Date("2026-12-15")` parses a date-only string as midnight **UTC**, but `new Date()` is the current instant, so the comparison mixes UTC and local time. A project due *today* is marked overdue as soon as the UTC day starts (and the result can shift by a day depending on the user's timezone) instead of after the deadline day has ended; comparing plain `YYYY-MM-DD` dates in one timezone avoids this.

**Bug 2 — Missing data handling:** if `deadline` is `null`, `new Date(null)` becomes 1 January 1970, so a project with no deadline is always reported as overdue. If it is `undefined` or an invalid string, `new Date(...)` is `Invalid Date`, every comparison with it is `false`, and the project is silently reported as not overdue with no error; the function should explicitly check for a missing or invalid date first.

## 6. AI Usage

- **Tool used:** Claude (Anthropic).
- **What I asked it to generate:** the initial project scaffold: the Express routes, SQLite schema and repository, validation module, the frontend page (list, filter, form, loading/error/empty states), and the first draft of this README.
- **What I reviewed and verified manually:** _(edit this to match what you actually did)_ I read through every file, ran the app locally, and tested the endpoints with invalid input (bad status, negative amounts, impossible dates, malformed JSON). I checked the edge cases (null deadline, spent equal to budget, empty filter, server error shown in the form), and the two bug explanations and both decisions are ones I understand and can explain.
