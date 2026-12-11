import type { ReactNode } from 'react';
import { requireUser, can } from '@/lib/auth';
import { logout } from '../actions';
import { AdminNav } from '@/components/AdminNav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="admin-wide">
      <div className="row admin-tabs" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <AdminNav items={[
          { href: '/admin?status=pending', label: 'Pending' },
          { href: '/admin?status=approved', label: 'Approved' },
          { href: '/admin?status=rejected', label: 'Rejected' },
          { href: '/admin/new', label: '+ Add record' },
          { href: '/admin/statements', label: 'Statements' },
          { href: '/admin/timeline', label: 'Timeline' },
          { href: '/admin/topics', label: 'Topics' },
          { href: '/admin/tips', label: 'Tips' },
          ...(can(user, 'editor') ? [{ href: '/admin/corrections', label: 'Corrections' }] : []),
          ...(can(user, 'admin') ? [{ href: '/admin/team', label: 'Team' }] : []),
        ]} />
        <div className="row">
          <span className="meta">{user.email} · {user.role}</span>
          <form action={logout}><button className="secondary">Log out</button></form>
        </div>
      </div>
      {children}
    </div>
  );
}
