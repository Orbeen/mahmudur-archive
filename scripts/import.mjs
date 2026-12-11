// Imports researched records from data/research/*.json.
// Every record is inserted as review_status = 'pending'. Records without a
// source URL are rejected. Records whose url_original already exists are skipped.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const dir = new URL('../data/research/', import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const cols = ['record_type','title_original','title_en','language','published_date','date_precision',
  'role','outlet','programme','account_type','url_original','url_archive','publisher','isbn',
  'edition','page_count','duration','summary','verification_status'];

// ---------- Phase 1 data: topics, record tags, statements, timeline ----------
const nfc = (x) => (x == null ? x : String(x).normalize('NFC'));
const readDir = (sub) => {
  const d = new URL(`../data/${sub}/`, import.meta.url);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => JSON.parse(fs.readFileSync(path.join(d.pathname, f), 'utf8')).map((x) => ({ ...x, _file: f })));
};
async function topicId(name) {
  const { rows } = await db.query('SELECT id FROM topics WHERE name = $1', [nfc(name)]);
  if (!rows[0]) throw new Error(`Unknown topic "${name}". Add it to data/topics.json first.`);
  return rows[0].id;
}
async function recordId(url) {
  const { rows } = await db.query('SELECT id FROM records WHERE norm_url(url_original) = norm_url($1)', [url]);
  return rows[0]?.id ?? null;
}

// Topic list (controlled vocabulary). Upsert by Bangla name.
const topicsFile = new URL('../data/topics.json', import.meta.url);
if (fs.existsSync(topicsFile)) {
  for (const t of JSON.parse(fs.readFileSync(topicsFile, 'utf8'))) {
    await db.query(`INSERT INTO topics (name, name_en, slug, kind, sort) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (name) DO UPDATE SET name_en = EXCLUDED.name_en, slug = EXCLUDED.slug, kind = EXCLUDED.kind, sort = EXCLUDED.sort`,
      [nfc(t.name), t.name_en, t.slug, t.kind, t.sort ?? 100]);
  }
}

let added = 0, skipped = 0;
for (const file of files) {
  const items = JSON.parse(fs.readFileSync(path.join(dir.pathname, file), 'utf8'));
  for (const r of items) {
    if (!r.title_original || !r.record_type || !r.sources?.length || r.sources.some((s) => !s.url)) {
      throw new Error(`${file}: record missing title/type/sources: ${JSON.stringify(r).slice(0, 200)}`);
    }
    if (r.url_original) {
      const { rowCount } = await db.query('SELECT 1 FROM records WHERE url_original = $1', [r.url_original]);
      if (rowCount) { skipped++; continue; }
    }
    await db.query('BEGIN');
    const vals = cols.map((c) => r[c] ?? null);
    const { rows } = await db.query(
      `INSERT INTO records (${cols.join(',')}, review_status)
       VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}, 'pending') RETURNING id`, vals);
    const id = rows[0].id;
    for (const s of r.sources) {
      await db.query(
        'INSERT INTO sources (record_id, url, source_kind, evidence, accessed_at) VALUES ($1,$2,$3,$4,$5)',
        [id, s.url, s.kind ?? 'original', s.evidence ?? null, s.accessed_at ?? new Date().toISOString().slice(0, 10)]);
    }
    for (const t of r.topics ?? []) {
      await db.query('INSERT INTO record_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, await topicId(t)]);
    }
    if (r.note) await db.query('INSERT INTO research_notes (record_id, note) VALUES ($1,$2)', [id, r.note]);
    await db.query(
      'INSERT INTO verification_records (record_id, status, note, checked_by) VALUES ($1,$2,$3,$4)',
      [id, r.verification_status ?? 'unverified', 'Imported from research', 'claude']);
    await db.query('COMMIT');
    added++;
  }
}
console.log(`Imported ${added}, skipped ${skipped} existing.`);

// Record tags: [{ url_original, topics: [...] }]. Additive only, never removes a tag.
let tagged = 0;
for (const t of readDir('tags')) {
  const id = await recordId(t.url_original);
  if (!id) { console.warn(`${t._file}: no record for ${t.url_original}`); continue; }
  for (const name of t.topics) {
    const { rowCount } = await db.query('INSERT INTO record_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, await topicId(name)]);
    tagged += rowCount;
  }
}

// Statements: [{ url_original, quote, locator, context, topics, verification_status }]. Always pending.
let stAdded = 0;
for (const s of readDir('statements')) {
  if (!s.quote?.trim() || !s.url_original) throw new Error(`${s._file}: statement needs quote and url_original`);
  const id = await recordId(s.url_original);
  if (!id) { console.warn(`${s._file}: no record for ${s.url_original}`); continue; }
  const { rows } = await db.query(`INSERT INTO statements (record_id, quote, locator, context, verification_status)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT (record_id, md5(quote)) DO NOTHING RETURNING id`,
    [id, nfc(s.quote), s.locator ?? null, nfc(s.context) ?? null, s.verification_status ?? 'unverified']);
  if (!rows[0]) continue;
  for (const name of s.topics ?? []) await db.query('INSERT INTO statement_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, await topicId(name)]);
  stAdded++;
}

// Timeline: [{ date, precision, title, description, category, sources: [{url, evidence}], verification_status }]. Always pending.
let evAdded = 0;
for (const e of readDir('timeline')) {
  if (!e.date || !e.title || !e.sources?.length || e.sources.some((x) => !/^https?:\/\//.test(x.url ?? ''))) {
    throw new Error(`${e._file}: timeline event needs date, title and source URLs: ${e.title}`);
  }
  const { rows } = await db.query(`INSERT INTO timeline_events (event_date, date_precision, title, description, category, verification_status)
    VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (event_date, md5(title)) DO NOTHING RETURNING id`,
    [e.date, e.precision ?? 'day', nfc(e.title), nfc(e.description) ?? null, e.category ?? 'career', e.verification_status ?? 'unverified']);
  if (!rows[0]) continue;
  for (const x of e.sources) await db.query('INSERT INTO timeline_sources (event_id, url, evidence, accessed_at) VALUES ($1,$2,$3,$4)',
    [rows[0].id, x.url, x.evidence ?? null, x.accessed_at ?? new Date().toISOString().slice(0, 10)]);
  evAdded++;
}
await db.end();
console.log(`Tags added ${tagged}, statements added ${stAdded}, timeline events added ${evAdded}.`);
