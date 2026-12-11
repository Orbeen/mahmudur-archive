# Mahmudur Rahman Digital Archive

Searchable, source-verified archive of writings, books, speeches, interviews and media appearances of Dr. Mahmudur Rahman (2007–present).

Stack: Next.js + PostgreSQL (plain `pg`, no ORM).

## Run locally

```bash
cp .env.example .env.local      # set DATABASE_URL, ADMIN_PASSWORD, SESSION_SECRET
npm install
set -a; . ./.env.local; set +a
npm run db:setup                # create tables
npm run db:import               # load data/research/*.json as Pending
npm run dev                     # http://localhost:3000, admin at /admin
```

## How records flow

1. Research files live in `data/research/*.json`. Every record has at least one source URL that was opened, plus a note on what was checked.
2. `npm run db:import` inserts them with `review_status = pending`. Existing `url_original` values are skipped, so it is safe to re-run.
3. The editor reviews each record in `/admin` (open the source, then Approve / Reject / Edit).
4. The public site shows only records that are **approved** AND marked **Verified** or **Partially Verified**. Unverified, Source Unavailable and Duplicate records never appear publicly.

## Topics, statements, timeline

- `data/topics.json`: the controlled topic list (topic / person / org). Admins add more at `/admin/topics`.
- `data/tags/*.json`: `{ url_original, topics }` tags added to existing records (additive).
- `data/statements/*.json`: exact quotes `{ url_original, quote, locator, context, topics }`, imported as pending.
- `data/timeline/*.json`: life events `{ date, precision, title, description, category, sources: [{url, evidence}] }`, imported as pending.

Public pages: `/topics`, `/topic/<slug>` (what he said, by date), `/timeline`, `/stats`, `/method`. A statement or event is public only when an editor approves it as Verified or Partially Verified (and, for a statement, its record is public too). Optional env: `CONTACT_EMAIL` (shown on `/method`), `SITE_URL`.

## Database

`db/schema.sql`: `records` (all item types), `sources`, `verification_records`, `topics`, `record_topics`, `transcripts`, `duplicate_records`, `research_notes`, `person_profile`.

## Deploy

Any Node host + PostgreSQL works (for example Vercel + Neon). Set the env vars (DATABASE_URL, ADMIN_PASSWORD, SESSION_SECRET, OWNER_EMAIL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET), run `npm run db:setup` and `npm run db:import` once against the production database.

## Team access

Team members sign up at `/admin/login` with Google. New accounts are **pending** until the owner (`OWNER_EMAIL`) approves them at `/admin/team`. Every change is logged with the person's email. Roles (set by admins at `/admin/team`):

- **Member**: search all records (including pending), add records, upload documents (PDF, scans, books), send tips and correction suggestions. Their records stay Pending and they can edit them only while pending.
- **Editor**: everything a member can do, plus approve/reject any record (including their own), handle tips and corrections, delete records.
- **Admin**: everything an editor can do, plus manage the team. The owner is always admin.

Uploads go to a private Vercel Blob store (`BLOB_READ_WRITE_TOKEN`) and are only viewable by logged-in team members, never on the public site. The owner can also log in with `ADMIN_PASSWORD` as a backup.

Google OAuth client: type "Web application", authorized redirect URI `https://<your-domain>/auth/google/callback`.
