import './globals.css';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Mahmudur Rahman Digital Archive | মাহমুদুর রহমান ডিজিটাল আর্কাইভ',
  description: 'A source-verified research archive of writings, books, speeches, interviews and media appearances of Dr. Mahmudur Rahman (2007–present).',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            <span className="brand-bn">মাহমুদুর রহমান ডিজিটাল আর্কাইভ</span>
            <span className="brand-en">Mahmudur Rahman Digital Archive</span>
          </Link>
          <nav>
            <Link href="/">Search</Link>
            <Link href="/about">About</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/admin/login" className="btn secondary">Login</Link>
            <a href="/auth/google" className="btn">Register</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          Every record links to its original source. Only records verified and approved by the archive editor are shown.
        </footer>
      </body>
    </html>
  );
}
