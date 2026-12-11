import type { RecordRow } from './db';
import { SITE_URL } from './labels';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const AUTHORED = new Set(['newspaper_article','newspaper_column','editorial','book','book_chapter','social_media_post']);

function parts(d: Date | null, precision: string) {
  if (!d || precision === 'unknown') return null;
  const x = new Date(d);
  return { y: x.getUTCFullYear(), m: precision === 'year' ? null : MONTHS[x.getUTCMonth()], d: precision === 'day' ? x.getUTCDate() : null };
}

// APA 7 and Chicago (notes-bibliography) strings. Only fields stored on the record are used; nothing is guessed.
export function citations(r: RecordRow) {
  const p = parts(r.published_date, r.date_precision);
  const url = r.url_original ?? `${SITE_URL}/record/${r.id}`;
  const isBook = r.record_type === 'book';
  const authored = AUTHORED.has(r.record_type);
  const apaDate = p ? [p.y, p.m && (p.d ? `${p.m} ${p.d}` : p.m)].filter(Boolean).join(', ') : 'n.d.';
  const chiDate = p ? [p.m, p.d && `${p.d},`, p.y].filter(Boolean).join(' ').replace(' ,', ',') : 'n.d.';
  const where = isBook ? r.publisher : r.outlet;
  const apaAuthor = authored ? 'Rahman, M.' : (r.outlet ?? 'Rahman, M.');
  const chiAuthor = authored ? 'Rahman, Mahmudur.' : `${r.outlet ?? 'Rahman, Mahmudur'}.`;
  const apa = isBook
    ? `${apaAuthor} (${p?.y ?? 'n.d.'}). ${r.title_original}.${where ? ` ${where}.` : ''}`
    : `${apaAuthor} (${apaDate}). ${r.title_original}${authored ? '' : ' [Video]'}.${where && authored ? ` ${where}.` : ''} ${url}`;
  const chicago = isBook
    ? `${chiAuthor} ${r.title_original}.${where ? ` ${where},` : ''} ${p?.y ?? 'n.d.'}.`
    : `${chiAuthor} “${r.title_original}.”${where && authored ? ` ${where},` : ''} ${chiDate}. ${url}.`;
  return { apa, chicago, permalink: `${SITE_URL}/record/${r.id}` };
}
