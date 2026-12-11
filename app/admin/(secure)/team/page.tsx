import { q } from '@/lib/db';
import { requireOwner } from '@/lib/auth';
import { setMemberStatus, addMember } from '../../actions';

type Member = { id: number; email: string; name: string | null; status: string; created_at: Date };

function Btn({ id, status, label, cls }: { id: number; status: string; label: string; cls?: string }) {
  return (
    <form action={setMemberStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className={cls}>{label}</button>
    </form>
  );
}

export default async function Team() {
  await requireOwner();
  const members = await q<Member>(
    "SELECT * FROM team_members ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC");
  return (
    <>
      <h1>Team</h1>
      <p className="meta">Team members sign up with Google at /admin/login. Approved members can add, edit and approve records.</p>
      <form action={addMember} className="row" style={{ margin: '12px 0' }}>
        <input type="email" name="email" placeholder="team.member@gmail.com" required style={{ maxWidth: 320 }} />
        <button>Add as approved member</button>
      </form>
      <p className="meta">Added people log in with Google using this same email.</p>
      {!members.length && <p>No sign-ups yet.</p>}
      <ul className="results">
        {members.map((m) => (
          <li key={m.id} className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{m.name ?? m.email}</strong> <span className={`badge ${m.status === 'removed' ? 'rejected' : m.status}`}>{m.status}</span>
              <div className="meta">{m.email} · signed up {new Date(m.created_at).toISOString().slice(0, 10)}</div>
            </div>
            <div className="row">
              {m.status !== 'approved' && <Btn id={m.id} status="approved" label="Approve" />}
              {m.status !== 'removed' && <Btn id={m.id} status="removed" label="Remove" cls="danger" />}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
