import Link from 'next/link';
import { q, PUBLIC_WHERE, STATEMENT_PUBLIC, type Topic } from '@/lib/db';
import { TOPIC_KIND_LABELS } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'বিষয় ও ব্যক্তি | Topics — Mahmudur Rahman Digital Archive' };

export default async function Topics() {
  const topics = await q<Topic & { st: number; rec: number }>(`
    SELECT t.*,
      (SELECT count(*)::int FROM statement_topics x JOIN statements s ON s.id = x.statement_id JOIN records r ON r.id = s.record_id
        WHERE x.topic_id = t.id AND ${STATEMENT_PUBLIC}) st,
      (SELECT count(*)::int FROM record_topics rt JOIN records ON records.id = rt.record_id WHERE rt.topic_id = t.id AND ${PUBLIC_WHERE}) rec
    FROM topics t ORDER BY t.kind, t.sort, t.name`);
  return (
    <>
      <h1>বিষয় ও ব্যক্তি <span className="sub">Topics &amp; people</span></h1>
      <p className="lede">কোনো বিষয়ে ক্লিক করলে সে বিষয়ে তিনি কখন কী বলেছেন, তারিখ ও সূত্রসহ দেখা যাবে।</p>
      {(['topic', 'person', 'org'] as const).map((k) => (
        <section key={k}>
          <h2>{TOPIC_KIND_LABELS[k]}</h2>
          <div className="topic-grid">
            {topics.filter((t) => t.kind === k).map((t) => (
              <Link key={t.id} href={`/topic/${t.slug}`} className="topic-card">
                <span className="t-bn">{t.name}</span>
                {t.name_en && <span className="t-en">{t.name_en}</span>}
                <span className="t-n">{t.st} উক্তি · {t.rec} রেকর্ড</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
