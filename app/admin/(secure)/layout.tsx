import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/auth';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="row">
          <Link href="/admin?status=pending">Pending</Link>
          <Link href="/admin?status=approved">Approved</Link>
          <Link href="/admin?status=rejected">Rejected</Link>
          <Link href="/admin/new">+ Add record</Link>
        </div>
        <form action={logout}><button className="secondary">Log out</button></form>
      </div>
      {children}
    </>
  );
}
