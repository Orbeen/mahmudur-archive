import { q } from '@/lib/db';
import { requireUser, can } from '@/lib/auth';
import { addTip, setTipStatus } from '../../actions';

type Tip = { id: number; url: string | null; note: string; submitted_by: string; status: string; created_at: Date };

export default async function Tips({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const user = await requireUser();
  const editor = can(user, 'editor');
  const sent = (await searchParams).sent;
  const tips = editor
    ? await q<Tip>("SELECT * FROM tips ORDER BY (status = 'open') DESC, id DESC LIMIT 200")
    : await q<Tip>('SELECT * FROM tips WHERE submitted_by = $1 ORDER BY id DESC', [user.email]);
  return (
    <>
      <h1>Tips</h1>
      <p className="meta">Found something that should be in the archive but have no time to add it? Leave a link and a note.</p>
      {sent && <p className="badge">Tip sent. Thank you.</p>}
      <form action={addTip} style={{ display: 'grid', gap: 8, maxWidth: 560, marginBottom: 16 }}>
        <input name="url" type="url" placeholder="Link (optional)" />
        <textarea name="note" required rows={3} placeholder="What is it? (e.g. TV talk show, 2012, Channel X)" />
        <button>Send tip</button>
      </form>
      <h2>{editor ? 'All tips' : 'My tips'}</h2>
      {!tips.length && <p className="meta">No tips yet.</p>}
      <ul className="results">
        {tips.map((t) => (
          <li key={t.id}>
            <span className={`badge ${t.status === 'open' ? 'pending' : t.status === 'done' ? 'approved' : 'rejected'}`}>{t.status}</span> {t.note}
            {t.url && <div style={{ wordBreak: 'break-all' }}><a href={t.url} target="_blank" rel="noopener noreferrer">{t.url}</a></div>}
            <div className="meta">{t.submitted_by} · {new Date(t.created_at).toISOString().slice(0, 10)}</div>
            {editor && t.status === 'open' && (
              <div className="row">
                <form action={setTipStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="done" /><button>Done</button></form>
                <form action={setTipStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="dismissed" /><button className="secondary">Dismiss</button></form>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
