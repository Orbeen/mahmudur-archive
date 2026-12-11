'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { findLinkDup, findFileDup } from '@/lib/dup';
import { checkPassword, startSession, endSession, requireUser, can, canEditRecord, ownerEmail } from '@/lib/auth';

export async function login(_: unknown, form: FormData) {
  if (!checkPassword(String(form.get('password') ?? ''))) return { error: 'Wrong password' };
  await startSession('owner');
  redirect('/admin');
}

export async function logout() {
  await endSession();
  redirect('/admin/login');
}

// ---------- Records ----------

export async function setReview(form: FormData) {
  const user = await requireUser('editor');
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

type Upload = { url: string; name: string; size: number; sha256?: string };
const BLOB_URL = /^https:\/\/[a-z0-9]+\.(private|public)\.blob\.vercel-storage\.com\//;
function parseUploads(raw: FormDataEntryValue | null): Upload[] {
  if (!raw) return [];
  const list = JSON.parse(String(raw)) as Upload[];
  if (!Array.isArray(list) || list.some((u) => !BLOB_URL.test(u.url) || (u.sha256 && !/^[0-9a-f]{64}$/.test(u.sha256)))) throw new Error('Bad upload');
  return list;
}

async function fileDupError(uploads: Upload[]) {
  const d = await findFileDup(uploads.map((u) => u.sha256).filter((h): h is string => !!h));
  return d.length ? `"${d[0].filename}" is already uploaded on record #${d[0].record_id}.` : null;
}

export async function saveRecord(_: unknown, form: FormData) {
  const user = await requireUser();
  const id = Number(form.get('id')) || null;
  if (id) {
    const { rows } = await pool.query('SELECT added_by, review_status FROM records WHERE id = $1', [id]);
    if (!rows[0] || !canEditRecord(user, rows[0])) return { error: 'You cannot edit this record.' };
  }
  const vals = FIELDS.map((f) => {
    const v = String(form.get(f) ?? '').trim();
    if (!v) return null;
    return f === 'page_count' ? Number(v) || null : v;
  });
  // Only editors and admins can approve or reject.
  if (!can(user, 'editor')) vals[FIELDS.indexOf('review_status')] = 'pending';
  const sources = parseSources(String(form.get('sources') ?? ''));
  const uploads = parseUploads(form.get('uploads'));
  const { rows: had } = id ? await pool.query('SELECT 1 FROM attachments WHERE record_id = $1 LIMIT 1', [id]) : { rows: [] };
  if (!vals[1]) return { error: 'Original title is required.' };
  if (sources.some((s) => !/^https?:\/\//.test(s.url))) return { error: 'Every source line must start with a valid URL.' };
  const dup = await findLinkDup([String(form.get('url_original') ?? '').trim(), ...sources.filter((s) => s.kind === 'original').map((s) => s.url)], id ?? 0);
  if (dup) return { error: `This link is already in the archive: #${dup.id} ${dup.title_original}.`, dupId: dup.id };
  const fileDup = await fileDupError(uploads);
  if (fileDup) return { error: fileDup };
  if (!sources.length && !uploads.length && !had.length) return { error: 'Add at least one source URL or upload the document.' };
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
    for (const u of uploads) await c.query('INSERT INTO attachments (record_id, blob_url, filename, size_bytes, uploaded_by, sha256) VALUES ($1,$2,$3,$4,$5,$6)', [recId, u.url, u.name, u.size, user.email, u.sha256 ?? null]);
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

export async function addAttachments(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get('id'));
  const uploads = parseUploads(form.get('uploads'));
  const fileDup = await fileDupError(uploads);
  if (fileDup) throw new Error(fileDup);
  for (const u of uploads)
    await pool.query('INSERT INTO attachments (record_id, blob_url, filename, size_bytes, uploaded_by, sha256) VALUES ($1,$2,$3,$4,$5,$6)', [id, u.url, u.name, u.size, user.email, u.sha256 ?? null]);
  revalidatePath(`/admin/record/${id}`);
}

export async function deleteRecord(form: FormData) {
  await requireUser('editor');
  await pool.query('DELETE FROM records WHERE id = $1', [Number(form.get('id'))]);
  redirect('/admin');
}

// ---------- Tips and corrections ----------

export async function addTip(form: FormData) {
  const user = await requireUser();
  const url = String(form.get('url') ?? '').trim() || null;
  const note = String(form.get('note') ?? '').trim();
  if (!note || (url && !/^https?:\/\//.test(url))) throw new Error('Note is required; link must start with http');
  await pool.query('INSERT INTO tips (url, note, submitted_by) VALUES ($1,$2,$3)', [url, note, user.email]);
  redirect('/admin/tips?sent=1');
}

export async function setTipStatus(form: FormData) {
  const user = await requireUser('editor');
  const status = String(form.get('status'));
  if (!['open', 'done', 'dismissed'].includes(status)) throw new Error('bad status');
  await pool.query('UPDATE tips SET status = $1, decided_by = $2 WHERE id = $3', [status, user.email, Number(form.get('id'))]);
  revalidatePath('/admin/tips');
}

export async function addCorrection(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get('id'));
  const suggestion = String(form.get('suggestion') ?? '').trim();
  const evidence = String(form.get('evidence_url') ?? '').trim() || null;
  if (!suggestion || (evidence && !/^https?:\/\//.test(evidence))) throw new Error('Suggestion is required; link must start with http');
  await pool.query('INSERT INTO corrections (record_id, suggestion, evidence_url, submitted_by) VALUES ($1,$2,$3,$4)', [id, suggestion, evidence, user.email]);
  redirect(`/admin/record/${id}?suggested=1`);
}

export async function setCorrectionStatus(form: FormData) {
  const user = await requireUser('editor');
  const status = String(form.get('status'));
  if (!['accepted', 'rejected'].includes(status)) throw new Error('bad status');
  await pool.query('UPDATE corrections SET status = $1, decided_by = $2 WHERE id = $3', [status, user.email, Number(form.get('id'))]);
  revalidatePath('/admin');
}

// ---------- Team (admins only) ----------

const ROLES = ['admin', 'editor', 'member'];

export async function setMemberStatus(form: FormData) {
  await requireUser('admin');
  const status = String(form.get('status'));
  if (!['approved', 'removed', 'pending'].includes(status)) throw new Error('bad status');
  await pool.query('UPDATE team_members SET status = $1, decided_at = now() WHERE id = $2 AND email <> $3',
    [status, Number(form.get('id')), ownerEmail()]);
  revalidatePath('/admin/team');
}

export async function setMemberRole(form: FormData) {
  await requireUser('admin');
  const role = String(form.get('role'));
  if (!ROLES.includes(role)) throw new Error('bad role');
  await pool.query('UPDATE team_members SET role = $1 WHERE id = $2 AND email <> $3', [role, Number(form.get('id')), ownerEmail()]);
  revalidatePath('/admin/team');
}

export async function addMember(form: FormData) {
  await requireUser('admin');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const role = String(form.get('role') ?? 'member');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ROLES.includes(role)) throw new Error('Invalid email or role');
  await pool.query(
    `INSERT INTO team_members (email, status, role, decided_at) VALUES ($1, 'approved', $2, now())
     ON CONFLICT (email) DO UPDATE SET status = 'approved', role = $2, decided_at = now()`, [email, role]);
  revalidatePath('/admin/team');
}
