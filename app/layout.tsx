import './globals.css';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Noto_Serif_Bengali, Noto_Sans_Bengali } from 'next/font/google';

const serif = Noto_Serif_Bengali({ subsets: ['bengali', 'latin'], weight: ['400', '600', '700'], variable: '--font-serif', display: 'swap' });
const sans = Noto_Sans_Bengali({ subsets: ['bengali', 'latin'], weight: ['400', '600'], variable: '--font-sans', display: 'swap' });

export const metadata = {
  title: 'Mahmudur Rahman Digital Archive | মাহমুদুর রহমান ডিজিটাল আর্কাইভ',
  description: 'A source-verified research archive of writings, books, speeches, interviews and media appearances of Dr. Mahmudur Rahman (2007–present).',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-bn">মাহমুদুর রহমান আর্কাইভ</span>
            <span className="brand-en">Mahmudur Rahman Digital Archive</span>
          </Link>
          <form action="/" method="get" className="top-search" role="search">
            <input name="q" placeholder="আর্কাইভে খুঁজুন" aria-label="আর্কাইভে খুঁজুন" />
            <button type="submit">খুঁজুন</button>
          </form>
          <span className="top-links">
            <Link href="/admin/login">লগইন</Link>
            <a href="/auth/google">নিবন্ধন</a>
          </span>
        </header>
        <div className="wrap">
          <aside className="side">
            <nav aria-label="মেনু">
              <Link href="/">প্রধান পাতা</Link>
              <Link href="/?q=">সব রেকর্ড</Link>
              <Link href="/topics">বিষয়</Link>
              <Link href="/timeline">টাইমলাইন</Link>
              <Link href="/books">বই</Link>
              <Link href="/about">জীবনী</Link>
              <Link href="/stats">পরিসংখ্যান</Link>
              <h4>সহায়তা</h4>
              <Link href="/method">পদ্ধতি ও নীতি</Link>
              <Link href="/changes">পরিবর্তনের লগ</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </aside>
          <main>{children}</main>
        </div>
        <footer className="site-footer">
          Every record links to its original source. Only records verified and approved by the archive editor are shown.
          <div><Link href="/method">পদ্ধতি ও নীতি</Link> · <Link href="/changes">পরিবর্তনের লগ</Link> · <Link href="/privacy">Privacy</Link></div>
        </footer>
      </body>
    </html>
  );
}
