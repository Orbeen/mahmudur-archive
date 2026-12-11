import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q, PUBLIC_WHERE, STATEMENT_PUBLIC, type Topic, type StatementRow, type RecordRow } from '@/lib/db';
import { StatementList } from '@/components/StatementList';
import { TOPIC_KIND_LABELS, TYPE_LABELS, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';

async function getTopic(slug: string) {
  const [t] = await q<Topic>('SELECT * FROM topics WHERE slug = $1', [slug]);
  return t;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getTopic((await params).slug);
  return t ? { title: `${t.name} নিয়ে মাহমুদুর রহমান | ${t.name_en ?? ''} — Mahmudur Rahman Digital Archive` } : {};
}

export default async function TopicPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ order?: string }> }) {
  const t = await getTopic((await params).slug);
  if (!t) notFound();
  const desc = (await searchParams).order === 'new';
  const [statements, records] = await Promise.all([
    q<StatementRow>(`SELECT s.*, r.title_original, r.published_date, r.date_precision, r.outlet, r.url_original
      FROM statements s JOIN records r ON r.id = s.record_id JOIN statement_topics x ON x.statement_id = s.id
      WHERE x.topic_id = $1 AND ${STATEMENT_PUBLIC}
      ORDER BY r.published_date ${desc ? 'DESC' : 'ASC'} NULLS LAST, s.id`, [t.id]),
    q<RecordRow>(`SELECT records.* FROM records JOIN record_topics rt ON rt.record_id = records.id
      WHERE rt.topic_id = $1 AND ${PUBLIC_WHERE} ORDER BY published_date ${desc ? 'DESC' : 'ASC'} NULLS LAST`, [t.id]),
  ]);
  return (
    <>
      <p><Link href="/topics">← সব বিষয়</Link></p>
      <h1>{t.name} <span className="sub">{t.name_en}</span></h1>
      <p className="meta"><span>{TOPIC_KIND_LABELS[t.kind]}</span><span>{statements.length} উক্তি</span><span>{records.length} রেকর্ড</span>
        <Link href={desc ? `/topic/${t.slug}` : `/topic/${t.slug}?order=new`}>{desc ? 'পুরনো আগে দেখুন' : 'নতুন আগে দেখুন'}</Link></p>
      <p className="notice">এখানে শুধু আর্কাইভে সংগৃহীত ও যাচাই করা উৎস থেকে হুবহু উক্তি আছে। এটি তাঁর সব বক্তব্যের পূর্ণ তালিকা নয়; সংগ্রহের ফাঁক জানতে <Link href="/stats">পরিসংখ্যান</Link> ও <Link href="/method">পদ্ধতি</Link> দেখুন। উক্তি প্রকাশ মানে আর্কাইভের সমর্থন নয়।</p>
      <h2>{t.name} নিয়ে তিনি কী বলেছেন</h2>
      <StatementList items={statements} />
      <h2>এ বিষয়ের রেকর্ড</h2>
      {!records.length && <p className="meta">এখনো কোনো অনুমোদিত রেকর্ড নেই।</p>}
      <ul className="results">
        {records.map((r) => (
          <li key={r.id}>
            <h3><Link href={`/record/${r.id}`}>{r.title_original}</Link></h3>
            <div className="meta"><span>{TYPE_LABELS[r.record_type]}</span><span>{formatDate(r.published_date, r.date_precision)}</span>{r.outlet && <span>{r.outlet}</span>}</div>
          </li>
        ))}
      </ul>
    </>
  );
}
