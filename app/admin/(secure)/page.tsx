import Link from 'next/link';
import { q, type RecordRow } from '@/lib/db';
import { TYPE_LABELS, VERIFICATION_LABELS, formatDate } from '@/lib/labels';
import { setReview } from '../actions';
import { ApproveButton } from '@/components/ApproveButton';
import { requireUser, can } from '@/lib/auth';

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; q?: string }> }) {
  const user = await requireUser();
  const editor = can(user, 'editor');
  const sp = await searchParams;
  const status = ['pending', 'approved', 'rejected'].includes(sp.status ?? '') ? sp.status! : 'pending';
  const params: unknown[] = [status];
  let where = 'review_status = $1';
  if (sp.type) { params.push(sp.type); where += ` AND record_type = $${params.length}`; }
  if (sp.q) { params.push(`%${sp.q}%`); where += ` AND (title_original ILIKE $${params.length} OR outlet ILIKE $${params.length})`; }
  const [rows, counts] = await Promise.all([
    q<RecordRow & { src: string }>(`SELECT r.*, (SELECT url FROM sources s WHERE s.record_id = r.id ORDER BY id LIMIT 1) src
      FROM records r WHERE ${where} ORDER BY record_type, published_date DESC NULLS LAST LIMIT 300`, params),
    q<{ review_status: string; n: number }>('SELECT review_status, count(*)::int n FROM records GROUP BY 1'),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.review_status, x.n]));
  return (
    <>
      <h1>Review queue: {status} ({c[status] ?? 0})</h1>
      <p className="meta">Pending {c.pending ?? 0} · Approved {c.approved ?? 0} · Rejected {c.rejected ?? 0}. Only approved records marked Verified or Partially Verified appear on the public site.</p>
      <form method="get" className="row" style={{ marginBottom: 12 }}>
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={sp.q} placeholder="Search title or outlet" style={{ maxWidth: 300 }} />
        <select name="type" defaultValue={sp.type ?? ''} style={{ maxWidth: 220 }}>
          <option value="">All types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button>Filter</button>
      </form>
      <table className="admin">
        <thead><tr><th>Record</th><th>Verification</th><th>Source (open to check)</th><th>Action</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/admin/record/${r.id}`}><b>{r.title_original}</b></Link>
                <div className="meta">{TYPE_LABELS[r.record_type]} · {formatDate(r.published_date, r.date_precision)} · {r.outlet} · added by {r.added_by}</div>
              </td>
              <td><span className={`badge ${r.verification_status}`}>{VERIFICATION_LABELS[r.verification_status]}</span></td>
              <td style={{ maxWidth: 260, wordBreak: 'break-all' }}>{r.src ? <a href={r.src} target="_blank" rel="noopener noreferrer">{r.src}</a> : <span className="meta">Uploaded document</span>}</td>
              <td>
                {editor ? <div className="row">
                  {status !== 'approved' && (
                    <ApproveButton id={r.id} returnTo={`/admin?${new URLSearchParams({ status, ...(sp.type ? { type: sp.type } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} />
                  )}
                  {status !== 'rejected' && (
                    <form action={setReview}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="rejected" /><button className="danger">Reject</button></form>
                  )}
                </div> : <Link href={`/admin/record/${r.id}`}>Open</Link>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
