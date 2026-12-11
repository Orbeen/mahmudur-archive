import Link from 'next/link';
import { q, PUBLIC_WHERE, STATEMENT_PUBLIC, TIMELINE_PUBLIC } from '@/lib/db';
import { TYPE_LABELS, LANG_LABELS } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'পরিসংখ্যান | Statistics — Mahmudur Rahman Digital Archive' };

type KV = { k: string | null; n: number };

function Bars({ rows, label, href }: { rows: KV[]; label?: (k: string) => string; href?: (k: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <table className="bars"><tbody>
      {rows.map((r) => (
        <tr key={r.k ?? '-'}>
          <th>{r.k ? (href ? <Link href={href(r.k)}>{label ? label(r.k) : r.k}</Link> : label ? label(r.k) : r.k) : '—'}</th>
          <td><span className="bar" style={{ width: `${(r.n / max) * 100}%` }} /></td>
          <td className="n">{r.n}</td>
        </tr>
      ))}
    </tbody></table>
  );
}

export default async function Stats() {
  const [[tot], byType, byYearRaw, byOutlet, byLang, [st], [ev]] = await Promise.all([
    q<{ n: number }>(`SELECT count(*)::int n FROM records WHERE ${PUBLIC_WHERE}`),
    q<KV>(`SELECT record_type k, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} GROUP BY 1 ORDER BY 2 DESC`),
    q<KV>(`SELECT EXTRACT(YEAR FROM published_date)::int::text k, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} AND published_date IS NOT NULL GROUP BY 1 ORDER BY 1`),
    q<KV>(`SELECT outlet k, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} GROUP BY 1 ORDER BY 2 DESC LIMIT 15`),
    q<KV>(`SELECT language k, count(*)::int n FROM records WHERE ${PUBLIC_WHERE} GROUP BY 1 ORDER BY 2 DESC`),
    q<{ n: number }>(`SELECT count(*)::int n FROM statements s JOIN records r ON r.id = s.record_id WHERE ${STATEMENT_PUBLIC}`),
    q<{ n: number }>(`SELECT count(*)::int n FROM timeline_events WHERE ${TIMELINE_PUBLIC}`),
  ]);
  // Show every year between the first and last, so empty years (gaps in the collection) are visible.
  const ys = byYearRaw.map((r) => Number(r.k));
  const byYear: KV[] = ys.length ? Array.from({ length: Math.max(...ys) - Math.min(...ys) + 1 }, (_, i) => {
    const y = String(Math.min(...ys) + i);
    return { k: y, n: byYearRaw.find((r) => r.k === y)?.n ?? 0 };
  }) : [];
  const gaps = byYear.filter((r) => r.n === 0).map((r) => r.k);
  const n = (t: string) => byType.find((r) => r.k === t)?.n ?? 0;
  return (
    <>
      <h1>পরিসংখ্যান <span className="sub">Statistics</span></h1>
      <p className="notice">সংখ্যাগুলো শুধু আর্কাইভে প্রকাশিত (অনুমোদিত ও যাচাই করা) রেকর্ডের। এগুলো তাঁর মোট লেখা বা বক্তব্যের সংখ্যা নয়; সংগ্রহ বাড়লে বদলাবে।</p>
      <div className="stat-tiles">
        <div><b>{tot.n}</b><span>মোট রেকর্ড</span></div>
        <div><b>{n('newspaper_column') + n('newspaper_article') + n('editorial')}</b><span>প্রবন্ধ ও কলাম</span></div>
        <div><b>{n('book')}</b><span>বই</span></div>
        <div><b>{n('youtube_video') + n('talk_show') + n('tv_appearance') + n('interview')}</b><span>ভিডিও ও সাক্ষাৎকার</span></div>
        <div><b>{st.n}</b><span>যাচাই করা উক্তি</span></div>
        <div><b>{ev.n}</b><span>টাইমলাইন ঘটনা</span></div>
      </div>
      <h2>ধরন অনুযায়ী</h2>
      <Bars rows={byType} label={(k) => TYPE_LABELS[k] ?? k} href={(k) => `/?type=${k}`} />
      <h2>বছর অনুযায়ী</h2>
      {gaps.length > 0 && <p className="meta">যেসব বছরের কোনো রেকর্ড এখনো নেই: {gaps.join(', ')}</p>}
      <Bars rows={byYear} href={(k) => `/?year=${k}`} />
      <h2>প্রকাশমাধ্যম অনুযায়ী (শীর্ষ ১৫)</h2>
      <Bars rows={byOutlet} />
      <h2>ভাষা অনুযায়ী</h2>
      <Bars rows={byLang} label={(k) => LANG_LABELS[k] ?? k} />
    </>
  );
}
