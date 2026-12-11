import { q } from '@/lib/db';
import { requireUser, ownerEmail } from '@/lib/auth';
import { setMemberStatus, setMemberRole, addMember } from '../../actions';

type Member = { id: number; email: string; name: string | null; status: string; role: string; created_at: Date };

function Btn({ id, status, label, cls }: { id: number; status: string; label: string; cls?: string }) {
  return (
    <form action={setMemberStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button className={cls}>{label}</button>
    </form>
  );
}

const RoleOptions = () => (<>
  <option value="member">Member</option><option value="editor">Editor</option><option value="admin">Admin</option>
</>);

export default async function Team() {
  await requireUser('admin');
  const owner = ownerEmail();
  const members = await q<Member>(
    "SELECT * FROM team_members ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC");
  return (
    <>
      <h1>Team</h1>
      <p className="meta">Member: search, add records, upload documents, send tips and corrections (their records stay Pending). Editor: all that, plus approve records. Admin: all that, plus manage the team.</p>
      <form action={addMember} className="row" style={{ margin: '12px 0' }}>
        <input type="email" name="email" placeholder="team.member@gmail.com" required style={{ maxWidth: 320 }} />
        <select name="role" defaultValue="member" style={{ maxWidth: 140 }}><RoleOptions /></select>
        <button>Add as approved</button>
      </form>
      <p className="meta">Added people log in with Google using this same email.</p>
      {!members.length && <p>No sign-ups yet.</p>}
      <ul className="results">
        {members.map((m) => (
          <li key={m.id} className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>{m.name ?? m.email}</strong> <span className={`badge ${m.status === 'removed' ? 'rejected' : m.status}`}>{m.status}</span>{' '}
              <span className="badge">{m.email === owner ? 'owner' : m.role}</span>
              <div className="meta">{m.email} · signed up {new Date(m.created_at).toISOString().slice(0, 10)}</div>
            </div>
            {m.email !== owner && (
              <div className="row">
                <form key={m.role} action={setMemberRole} className="row">
                  <input type="hidden" name="id" value={m.id} />
                  <select name="role" defaultValue={m.role} style={{ maxWidth: 120 }}><RoleOptions /></select>
                  <button className="secondary">Set role</button>
                </form>
                {m.status !== 'approved' && <Btn id={m.id} status="approved" label="Approve" />}
                {m.status !== 'removed' && <Btn id={m.id} status="removed" label="Remove" cls="danger" />}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
