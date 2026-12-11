'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { checkPassword, startSession, endSession, requireAdmin, requireOwner } from '@/lib/auth';

export async function login(_: unknown, form: FormData) {
  if (!checkPassword(String(form.get('password') ?? ''))) return { error: 'Wrong password' };
  await startSession('owner');
  redirect('/admin');
}

export async function logout() {
  await endSession();
  redirect('/admin/login');
}

export async function setReview(form: FormData) {
  const user = await requireAdmin();
  const id = Number(form.get('id'));
  const status = String(form.get('status'));
  if (!['pending', 'approved', 'rejected'].includes(status)) throw new Error('bad status');
  await pool.query('UPDATE records SET review_status = $1, updated_at = now() WHERE id = $2', [status, id]);
  await pool.query('INSERT INTO verification_records (record_id, status, note, checked_by) VALUES ($1,$2,$3,$4)',
    [id, status, 'Review decision', user.email]);
  revalidatePath('/admin');
}

const FIELDS = ['record_type','title_original','title_en','language','published_date','date_precision','role','outlet',
  'programme','account_type','url_original','url_archive','publisher','isbn','edition','page_count','duration',
  'summary','verification_status','review_status'] as const;

// Sources textarea: one per line, "url | kind | evidence".
function parseSources(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [url, kind, ...ev] = l.split('|').map((s) => s.trim());
    return { url, kind: ['original', 'archive', 'catalog', 'secondary'].includes(kind) ? kind : 'original', evidence: ev.join(' | ') || null };
  });
}

export async function saveRecord(_: unknown, form: FormData) {
  const user = await requireAdmin();
  const id = Number(form.get('id')) || null;
  const vals = FIELDS.map((f) => {
    const v = String(form.get(f) ?? '').trim();
    if (!v) return null;
    return f === 'page_count' ? Number(v) || null : v;
  });
  const sources = parseSources(String(form.get('sources') ?? ''));
  if (!vals[1]) return { error: 'Original title is required.' };
  if (!sources.length || sources.some((s) => !/^https?:\/\//.test(s.url))) return { error: 'At least one valid source URL is required.' };
  const topics = String(form.get('topics') ?? '').split(',').map((t) => t.trim()).filter(Boolean);

  const c = await pool.connect();
  let recId = id;
  try {
    await c.query('BEGIN');
    if (id) {
      await c.query(`UPDATE records SET ${FIELDS.map((f, i) => `${f} = $${i + 1}`).join(', ')}, updated_at = now() WHERE id = $${FIELDS.length + 1}`, [...vals, id]);
      await c.query('DELETE FROM sources WHERE record_id = $1', [id]);
      await c.query('DELETE FROM record_topics WHERE record_id = $1', [id]);
    } else {
      const { rows } = await c.query(`INSERT INTO records (${FIELDS.join(',')}, added_by) VALUES (${FIELDS.map((_, i) => '$' + (i + 1)).join(',')}, $${FIELDS.length + 1}) RETURNING id`, [...vals, user.email]);
      recId = rows[0].id;
    }
    for (const s of sources) await c.query('INSERT INTO sources (record_id, url, source_kind, evidence) VALUES ($1,$2,$3,$4)', [recId, s.url, s.kind, s.evidence]);
    for (const t of topics) {
      const { rows } = await c.query('INSERT INTO topics (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id', [t]);
      await c.query('INSERT INTO record_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [recId, rows[0].id]);
    }
    const note = String(form.get('note') ?? '').trim();
    if (note) await c.query('INSERT INTO research_notes (record_id, note) VALUES ($1,$2)', [recId, note]);
    await c.query('INSERT INTO verification_records (record_id, status, note, checked_by) VALUES ($1,$2,$3,$4)',
      [recId, vals[FIELDS.indexOf('verification_status')] ?? 'unverified', id ? 'Edited' : 'Created', user.email]);
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK');
    const msg = e instanceof Error ? e.message : String(e);
    return { error: msg.includes('records_url_original_uq') ? 'A record with this original URL already exists.' : msg };
  } finally {
    c.release();
  }
  revalidatePath('/admin');
  redirect(`/admin/record/${recId}?saved=1`);
}

export async function deleteRecord(form: FormData) {
  await requireAdmin();
  await pool.query('DELETE FROM records WHERE id = $1', [Number(form.get('id'))]);
  redirect('/admin');
}

export async function setMemberStatus(form: FormData) {
  await requireOwner();
  const status = String(form.get('status'));
  if (!['approved', 'removed', 'pending'].includes(status)) throw new Error('bad status');
  await pool.query('UPDATE team_members SET status = $1, decided_at = now() WHERE id = $2', [status, Number(form.get('id'))]);
  revalidatePath('/admin/team');
}

export async function addMember(form: FormData) {
  await requireOwner();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email');
  await pool.query(
    `INSERT INTO team_members (email, status, decided_at) VALUES ($1, 'approved', now())
     ON CONFLICT (email) DO UPDATE SET status = 'approved', decided_at = now()`, [email]);
  revalidatePath('/admin/team');
}
