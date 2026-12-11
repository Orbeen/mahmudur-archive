import { q } from './db';

export type Similar = { id: number; title_original: string; url_original: string | null; published_date: Date | null; review_status: string; same_link: boolean };

// Only original links count (catalog/listing pages are shared by many records).
// Records with the same link (any spelling) or whose title/topics contain every word typed.
export async function findSimilar(text: string, urls: string[], excludeId = 0): Promise<Similar[]> {
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length >= 2).slice(0, 8);
  const links = urls.map((u) => u.trim()).filter(Boolean).slice(0, 20);
  if (!words.length && !links.length) return [];
  const params: unknown[] = [links, excludeId];
  const wordConds = words.map((w) => { params.push(`%${w}%`); return `hay ILIKE $${params.length}`; });
  return q<Similar>(`
    WITH c AS (
      SELECT r.id, r.title_original, r.url_original, r.published_date, r.review_status,
        (norm_url(r.url_original) = ANY (SELECT norm_url(x) FROM unnest($1::text[]) x)
         OR EXISTS (SELECT 1 FROM sources s WHERE s.record_id = r.id AND s.source_kind = 'original' AND norm_url(s.url) = ANY (SELECT norm_url(x) FROM unnest($1::text[]) x))) AS same_link,
        concat_ws(' ', r.title_original, r.title_en,
          (SELECT string_agg(t.name, ' ') FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = r.id)) AS hay
      FROM records r WHERE r.id <> $2)
    SELECT id, title_original, url_original, published_date, review_status, same_link FROM c
    WHERE same_link ${wordConds.length ? `OR (${wordConds.join(' AND ')})` : ''}
    ORDER BY same_link DESC, id DESC LIMIT 10`, params);
}

// First existing record that already has one of these links.
export async function findLinkDup(urls: string[], excludeId = 0) {
  const links = urls.filter(Boolean);
  if (!links.length) return null;
  const [row] = await q<{ id: number; title_original: string }>(`
    SELECT r.id, r.title_original FROM records r
    WHERE r.id <> $2 AND (norm_url(r.url_original) = ANY (SELECT norm_url(x) FROM unnest($1::text[]) x)
      OR EXISTS (SELECT 1 FROM sources s WHERE s.record_id = r.id AND s.source_kind = 'original' AND norm_url(s.url) = ANY (SELECT norm_url(x) FROM unnest($1::text[]) x)))
    LIMIT 1`, [links, excludeId]);
  return row ?? null;
}

export async function findFileDup(hashes: string[]) {
  if (!hashes.length) return [];
  return q<{ sha256: string; filename: string; record_id: number; title_original: string }>(`
    SELECT DISTINCT ON (a.sha256) a.sha256, a.filename, a.record_id, r.title_original
    FROM attachments a JOIN records r ON r.id = a.record_id WHERE a.sha256 = ANY ($1::text[])`, [hashes]);
}
