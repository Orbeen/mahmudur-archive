import Link from 'next/link';
import { q, type TimelineEvent } from '@/lib/db';
import { requireUser, can } from '@/lib/auth';
import { TIMELINE_CATEGORY_LABELS, VERIFICATION_LABELS, formatDate } from '@/lib/labels';
import { ReviewButtons } from '@/components/ReviewButtons';
import { addTimelineEvent, setTimelineReview, deleteTimelineEvent } from '../../actions';

export default async function TimelineAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const st = (await searchParams).status;
  const status = ['pending', 'approved', 'rejected'].includes(st ?? '') ? st! : 'pending';
  const rows = await q<TimelineEvent>('SELECT * FROM timeline_events WHERE review_status = $1 ORDER BY event_date, id', [status]);
  const srcs = rows.length ? await q<{ event_id: number; url: string; evidence: string | null }>('SELECT * FROM timeline_sources WHERE event_id = ANY($1) ORDER BY id', [rows.map((r) => r.id)]) : [];
  return (
    <>
      <h1>Timeline: {status} ({rows.length})</h1>
      <p className="meta"><Link href="/admin/timeline?status=pending">Pending</Link><Link href="/admin/timeline?status=approved">Approved</Link><Link href="/admin/timeline?status=rejected">Rejected</Link>
        <span>Every event needs a source. Public life only; no opinions.</span></p>
      <table className="admin">
        <thead><tr><th>Event</th><th>Sources</th><th>Action</th></tr></thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td style={{ maxWidth: 420 }}>
                <div className="meta">{formatDate(e.event_date, e.date_precision)} · {TIMELINE_CATEGORY_LABELS[e.category]} · <span className={`badge ${e.verification_status}`}>{VERIFICATION_LABELS[e.verification_status]}</span></div>
                <b>{e.title}</b>{e.description && <p className="meta">{e.description}</p>}
                <div className="meta">by {e.added_by}</div>
              </td>
              <td>{srcs.filter((s) => s.event_id === e.id).map((s, i) => <div key={i}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a>{s.evidence && <div className="meta">{s.evidence}</div>}</div>)}</td>
              <td>{can(user, 'editor') ? <ReviewButtons id={e.id} action={setTimelineReview} del={deleteTimelineEvent} /> : <span className="meta">Editor reviews</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Add event</h2>
      <form action={addTimelineEvent} style={{ display: 'grid', gap: 8, maxWidth: 640 }}>
        <div className="grid2">
          <label>Date<input name="event_date" type="date" required /></label>
          <label>Precision<select name="date_precision" defaultValue="day"><option value="day">Day</option><option value="month">Month only</option><option value="year">Year only</option></select></label>
          <label>Category<select name="category" defaultValue="career">{Object.entries(TIMELINE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <label>Title (neutral, factual)<input name="title" required /></label>
        <label>Description (optional)<textarea name="description" rows={2} /></label>
        <label>Sources: one per line, &quot;url | what on the page confirms it&quot;<textarea name="sources" required rows={3} /></label>
        <button>Add (pending)</button>
      </form>
    </>
  );
}
