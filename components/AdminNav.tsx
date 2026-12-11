'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

type Item = { href: string; label: string };

// Admin menu as tabs; the current page is highlighted.
export function AdminNav({ items }: { items: Item[] }) {
  const path = usePathname();
  const status = useSearchParams().get('status') ?? 'pending';
  const isActive = (href: string) => {
    const [p, qs] = href.split('?');
    if (p === '/admin') return path === '/admin' && new URLSearchParams(qs).get('status') === status;
    return path === p || path.startsWith(p + '/');
  };
  return (
    <nav className="admin-nav" aria-label="Admin">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={isActive(i.href) ? 'on' : undefined} aria-current={isActive(i.href) ? 'page' : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
