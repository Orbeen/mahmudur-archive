import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q, PUBLIC_WHERE, STATEMENT_PUBLIC, type RecordRow, type StatementRow, type Topic } from '@/lib/db';
import { RecordDetails } from '@/components/RecordDetails';
import { StatementList } from '@/components/StatementList';
import { CiteBox } from '@/components/CiteBox';
import { citations } from '@/lib/cite';
import { TYPE_LABELS, SITE_URL, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';

async function getRecord(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id)) return null;
  const [r] = await q<RecordRow>(`SELECT * FROM records WHERE id = $1 AND ${PUBLIC_WHERE}`, [id]);
  return r ?? null;
}

const isoDate = (r: RecordRow) => (r.published_date && r.date_precision !== 'unknown'
  ? new Date(r.published_date).toISOString().slice(0, r.date_precision === 'year' ? 4 : r.date_precision === 'month' ? 7 : 10) : undefined);
const SCHEMA_TYPE: Record<string, string> = { book: 'Book', youtube_video: 'VideoObject', tv_appearance: 'VideoObject', talk_show: 'VideoObject', interview: 'CreativeWork' };

// Dublin Core meta tags so library tools and crawlers can read the record.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const r = await getRecord((await params).id);
  if (!r) return {};
  const dc: Record<string, string> = {
    'DC.title': r.title_original,
    'DC.creator': 'Mahmudur Rahman',
    'DC.type': TYPE_LABELS[r.record_type] ?? r.record_type,
    'DC.identifier': `${SITE_URL}/record/${r.id}`,
  };
  const d = isoDate(r);
  if (d) dc['DC.date'] = d;
  if (r.language) dc['DC.language'] = r.language;
  if (r.url_original) dc['DC.source'] = r.url_original;
  if (r.outlet || r.publisher) dc['DC.publisher'] = (r.publisher ?? r.outlet)!;
  return {
    title: `${r.title_original} — Mahmudur Rahman Digital Archive`,
    description: r.summary ?? `${TYPE_LABELS[r.record_type]}${r.outlet ? `, ${r.outlet}` : ''}`,
    alternates: { canonical: `${SITE_URL}/record/${r.id}` },
    other: dc,
  };
}

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const r = await getRecord((await params).id);
  if (!r) notFound();
  const [statements, topics, related] = await Promise.all([
    q<StatementRow>(`SELECT s.*, r.title_original, r.published_date, r.date_precision, r.outlet, r.url_original
      FROM statements s JOIN records r ON r.id = s.record_id WHERE s.record_id = $1 AND ${STATEMENT_PUBLIC} ORDER BY s.id`, [r.id]),
    q<Topic>('SELECT t.* FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = $1 ORDER BY t.kind, t.sort', [r.id]),
    // Related: other public records that share the most topics with this one.
    q<RecordRow & { shared: number }>(`SELECT r.*, count(*)::int shared FROM record_topics a
      JOIN record_topics b ON b.topic_id = a.topic_id AND b.record_id <> a.record_id
      JOIN records r ON r.id = b.record_id
      WHERE a.record_id = $1 AND ${PUBLIC_WHERE.replace(/review_status|verification_status/g, (m) => 'r.' + m)}
      GROUP BY r.id ORDER BY shared DESC, r.published_date DESC NULLS LAST LIMIT 6`, [r.id]),
  ]);
  const c = citations(r);
  const ld = {
    '@context': 'https://schema.org',
    '@type': SCHEMA_TYPE[r.record_type] ?? 'Article',
    name: r.title_original,
    ...(isoDate(r) && { datePublished: isoDate(r) }),
    ...(r.language && { inLanguage: r.language }),
    ...(r.url_original && { sameAs: r.url_original }),
    ...(r.isbn && { isbn: r.isbn }),
    url: c.permalink,
    [['book', 'newspaper_article', 'newspaper_column', 'editorial', 'book_chapter'].includes(r.record_type) ? 'author' : 'about']:
      { '@type': 'Person', name: 'Mahmudur Rahman', alternateName: 'মাহমুদুর রহমান' },
    ...(topics.length && { keywords: topics.map((t) => t.name_en ?? t.name).join(', ') }),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <p><Link href="/">← Back to search</Link></p>
      <RecordDetails record={r} />
      {topics.length > 0 && (
        <p className="counts">{topics.map((t) => <Link key={t.id} href={`/topic/${t.slug}`}>{t.name}</Link>)}</p>
      )}
      {statements.length > 0 && (<><h2>এই উৎস থেকে উক্তি</h2><StatementList items={statements} showRecord={false} /></>)}
      <CiteBox {...c} />
      {related.length > 0 && (<>
        <h2>সম্পর্কিত রেকর্ড <span className="sub">Related</span></h2>
        <ul>{related.map((x) => (
          <li key={x.id}><Link href={`/record/${x.id}`}>{x.title_original}</Link>{' '}
            <span className="meta">{TYPE_LABELS[x.record_type]}{x.published_date ? ` · ${formatDate(x.published_date, x.date_precision)}` : ''}</span></li>
        ))}</ul>
      </>)}
    </>
  );
}
