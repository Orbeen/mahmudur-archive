import { Pool } from 'pg';

const g = globalThis as unknown as { pool?: Pool };
export const pool = g.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== 'production') g.pool = pool;

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const { rows } = await pool.query(sql, params);
  return rows as T[];
}

export type RecordRow = {
  id: number;
  record_type: string;
  title_original: string;
  title_en: string | null;
  language: string | null;
  published_date: Date | null;
  date_precision: string;
  role: string | null;
  outlet: string | null;
  programme: string | null;
  account_type: string | null;
  url_original: string | null;
  url_archive: string | null;
  publisher: string | null;
  isbn: string | null;
  edition: string | null;
  page_count: number | null;
  duration: string | null;
  parent_id: number | null;
  summary: string | null;
  verification_status: string;
  review_status: string;
  added_by: string;
  created_at: Date;
};

// Public archive shows only records Harun approved AND that are verified or partially verified.
export const PUBLIC_WHERE =
  "review_status = 'approved' AND verification_status IN ('verified','partially_verified')";

export const PUBLIC_STATUSES = "('verified','partially_verified')";
// A statement is public only if it and its record are both approved and verified/partially verified.
export const STATEMENT_PUBLIC = `s.review_status = 'approved' AND s.verification_status IN ${PUBLIC_STATUSES}
  AND r.review_status = 'approved' AND r.verification_status IN ${PUBLIC_STATUSES}`;
export const TIMELINE_PUBLIC = `review_status = 'approved' AND verification_status IN ${PUBLIC_STATUSES}`;

export type Topic = { id: number; name: string; name_en: string | null; slug: string; kind: string; sort: number };
export type StatementRow = {
  id: number; record_id: number; quote: string; locator: string | null; context: string | null;
  verification_status: string; review_status: string; added_by: string;
  title_original: string; published_date: Date | null; date_precision: string; outlet: string | null; url_original: string | null;
};
export type TimelineEvent = {
  id: number; event_date: Date; date_precision: string; title: string; description: string | null; category: string;
  verification_status: string; review_status: string; added_by: string;
};
