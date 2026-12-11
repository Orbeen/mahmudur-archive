import { q, type RecordRow } from '@/lib/db';
import { TYPE_LABELS, VERIFICATION_LABELS, LANG_LABELS, formatDate } from '@/lib/labels';

type Source = { id: number; url: string; source_kind: string; evidence: string | null; accessed_at: Date };

export async function RecordDetails({ record: r }: { record: RecordRow }) {
  const [sources, topics, transcripts] = await Promise.all([
    q<Source>('SELECT * FROM sources WHERE record_id = $1 ORDER BY id', [r.id]),
    q<{ name: string }>('SELECT t.name FROM record_topics rt JOIN topics t ON t.id = rt.topic_id WHERE rt.record_id = $1 ORDER BY 1', [r.id]),
    q<{ text: string; source_url: string }>('SELECT text, source_url FROM transcripts WHERE record_id = $1', [r.id]),
  ]);
  const fields: [string, React.ReactNode][] = [
    ['Type', TYPE_LABELS[r.record_type]],
    ['Date', formatDate(r.published_date, r.date_precision)],
    ['Language', r.language ? LANG_LABELS[r.language] ?? r.language : null],
    ['Role', r.role],
    ['Outlet', r.outlet],
    ['Programme / column', r.programme],
    ['Account type', r.account_type?.replace('_', ' ')],
    ['Publisher', r.publisher],
    ['ISBN', r.isbn],
    ['Edition', r.edition],
    ['Pages', r.page_count],
    ['Duration', r.duration],
    ['English title (translation)', r.title_en],
    ['Original link', r.url_original && <a href={r.url_original} target="_blank" rel="noopener noreferrer">{r.url_original}</a>],
    ['Archived copy', r.url_archive && <a href={r.url_archive} target="_blank" rel="noopener noreferrer">{r.url_archive}</a>],
    ['Topics', topics.map((t) => t.name).join(', ') || null],
    ['Summary (from source)', r.summary],
  ];
  return (
    <article>
      <h1>{r.title_original}</h1>
      <p><span className={`badge ${r.verification_status}`}>{VERIFICATION_LABELS[r.verification_status]}</span></p>
      <dl className="fields">
        {fields.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <h2>Sources</h2>
      {!sources.length && <p className="meta">Original document held in the archive's collection.</p>}
      <ul>
        {sources.map((s) => (
          <li key={s.id}>
            <a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a>{' '}
            <span className="meta">({s.source_kind}, accessed {new Date(s.accessed_at).toISOString().slice(0, 10)})</span>
            {s.evidence && <div className="meta">Evidence: {s.evidence}</div>}
          </li>
        ))}
      </ul>
      {transcripts.length > 0 && (
        <>
          <h2>Transcript</h2>
          {transcripts.map((t, i) => (
            <div key={i}><p style={{ whiteSpace: 'pre-wrap' }}>{t.text}</p><p className="meta">Source: <a href={t.source_url}>{t.source_url}</a></p></div>
          ))}
        </>
      )}
    </article>
  );
}
