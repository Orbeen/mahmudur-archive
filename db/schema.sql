-- Mahmudur Rahman Digital Archive schema.
-- One main `records` table holds every item type; supporting tables hold
-- sources, verification history, topics, transcripts, duplicates and notes.

CREATE TABLE IF NOT EXISTS person_profile (
  id            SERIAL PRIMARY KEY,
  name_en       TEXT NOT NULL,
  name_bn       TEXT,
  name_variants TEXT[] NOT NULL DEFAULT '{}',
  bio           TEXT,
  bio_source_url TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS records (
  id                  SERIAL PRIMARY KEY,
  record_type         TEXT NOT NULL CHECK (record_type IN (
    'newspaper_article','newspaper_column','editorial','book','book_chapter',
    'youtube_video','tv_appearance','radio_appearance','talk_show',
    'public_speech','lecture','interview','social_media_post','event',
    'newspaper_archive','reference')),
  -- Title exactly as published. Never rewritten.
  title_original      TEXT NOT NULL,
  title_en            TEXT,                 -- optional English rendering, marked as translation
  language            TEXT,                 -- 'bn', 'en', ...
  published_date      DATE,                 -- only if shown on the source
  date_precision      TEXT NOT NULL DEFAULT 'unknown'
                      CHECK (date_precision IN ('day','month','year','unknown')),
  role                TEXT,                 -- author, speaker, interviewee, guest, featured
  outlet              TEXT,                 -- newspaper, channel, publisher, platform
  programme           TEXT,                 -- TV/radio programme or column series name
  account_type        TEXT CHECK (account_type IN ('personal','official_org','third_party')),
  url_original        TEXT,
  url_archive         TEXT,                 -- e.g. web.archive.org snapshot
  publisher           TEXT,
  isbn                TEXT,
  edition             TEXT,
  page_count          INT,
  duration            TEXT,
  parent_id           INT REFERENCES records(id) ON DELETE SET NULL,  -- chapter -> book
  summary             TEXT,                 -- only facts stated on the source
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN (
    'verified','partially_verified','unverified','source_unavailable','duplicate')),
  review_status       TEXT NOT NULL DEFAULT 'pending'
                      CHECK (review_status IN ('pending','approved','rejected')),
  added_by            TEXT NOT NULL DEFAULT 'claude',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS records_url_original_uq ON records (url_original) WHERE url_original IS NOT NULL;
CREATE INDEX IF NOT EXISTS records_public_idx ON records (review_status, verification_status, record_type);
CREATE INDEX IF NOT EXISTS records_date_idx ON records (published_date);

-- Every record needs at least one traceable source.
CREATE TABLE IF NOT EXISTS sources (
  id            SERIAL PRIMARY KEY,
  record_id     INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  url           TEXT NOT NULL,
  source_kind   TEXT NOT NULL DEFAULT 'original'
                CHECK (source_kind IN ('original','archive','catalog','secondary')),
  evidence      TEXT,          -- what on the page confirms the details (byline, uploader, etc.)
  accessed_at   DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX IF NOT EXISTS sources_record_idx ON sources (record_id);

CREATE TABLE IF NOT EXISTS verification_records (
  id          SERIAL PRIMARY KEY,
  record_id   INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  note        TEXT,
  checked_by  TEXT NOT NULL,
  checked_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS topics (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS record_topics (
  record_id INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  topic_id  INT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  PRIMARY KEY (record_id, topic_id)
);

-- Transcripts only from an original source (official captions, published text). Never generated.
CREATE TABLE IF NOT EXISTS transcripts (
  id          SERIAL PRIMARY KEY,
  record_id   INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  language    TEXT,
  text        TEXT NOT NULL,
  source_url  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS duplicate_records (
  id            SERIAL PRIMARY KEY,
  record_id     INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  duplicate_of  INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  note          TEXT
);

CREATE TABLE IF NOT EXISTS research_notes (
  id          SERIAL PRIMARY KEY,
  record_id   INT REFERENCES records(id) ON DELETE CASCADE,
  note        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Team members who sign in with Google. The owner (OWNER_EMAIL) approves them.
CREATE TABLE IF NOT EXISTS team_members (
  id           SERIAL PRIMARY KEY,
  email        TEXT NOT NULL UNIQUE,
  name         TEXT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','removed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at   TIMESTAMPTZ
);

-- Roles: admin (manage team + everything), editor (approve records), member (add/suggest; all pending).
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';
DO $$ BEGIN
  ALTER TABLE team_members ADD CONSTRAINT team_members_role_chk CHECK (role IN ('admin','editor','member'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Files (PDF, scans, docs) uploaded to the private Vercel Blob store. Never shown publicly.
CREATE TABLE IF NOT EXISTS attachments (
  id           SERIAL PRIMARY KEY,
  record_id    INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  blob_url     TEXT NOT NULL,
  filename     TEXT NOT NULL,
  size_bytes   BIGINT,
  uploaded_by  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attachments_record_idx ON attachments (record_id);

-- Quick tips from team: a link and/or a note for editors to turn into records.
CREATE TABLE IF NOT EXISTS tips (
  id            SERIAL PRIMARY KEY,
  url           TEXT,
  note          TEXT NOT NULL,
  submitted_by  TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed')),
  decided_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Suggested corrections to an existing record.
CREATE TABLE IF NOT EXISTS corrections (
  id            SERIAL PRIMARY KEY,
  record_id     INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  suggestion    TEXT NOT NULL,
  evidence_url  TEXT,
  submitted_by  TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected')),
  decided_by    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Duplicate checks ----------
-- Same link written differently (http/https, www, m., trailing /, utm/fbclid, #fragment, youtu.be) compares equal.
CREATE OR REPLACE FUNCTION norm_url(u TEXT) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE x TEXT; host TEXT;
BEGIN
  IF u IS NULL OR btrim(u) = '' THEN RETURN NULL; END IF;
  x := split_part(btrim(u), '#', 1);
  x := regexp_replace(x, '^[a-zA-Z]+://', '');
  host := lower(split_part(x, '/', 1));
  host := regexp_replace(host, '^(www|m|mobile)\.', '');
  x := host || substr(x, length(split_part(x, '/', 1)) + 1);
  x := regexp_replace(x, '^youtu\.be/([A-Za-z0-9_-]+)\??', 'youtube.com/watch?v=\1&');
  x := regexp_replace(x, '([?&])(utm_[^&]*|fbclid=[^&]*|si=[^&]*|feature=[^&]*)', '\1', 'g');
  x := regexp_replace(x, '[?&]+$', '');
  x := regexp_replace(x, '&&+', '&', 'g');
  x := regexp_replace(x, '\?&', '?');
  RETURN rtrim(x, '/');
END $$;
CREATE INDEX IF NOT EXISTS records_url_norm_idx ON records (norm_url(url_original));
CREATE INDEX IF NOT EXISTS sources_url_norm_idx ON sources (norm_url(url));
ALTER TABLE attachments ADD COLUMN IF NOT EXISTS sha256 TEXT;
CREATE INDEX IF NOT EXISTS attachments_sha_idx ON attachments (sha256);

-- ---------- Phase 1: taxonomy, statements, timeline ----------
-- Topics are a controlled vocabulary on three axes: topic, person, org.
-- `name` stays the Bangla name (unique key used by imports and the record form).
ALTER TABLE topics ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'topic';
ALTER TABLE topics ADD COLUMN IF NOT EXISTS name_en TEXT;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS sort INT NOT NULL DEFAULT 100;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS description TEXT;
DO $$ BEGIN
  ALTER TABLE topics ADD CONSTRAINT topics_kind_chk CHECK (kind IN ('topic','person','org'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS topics_slug_uq ON topics (slug) WHERE slug IS NOT NULL;
UPDATE topics SET slug = 't' || id WHERE slug IS NULL;

-- Exact quotations from a record. Never paraphrased. Shown publicly only when the
-- statement is approved and verified/partially verified AND its record is public.
CREATE TABLE IF NOT EXISTS statements (
  id                  SERIAL PRIMARY KEY,
  record_id           INT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
  quote               TEXT NOT NULL,             -- exact words, original language
  locator             TEXT,                      -- paragraph no., page, or video timestamp
  context             TEXT,                      -- neutral note on what the passage is responding to
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN (
    'verified','partially_verified','unverified','source_unavailable','duplicate')),
  review_status       TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  added_by            TEXT NOT NULL DEFAULT 'claude',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS statements_record_idx ON statements (record_id);
CREATE UNIQUE INDEX IF NOT EXISTS statements_uq ON statements (record_id, md5(quote));
CREATE TABLE IF NOT EXISTS statement_topics (
  statement_id INT NOT NULL REFERENCES statements(id) ON DELETE CASCADE,
  topic_id     INT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  PRIMARY KEY (statement_id, topic_id)
);

-- Life timeline. Every event needs at least one source; public only when approved
-- and verified/partially verified.
CREATE TABLE IF NOT EXISTS timeline_events (
  id                  SERIAL PRIMARY KEY,
  event_date          DATE NOT NULL,
  date_precision      TEXT NOT NULL DEFAULT 'day' CHECK (date_precision IN ('day','month','year')),
  title               TEXT NOT NULL,
  description         TEXT,
  category            TEXT NOT NULL DEFAULT 'career' CHECK (category IN (
    'personal','education','career','journalism','legal','political','publication','other')),
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN (
    'verified','partially_verified','unverified','source_unavailable','duplicate')),
  review_status       TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  added_by            TEXT NOT NULL DEFAULT 'claude',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS timeline_events_uq ON timeline_events (event_date, md5(title));
CREATE TABLE IF NOT EXISTS timeline_sources (
  id          SERIAL PRIMARY KEY,
  event_id    INT NOT NULL REFERENCES timeline_events(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  evidence    TEXT,
  accessed_at DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX IF NOT EXISTS timeline_sources_event_idx ON timeline_sources (event_id);
