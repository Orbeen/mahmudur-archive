import Link from 'next/link';
import { q, type RecordRow, type Topic } from '@/lib/db';
import { TYPE_LABELS, VERIFICATION_LABELS, LANG_LABELS, formatDate } from '@/lib/labels';

type Source = { id: number; url: string; source_kind: string; evidence: string | null; accessed_at: Date };

export async function RecordDetails({ record: r, topics = [] }: { record: RecordRow; topics?: Topic[] }) {
  const [sources, transcripts] = await Promise.all([
    q<Source>('SELECT * FROM sources WHERE record_id = $1 ORDER BY id', [r.id]),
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
    ['English title', r.title_en && <>{r.title_en} <span className="tr-label">অনুবাদ · translation</span></>],
    ['Original link', r.url_original && <a href={r.url_original} target="_blank" rel="noopener noreferrer">{host(r.url_original)} ↗</a>],
    ['Archived copy', r.url_archive && <a href={r.url_archive} target="_blank" rel="noopener noreferrer">Wayback ↗</a>],
    ['Topics', topics.length ? topics.map((t, i) => <span key={t.id}>{i ? ', ' : ''}<Link href={`/topic/${t.slug}`}>{t.name}</Link></span>) : null],
  ];
  return (
    <article>
      <h1>{r.title_original}</h1>
      <p className="sub-line">
        {[TYPE_LABELS[r.record_type], r.outlet ?? r.publisher].filter(Boolean).join(' · ')}{' '}
        <span className={`badge ${r.verification_status}`}>{VERIFICATION_LABELS[r.verification_status]}</span>
      </p>
      <table className="infobox">
        <caption>রেকর্ডের তথ্য</caption>
        <tbody>
          {fields.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
            <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>
          ))}
        </tbody>
      </table>
      {r.summary ? <p>{r.summary}</p> : <p className="meta">সারাংশ নেই। পুরো লেখা পড়তে মূল সূত্রের লিংকে যান।</p>}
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

function host(u: string) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}
