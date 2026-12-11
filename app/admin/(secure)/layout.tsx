import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/auth';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="row">
          <Link href="/admin?status=pending">Pending</Link>
          <Link href="/admin?status=approved">Approved</Link>
          <Link href="/admin?status=rejected">Rejected</Link>
          <Link href="/admin/new">+ Add record</Link>
          {user.isOwner && <Link href="/admin/team">Team</Link>}
        </div>
        <div className="row">
          <span className="meta">{user.email}</span>
          <form action={logout}><button className="secondary">Log out</button></form>
        </div>
      </div>
      {children}
    </>
  );
}
