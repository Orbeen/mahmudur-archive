import Link from 'next/link';
import { q, PUBLIC_WHERE, PUBLIC_STATUSES, type RecordRow } from '@/lib/db';
import { VERIFICATION_LABELS, formatDate } from '@/lib/labels';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'বই | Books — Mahmudur Rahman Digital Archive' };

type Book = RecordRow & { quotes: number };

export default async function Books() {
  const books = await q<Book>(`SELECT r.*, (SELECT count(*)::int FROM statements s WHERE s.record_id = r.id
      AND s.review_status = 'approved' AND s.verification_status IN ${PUBLIC_STATUSES}) quotes
    FROM records r WHERE ${PUBLIC_WHERE} AND record_type IN ('book','book_chapter')
    ORDER BY published_date DESC NULLS LAST, title_original`);
  return (
    <>
      <h1>বই <span className="sub">Books</span></h1>
      <p className="notice">সারাংশ শুধু উল্লেখ করা সূত্রে যা লেখা আছে তা থেকে নেওয়া। সারাংশ না থাকলে বইয়ের পাতায় সূত্রের লিংক দেখুন।</p>
      <p className="meta">মোট {books.length.toLocaleString('bn-BD')}টি যাচাই করা বই।</p>
      {!books.length && <p className="meta">এখনো কোনো যাচাই করা বই প্রকাশ হয়নি।</p>}
      <div className="book-grid">
        {books.map((b) => (
          <article key={b.id} className="book-card">
            <h3><Link href={`/record/${b.id}`}>{b.title_original}</Link></h3>
            {b.title_en && <div className="meta">{b.title_en} <span className="tr-label">অনুবাদ · translation</span></div>}
            <div className="meta">
              {[b.publisher || b.outlet, b.published_date ? formatDate(b.published_date, b.date_precision) : null, b.edition, b.page_count ? `${b.page_count} পৃষ্ঠা` : null, b.isbn ? `ISBN ${b.isbn}` : null].filter(Boolean).join(' · ')}
            </div>
            <span className={`badge ${b.verification_status}`}>{VERIFICATION_LABELS[b.verification_status]}</span>
            {b.summary && <p>{b.summary}</p>}
            {b.quotes > 0 && <div className="meta">{b.quotes.toLocaleString('bn-BD')}টি উক্তি</div>}
          </article>
        ))}
      </div>
    </>
  );
}
