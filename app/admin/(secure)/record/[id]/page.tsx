import { notFound } from 'next/navigation';
import { q, type RecordRow, type Topic } from '@/lib/db';
import { VERIFICATION_LABELS } from '@/lib/labels';
import { requireUser, can, canEditRecord } from '@/lib/auth';
import { RecordForm } from '@/components/RecordForm';
import { AttachForm } from '@/components/AttachForm';
import { deleteRecord, addCorrection, setCorrectionStatus, addStatement } from '../../../actions';

const day = (d: Date) => new Date(d).toISOString().slice(0, 10);

export default async function RecordPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; suggested?: string }> }) {
  const user = await requireUser();
  const editor = can(user, 'editor');
  const id = Number((await params).id);
  const sp = await searchParams;
  const [r] = await q<RecordRow>('SELECT * FROM records WHERE id = $1', [id]);
  if (!r) notFound();
  const [sources, topics, notes, history, files, corrections, statements, allTopics] = await Promise.all([
    q<{ url: string; source_kind: string; evidence: string | null }>('SELECT * FROM sources WHERE record_id = $1 ORDER BY id', [id]),
    q<{ name: string }>('SELECT t.name FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = $1', [id]),
    q<{ note: string; created_at: Date }>('SELECT note, created_at FROM research_notes WHERE record_id = $1 ORDER BY id', [id]),
    q<{ status: string; note: string; checked_by: string; checked_at: Date }>('SELECT * FROM verification_records WHERE record_id = $1 ORDER BY id', [id]),
    q<{ id: number; filename: string; size_bytes: number; uploaded_by: string; created_at: Date }>('SELECT * FROM attachments WHERE record_id = $1 ORDER BY id', [id]),
    q<{ id: number; suggestion: string; evidence_url: string | null; submitted_by: string; status: string; created_at: Date }>('SELECT * FROM corrections WHERE record_id = $1 ORDER BY id DESC', [id]),
    q<{ id: number; quote: string; locator: string | null; context: string | null; review_status: string; verification_status: string; topics: string | null }>(`SELECT s.*,
      (SELECT string_agg(t.name, ', ') FROM statement_topics x JOIN topics t ON t.id = x.topic_id WHERE x.statement_id = s.id) topics
      FROM statements s WHERE record_id = $1 ORDER BY id`, [id]),
    q<Topic>('SELECT * FROM topics ORDER BY kind, sort, name'),
  ]);
  const init = {
    ...r,
    published_date: r.published_date ? new Date(r.published_date).toISOString().slice(0, 10) : '',
    sources: sources.map((s) => [s.url, s.source_kind, s.evidence].filter(Boolean).join(' | ')).join('\n'),
    topics: topics.map((t) => t.name).join(', '),
  } as unknown as Record<string, string>;
  const editable = canEditRecord(user, r);
  return (
    <>
      {sp.saved && <p className="badge">Saved</p>}
      {sp.suggested && <p className="badge">Suggestion sent. An editor will review it.</p>}
      <h1>{editable ? 'Edit' : 'View'} record #{id}</h1>
      <p className="meta">Added by {r.added_by} · <span className={`badge ${r.review_status}`}>{r.review_status}</span></p>
      {editable ? <RecordForm init={init} canReview={editor} /> : (
        <dl className="fields">
          {(['title_original', 'title_en', 'record_type', 'published_date', 'outlet', 'url_original', 'summary', 'verification_status'] as const).map((k) =>
            init[k] ? <div key={k} style={{ display: 'contents' }}><dt>{k.replace('_', ' ')}</dt><dd>{String(init[k])}</dd></div> : null)}
          {init.sources && <><dt>sources</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{init.sources}</dd></>}
        </dl>
      )}

      <h2>Documents</h2>
      {!files.length && <p className="meta">No uploaded files.</p>}
      <ul>{files.map((f, i) => (
        <li key={f.id}><b>v{i + 1}</b> <a href={`/files/${f.id}`} target="_blank">{f.filename}</a> <span className="meta">({Math.ceil(f.size_bytes / 1024)} KB, {f.uploaded_by}, {day(f.created_at)})</span></li>
      ))}</ul>
      <AttachForm id={id} />

      <h2>Statements (exact quotes)</h2>
      {!statements.length && <p className="meta">No statements yet.</p>}
      {statements.map((st) => (
        <div key={st.id} style={{ marginBottom: 10 }}>
          <blockquote>“{st.quote}”</blockquote>
          <div className="meta"><span className={`badge ${st.review_status}`}>{st.review_status}</span>
            <span className={`badge ${st.verification_status}`}>{VERIFICATION_LABELS[st.verification_status]}</span>
            {st.locator && <span>{st.locator}</span>}<span>{st.topics ?? 'no topic'}</span></div>
          {st.context && <div className="meta">Context: {st.context}</div>}
        </div>
      ))}
      <p className="meta">Editors approve statements at <a href="/admin/statements">Statements</a>.</p>
      <form action={addStatement} style={{ display: 'grid', gap: 8, maxWidth: 640 }}>
        <input type="hidden" name="record_id" value={id} />
        <label>Exact words, copied from the source (never paraphrase)<textarea name="quote" required rows={3} /></label>
        <div className="grid2">
          <label>Where (paragraph no., page, or 12:34)<input name="locator" /></label>
          <label>Context (neutral, optional)<input name="context" /></label>
        </div>
        <fieldset className="row" style={{ border: '1px solid var(--line)', borderRadius: 6 }}>
          <legend className="meta">Topics</legend>
          {allTopics.map((t) => <label key={t.id} className="row" style={{ width: 'auto' }}><input type="checkbox" name="topic_id" value={t.id} style={{ width: 'auto' }} /> {t.name}</label>)}
        </fieldset>
        <button>Add statement (pending)</button>
      </form>

      <h2>Corrections</h2>
      {corrections.map((c) => (
        <div key={c.id} style={{ marginBottom: 8 }}>
          <span className={`badge ${c.status === 'open' ? 'pending' : c.status === 'accepted' ? 'approved' : 'rejected'}`}>{c.status}</span> {c.suggestion}
          {c.evidence_url && <> · <a href={c.evidence_url} target="_blank" rel="noopener noreferrer">evidence</a></>}
          <div className="meta">{c.submitted_by} · {day(c.created_at)}</div>
          {editor && c.status === 'open' && (
            <div className="row">
              <form action={setCorrectionStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="accepted" /><button>Mark accepted</button></form>
              <form action={setCorrectionStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="rejected" /><button className="danger">Reject</button></form>
            </div>
          )}
        </div>
      ))}
      <form action={addCorrection} style={{ display: 'grid', gap: 8, maxWidth: 560 }}>
        <input type="hidden" name="id" value={id} />
        <textarea name="suggestion" required placeholder="What is wrong, and what should it be?" rows={3} />
        <input name="evidence_url" type="url" placeholder="Evidence link (optional)" />
        <button>Suggest correction</button>
      </form>

      <h2>Research notes</h2>
      <ul>{notes.map((n, i) => <li key={i}>{n.note} <span className="meta">({day(n.created_at)})</span></li>)}</ul>
      <h2>Verification history</h2>
      <ul>{history.map((h, i) => <li key={i}>{h.status} · {h.note} · {h.checked_by} <span className="meta">({new Date(h.checked_at).toISOString().slice(0, 16)})</span></li>)}</ul>
      {editor && <form action={deleteRecord}><input type="hidden" name="id" value={id} /><button className="danger">Delete record</button></form>}
    </>
  );
}
