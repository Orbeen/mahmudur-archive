import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireUser, can } from '@/lib/auth';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="admin-wide">
      <div className="row admin-tabs" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="row">
          <Link href="/admin?status=pending">Pending</Link>
          <Link href="/admin?status=approved">Approved</Link>
          <Link href="/admin?status=rejected">Rejected</Link>
          <Link href="/admin/new">+ Add record</Link>
          <Link href="/admin/statements">Statements</Link>
          <Link href="/admin/timeline">Timeline</Link>
          <Link href="/admin/topics">Topics</Link>
          <Link href="/admin/tips">Tips</Link>
          {can(user, 'editor') && <Link href="/admin/corrections">Corrections</Link>}
          {can(user, 'admin') && <Link href="/admin/team">Team</Link>}
        </div>
        <div className="row">
          <span className="meta">{user.email} · {user.role}</span>
          <form action={logout}><button className="secondary">Log out</button></form>
        </div>
      </div>
      {children}
    </div>
  );
}
