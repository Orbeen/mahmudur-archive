import Link from 'next/link';
import { q, TIMELINE_PUBLIC, type TimelineEvent } from '@/lib/db';
import { TIMELINE_CATEGORY_LABELS, VERIFICATION_LABELS, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'জীবনের টাইমলাইন | Life timeline — Mahmudur Rahman Digital Archive' };

type Src = { event_id: number; url: string; evidence: string | null };

export default async function Timeline({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const cat = (await searchParams).cat;
  const valid = cat && cat in TIMELINE_CATEGORY_LABELS ? cat : '';
  const events = await q<TimelineEvent>(`SELECT * FROM timeline_events WHERE ${TIMELINE_PUBLIC} ${valid ? 'AND category = $1' : ''}
    ORDER BY event_date, id`, valid ? [valid] : []);
  const sources = events.length ? await q<Src>('SELECT event_id, url, evidence FROM timeline_sources WHERE event_id = ANY($1) ORDER BY id', [events.map((e) => e.id)]) : [];
  const years = [...new Set(events.map((e) => new Date(e.event_date).getUTCFullYear()))];
  return (
    <>
      <h1>জীবনের টাইমলাইন <span className="sub">Life timeline</span></h1>
      <p className="notice">প্রতিটি ঘটনার পাশে সূত্র ও যাচাই-অবস্থা দেওয়া আছে। শুধু প্রকাশ্য ও সূত্রসহ তথ্য রাখা হয়; কোনো মন্তব্য বা মূল্যায়ন নয়। ভুল পেলে <Link href="/method">পদ্ধতি</Link> পাতায় সংশোধনের নিয়ম দেখুন।</p>
      <div className="counts">
        <Link href="/timeline" className={!valid ? 'on' : ''}>সব</Link>
        {Object.entries(TIMELINE_CATEGORY_LABELS).map(([k, v]) => <Link key={k} href={`/timeline?cat=${k}`} className={valid === k ? 'on' : ''}>{v}</Link>)}
      </div>
      {!events.length && <p className="meta">এখনো কোনো যাচাই করা ঘটনা প্রকাশ হয়নি। · No verified events published yet.</p>}
      <div className="timeline">
        {years.map((y) => (
          <section key={y}>
            <h2 className="tl-year">{y}</h2>
            {events.filter((e) => new Date(e.event_date).getUTCFullYear() === y).map((e) => (
              <article key={e.id} className="tl-item" id={`e${e.id}`}>
                <div className="meta"><span>{formatDate(e.event_date, e.date_precision)}</span><span>{TIMELINE_CATEGORY_LABELS[e.category]}</span>
                  <span className={`badge ${e.verification_status}`}>{VERIFICATION_LABELS[e.verification_status]}</span></div>
                <h3>{e.title}</h3>
                {e.description && <p>{e.description}</p>}
                <ul className="tl-src">
                  {sources.filter((s) => s.event_id === e.id).map((s, i) => (
                    <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">সূত্র {i + 1} ↗</a>{s.evidence && <span className="meta"> {s.evidence}</span>}</li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
