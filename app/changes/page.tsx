import Link from 'next/link';
import { q, PUBLIC_WHERE } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'পরিবর্তনের লগ | Change log — Mahmudur Rahman Digital Archive' };

type Row = { record_id: number; title_original: string; status: string; note: string | null; checked_at: Date };

// Public history of changes to published records. Editor names and emails are not shown.
const LABEL = (r: Row) =>
  r.note === 'Created' ? 'যোগ করা হয়েছে' : r.note === 'Edited' ? 'সম্পাদনা' : r.status === 'approved' ? 'অনুমোদিত' :
  r.status === 'rejected' ? 'বাতিল' : r.status === 'pending' ? 'পর্যালোচনায় ফেরত' : r.status === 'archived' ? 'ওয়েব আর্কাইভে কপি সংরক্ষিত' : r.status;

export default async function Changes() {
  const rows = await q<Row>(`SELECT v.record_id, r.title_original, v.status, v.note, v.checked_at
    FROM verification_records v JOIN records r ON r.id = v.record_id
    WHERE ${PUBLIC_WHERE.replace(/review_status|verification_status/g, (m) => 'r.' + m)}
    ORDER BY v.checked_at DESC, v.id DESC LIMIT 200`);
  return (
    <>
      <h1>পরিবর্তনের লগ <span className="sub">Change log</span></h1>
      <p className="notice">প্রকাশিত রেকর্ডে কখন কী পরিবর্তন হয়েছে তার তালিকা (সর্বশেষ ২০০টি)। ভুল সংশোধনের নিয়ম: <Link href="/method">পদ্ধতি</Link>।</p>
      {!rows.length && <p className="meta">এখনো কোনো পরিবর্তন নেই।</p>}
      <table className="admin">
        <thead><tr><th>তারিখ</th><th>রেকর্ড</th><th>পরিবর্তন</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>
            <td className="meta">{new Date(r.checked_at).toISOString().slice(0, 10)}</td>
            <td><Link href={`/record/${r.record_id}`}>{r.title_original}</Link></td>
            <td>{LABEL(r)}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}
