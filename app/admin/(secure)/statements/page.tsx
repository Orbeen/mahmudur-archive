import Link from 'next/link';
import { q, type StatementRow } from '@/lib/db';
import { requireUser, can } from '@/lib/auth';
import { VERIFICATION_LABELS, formatDate } from '@/lib/labels';
import { ReviewButtons } from '@/components/ReviewButtons';
import { setStatementReview, deleteStatement } from '../../actions';

export default async function Statements({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const st = (await searchParams).status;
  const status = ['pending', 'approved', 'rejected'].includes(st ?? '') ? st! : 'pending';
  const rows = await q<StatementRow & { topics: string | null }>(`SELECT s.*, r.title_original, r.published_date, r.date_precision, r.outlet, r.url_original,
      (SELECT string_agg(t.name, ', ') FROM statement_topics x JOIN topics t ON t.id = x.topic_id WHERE x.statement_id = s.id) topics
    FROM statements s JOIN records r ON r.id = s.record_id WHERE s.review_status = $1 ORDER BY r.published_date NULLS LAST, s.id LIMIT 300`, [status]);
  return (
    <>
      <h1>Statements: {status} ({rows.length})</h1>
      <p className="meta">
        <Link href="/admin/statements?status=pending">Pending</Link><Link href="/admin/statements?status=approved">Approved</Link><Link href="/admin/statements?status=rejected">Rejected</Link>
        <span>Open the source, find the exact words, then approve. A statement is public only when its record is public too.</span>
      </p>
      <table className="admin">
        <thead><tr><th>Quote</th><th>Source</th><th>Action</th></tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td style={{ maxWidth: 480 }}>
                <blockquote>“{s.quote}”</blockquote>
                {s.context && <div className="meta">Context: {s.context}</div>}
                <div className="meta">Topics: {s.topics ?? '—'} · by {s.added_by} · <span className={`badge ${s.verification_status}`}>{VERIFICATION_LABELS[s.verification_status]}</span></div>
              </td>
              <td>
                <Link href={`/admin/record/${s.record_id}`}>#{s.record_id} {s.title_original}</Link>
                <div className="meta">{formatDate(s.published_date, s.date_precision)} · {s.outlet} {s.locator && `· ${s.locator}`}</div>
                {s.url_original && <a href={s.url_original} target="_blank" rel="noopener noreferrer">Open source ↗</a>}
              </td>
              <td>{can(user, 'editor') ? <ReviewButtons id={s.id} action={setStatementReview} del={deleteStatement} /> : <span className="meta">Editor reviews</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
