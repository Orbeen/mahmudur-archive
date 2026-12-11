import Link from 'next/link';
import { q } from '@/lib/db';
import { requireUser } from '@/lib/auth';

type Row = { id: number; record_id: number; title_original: string; suggestion: string; submitted_by: string; created_at: Date };

export default async function Corrections() {
  await requireUser('editor');
  const rows = await q<Row>(`SELECT c.*, r.title_original FROM corrections c JOIN records r ON r.id = c.record_id
    WHERE c.status = 'open' ORDER BY c.id`);
  return (
    <>
      <h1>Open corrections ({rows.length})</h1>
      {!rows.length && <p className="meta">Nothing to review.</p>}
      <ul className="results">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/admin/record/${c.record_id}`}><b>{c.title_original}</b></Link>
            <div>{c.suggestion}</div>
            <div className="meta">{c.submitted_by} · {new Date(c.created_at).toISOString().slice(0, 10)}</div>
          </li>
        ))}
      </ul>
    </>
  );
}
