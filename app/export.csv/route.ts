import { q } from '@/lib/db';
import { buildWhere } from '@/lib/search';

export const dynamic = 'force-dynamic';

const COLS = ['id','record_type','title_original','title_en','language','published_date','date_precision','role',
  'outlet','programme','publisher','isbn','url_original','url_archive','verification_status'];

const esc = (v: unknown) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { sql, params } = buildWhere(sp);
  const rows = await q(`SELECT ${COLS.join(',')} FROM records WHERE ${sql} ORDER BY published_date DESC NULLS LAST, id`, params);
  const body = '﻿' + [COLS.join(','), ...rows.map((r) => COLS.map((c) => esc(r[c])).join(','))].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="mahmudur-rahman-archive.csv"' },
  });
}
