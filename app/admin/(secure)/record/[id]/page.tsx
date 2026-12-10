import { notFound } from 'next/navigation';
import { q, type RecordRow } from '@/lib/db';
import { RecordForm } from '@/components/RecordForm';
import { deleteRecord } from '../../../actions';

export default async function EditRecord({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const id = Number((await params).id);
  const saved = (await searchParams).saved;
  const [r] = await q<RecordRow>('SELECT * FROM records WHERE id = $1', [id]);
  if (!r) notFound();
  const [sources, topics, notes, history] = await Promise.all([
    q<{ url: string; source_kind: string; evidence: string | null }>('SELECT * FROM sources WHERE record_id = $1 ORDER BY id', [id]),
    q<{ name: string }>('SELECT t.name FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = $1', [id]),
    q<{ note: string; created_at: Date }>('SELECT note, created_at FROM research_notes WHERE record_id = $1 ORDER BY id', [id]),
    q<{ status: string; note: string; checked_by: string; checked_at: Date }>('SELECT * FROM verification_records WHERE record_id = $1 ORDER BY id', [id]),
  ]);
  const init = {
    ...r,
    published_date: r.published_date ? new Date(r.published_date).toISOString().slice(0, 10) : '',
    sources: sources.map((s) => [s.url, s.source_kind, s.evidence].filter(Boolean).join(' | ')).join('\n'),
    topics: topics.map((t) => t.name).join(', '),
  } as unknown as Record<string, string>;
  return (
    <>
      {saved && <p className="badge">Saved</p>}
      <h1>Edit record #{id}</h1>
      <RecordForm init={init} />
      <h2>Research notes</h2>
      <ul>{notes.map((n, i) => <li key={i}>{n.note} <span className="meta">({new Date(n.created_at).toISOString().slice(0, 10)})</span></li>)}</ul>
      <h2>Verification history</h2>
      <ul>{history.map((h, i) => <li key={i}>{h.status} · {h.note} · {h.checked_by} <span className="meta">({new Date(h.checked_at).toISOString().slice(0, 16)})</span></li>)}</ul>
      <form action={deleteRecord}><input type="hidden" name="id" value={id} /><button className="danger">Delete record</button></form>
    </>
  );
}
