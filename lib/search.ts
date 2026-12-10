import { PUBLIC_WHERE } from './db';

export type Filters = { q?: string; type?: string; lang?: string; year?: string; outlet?: string };

// Builds a parameterised WHERE clause for the public archive.
export function buildWhere(f: Filters) {
  const where = [PUBLIC_WHERE];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (f.q?.trim()) {
    const like = `%${f.q.trim()}%`;
    params.push(like);
    const p = '$' + params.length;
    where.push(`(title_original ILIKE ${p} OR title_en ILIKE ${p} OR outlet ILIKE ${p} OR programme ILIKE ${p} OR summary ILIKE ${p} OR publisher ILIKE ${p}
      OR EXISTS (SELECT 1 FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = records.id AND t.name ILIKE ${p}))`);
  }
  if (f.type) add('record_type = ?', f.type);
  if (f.lang) add('language = ?', f.lang);
  if (f.year && /^\d{4}$/.test(f.year)) add("EXTRACT(YEAR FROM published_date) = ?", Number(f.year));
  if (f.outlet) add('outlet = ?', f.outlet);
  return { sql: where.join(' AND '), params };
}
