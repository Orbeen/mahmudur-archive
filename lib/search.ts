import { PUBLIC_WHERE } from './db';

export type Filters = { q?: string; type?: string; lang?: string; year?: string; outlet?: string; topic?: string };

// Bangla text can store য়/ড়/ঢ় as one code point or as two; NFC on both sides makes them match.
const N = (col: string) => `normalize(coalesce(${col}, ''), NFC)`;

// Builds a parameterised WHERE clause for the public archive.
export function buildWhere(f: Filters) {
  const where = [PUBLIC_WHERE];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  // Every word must match somewhere (any order); records with more words in the title rank first.
  const words = (f.q ?? '').normalize('NFC').split(/\s+/).filter(Boolean).slice(0, 6);
  let rank = ''; // empty when there are no words: a bare 0 in ORDER BY is a column position and makes Postgres fail
  for (const w of words) {
    params.push(`%${w}%`);
    const p = '$' + params.length;
    where.push(`(${['title_original', 'title_en', 'outlet', 'programme', 'summary', 'publisher'].map((c) => `${N(c)} ILIKE ${p}`).join(' OR ')}
      OR EXISTS (SELECT 1 FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = records.id AND (${N('t.name')} ILIKE ${p} OR t.name_en ILIKE ${p}))
      OR EXISTS (SELECT 1 FROM statements s WHERE s.record_id = records.id AND s.review_status = 'approved' AND ${N('s.quote')} ILIKE ${p})
      OR EXISTS (SELECT 1 FROM transcripts tr WHERE tr.record_id = records.id AND ${N('tr.text')} ILIKE ${p}))`);
  }
  // Rank: how many of the words appear in the title (no extra params, so count/export queries stay valid).
  if (words.length) rank = words.map((_, i) => `(${N('title_original')} ILIKE $${i + 1})::int`).join(' + ');
  if (f.type) add('record_type = ANY(?)', f.type.split(','));
  if (f.lang) add('language = ?', f.lang);
  if (f.year && /^\d{4}$/.test(f.year)) add("EXTRACT(YEAR FROM published_date) = ?", Number(f.year));
  if (f.outlet) add('outlet = ?', f.outlet);
  if (f.topic) add('EXISTS (SELECT 1 FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = records.id AND t.slug = ?)', f.topic);
  return { sql: where.join(' AND '), params, rank };
}
