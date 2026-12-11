import Link from 'next/link';
import { q, type Topic } from '@/lib/db';
import { requireUser, can } from '@/lib/auth';
import { TOPIC_KIND_LABELS } from '@/lib/labels';
import { addTopic } from '../../actions';

export default async function TopicsAdmin() {
  const user = await requireUser();
  const rows = await q<Topic & { rec: number; st: number }>(`SELECT t.*,
    (SELECT count(*)::int FROM record_topics WHERE topic_id = t.id) rec,
    (SELECT count(*)::int FROM statement_topics WHERE topic_id = t.id) st
    FROM topics t ORDER BY kind, sort, name`);
  return (
    <>
      <h1>Topic list ({rows.length})</h1>
      <p className="meta">Use these exact Bangla names in the record form&apos;s Topics field (comma separated).</p>
      <table className="admin">
        <thead><tr><th>Name</th><th>English</th><th>Kind</th><th>Records</th><th>Statements</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id}><td><Link href={`/topic/${t.slug}`}>{t.name}</Link></td><td>{t.name_en}</td><td>{TOPIC_KIND_LABELS[t.kind]}</td><td>{t.rec}</td><td>{t.st}</td></tr>
        ))}</tbody>
      </table>
      {can(user, 'admin') && (
        <>
          <h2>Add topic</h2>
          <form action={addTopic} className="grid2" style={{ maxWidth: 760 }}>
            <label>Bangla name<input name="name" required /></label>
            <label>English name<input name="name_en" /></label>
            <label>Slug (a-z, 0-9, -)<input name="slug" required pattern="[a-z0-9-]+" /></label>
            <label>Kind<select name="kind">{Object.entries(TOPIC_KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <button>Add topic</button>
          </form>
        </>
      )}
    </>
  );
}
