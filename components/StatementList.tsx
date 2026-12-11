import Link from 'next/link';
import type { StatementRow } from '@/lib/db';
import { VERIFICATION_LABELS, formatDate } from '@/lib/labels';

// Exact quotations, each with its date, source record, locator and context.
export function StatementList({ items, showRecord = true }: { items: StatementRow[]; showRecord?: boolean }) {
  if (!items.length) return <p className="meta">এখনো কোনো যাচাই করা উক্তি নেই। · No verified statements yet.</p>;
  return (
    <ol className="statements">
      {items.map((s) => (
        <li key={s.id} id={`s${s.id}`}>
          <div className="st-date">{formatDate(s.published_date, s.date_precision)}</div>
          <blockquote>“{s.quote}”</blockquote>
          <div className="meta">
            {showRecord && <Link href={`/record/${s.record_id}`}>{s.title_original}</Link>}
            {s.outlet && <span>{s.outlet}</span>}
            {s.locator && <span>{s.locator}</span>}
            {s.url_original && <a href={s.url_original} target="_blank" rel="noopener noreferrer">মূল সূত্র ↗</a>}
            <span className={`badge ${s.verification_status}`}>{VERIFICATION_LABELS[s.verification_status]}</span>
          </div>
          {s.context && <p className="st-context"><b>প্রসঙ্গ:</b> {s.context}</p>}
        </li>
      ))}
    </ol>
  );
}
