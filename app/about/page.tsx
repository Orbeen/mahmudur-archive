import Link from 'next/link';
import { q, PUBLIC_WHERE, TIMELINE_PUBLIC, type TimelineEvent } from '@/lib/db';
import { TIMELINE_CATEGORY_LABELS, TYPE_LABELS, VERIFICATION_LABELS, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'জীবনী | Biography — Mahmudur Rahman Digital Archive' };

type Src = { event_id: number; url: string };
// Biography is assembled only from approved, sourced timeline facts. No narrative is written by the archive.
const ORDER = ['personal', 'education', 'career', 'journalism', 'publication', 'political', 'legal', 'other'];

export default async function About() {
  const [[p], events, works] = await Promise.all([
    q<{ name_en: string; name_bn: string; bio: string | null; bio_source_url: string | null }>('SELECT * FROM person_profile ORDER BY id LIMIT 1'),
    q<TimelineEvent>(`SELECT * FROM timeline_events WHERE ${TIMELINE_PUBLIC} ORDER BY event_date, id`),
    q<{ k: string; n: number }>(`SELECT record_type k, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} GROUP BY 1 ORDER BY 2 DESC`),
  ]);
  const sources = events.length ? await q<Src>('SELECT event_id, url FROM timeline_sources WHERE event_id = ANY($1) ORDER BY id', [events.map((e) => e.id)]) : [];
  const cats = ORDER.filter((c) => events.some((e) => e.category === c));
  return (
    <article>
      <h1>{p?.name_bn} <span className="sub">{p?.name_en}</span></h1>
      <p className="notice">এই জীবনী শুধু প্রকাশ্য, সূত্রসহ ও যাচাই করা তথ্য দিয়ে তৈরি। প্রতিটি তথ্যের পাশে সূত্র আছে। আর্কাইভ নিজে কোনো মূল্যায়ন বা মন্তব্য যোগ করে না। ব্যক্তিগত জীবনের শুধু প্রকাশ্য রেকর্ডে থাকা তথ্য রাখা হয়।</p>
      {p?.bio && <><p style={{ whiteSpace: 'pre-wrap' }}>{p.bio}</p>
        {p.bio_source_url && <p className="meta">Source: <a href={p.bio_source_url}>{p.bio_source_url}</a></p>}</>}

      {!events.length && <p className="meta">যাচাই করা তথ্য প্রকাশের পর এখানে জীবনী দেখা যাবে। · Biography facts appear here once verified.</p>}
      {cats.map((c) => (
        <section key={c}>
          <h2>{TIMELINE_CATEGORY_LABELS[c]}</h2>
          <ul className="bio-list">
            {events.filter((e) => e.category === c).map((e) => (
              <li key={e.id}>
                <b>{formatDate(e.event_date, e.date_precision)}</b> — {e.title}{' '}
                <span className={`badge ${e.verification_status}`}>{VERIFICATION_LABELS[e.verification_status]}</span>{' '}
                {sources.filter((s) => s.event_id === e.id).map((s, i) => (
                  <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="src-link">[সূত্র {i + 1}]</a>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {events.length > 0 && <p><Link href="/timeline">পুরো টাইমলাইন দেখুন →</Link></p>}

      <h2>আর্কাইভে কাজের হিসাব <span className="sub">Works in the archive</span></h2>
      {works.length ? <ul>{works.map((w) => <li key={w.k}>{TYPE_LABELS[w.k] ?? w.k}: {w.n.toLocaleString('bn-BD')}</li>)}</ul>
        : <p className="meta">এখনো কোনো রেকর্ড প্রকাশ হয়নি।</p>}
      <p className="meta">শুধু যাচাই করা রেকর্ড গোনা হয়েছে। বিস্তারিত: <Link href="/stats">পরিসংখ্যান</Link> · <Link href="/books">বই</Link></p>

      <h2>About this archive</h2>
      <p>This archive documents publicly available materials authored, delivered, published by, or directly featuring Dr. Mahmudur Rahman, Editor of The Daily Amar Desh, from 2007 to the present.</p>
      <p>Every record links to an original or authoritative source. Titles and quotations are kept exactly as published. Records that cannot be verified are not shown in the public archive.</p>
      <p>Labels: <b>Verified</b> (confirmed through an original or authoritative source), <b>Partially Verified</b> (some details confirmed, others not available).</p>
    </article>
  );
}
