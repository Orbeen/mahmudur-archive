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
      const { rows: tr } = await db.query(
        'INSERT INTO topics (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id', [t]);
      await db.query('INSERT INTO record_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, tr[0].id]);
    }
    if (r.note) await db.query('INSERT INTO research_notes (record_id, note) VALUES ($1,$2)', [id, r.note]);
    await db.query(
      'INSERT INTO verification_records (record_id, status, note, checked_by) VALUES ($1,$2,$3,$4)',
      [id, r.verification_status ?? 'unverified', 'Imported from research', 'claude']);
    await db.query('COMMIT');
    added++;
  }
}
await db.end();
console.log(`Imported ${added}, skipped ${skipped} existing.`);
