'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { pool } from '@/lib/db';
import { findLinkDup, findFileDup } from '@/lib/dup';
import { loadRecordInit, allTopics } from '@/lib/recordInit';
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

// Data for the Approve popup in the review queue.
export async function getApprovalData(id: number) {
  await requireUser('editor');
  const [loaded, topics] = await Promise.all([loadRecordInit(id), allTopics()]);
  if (!loaded) throw new Error('Record not found');
  return { init: loaded.init, topics: topics.map((t) => ({ id: t.id, name: t.name })) };
}

export async function setReview(form: FormData) {
  const user = await requireUser('editor');
  const id = Number(form.get('id'));
  const status = String(form.get('status'));
  if (!['pending', 'approved', 'rejected'].includes(status)) throw new Error('bad status');
  if (status === 'approved') {
    const { rows } = await pool.query(`SELECT published_date IS NOT NULL AS dated,
      EXISTS (SELECT 1 FROM record_topics WHERE record_id = $1) AS tagged FROM records WHERE id = $1`, [id]);
    if (!rows[0]?.dated || !rows[0]?.tagged) redirect(`/admin/record/${id}?needs=1`);
  }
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
  const topics = form.getAll('topic').map((t) => String(t).trim().normalize('NFC')).filter(Boolean);
  // Approving needs what the public pages sort by: type, date and at least one topic.
  if (vals[FIELDS.indexOf('review_status')] === 'approved') {
    const missing = [!vals[0] && 'type', !vals[FIELDS.indexOf('published_date')] && 'published date', !topics.length && 'at least one topic'].filter(Boolean);
    if (missing.length) return { error: `To approve, fill in: ${missing.join(', ')}.` };
  }
  // Topics are a controlled list (admins add new ones at /admin/topics).
  const { rows: known } = await pool.query<{ id: number; name: string }>('SELECT id, name FROM topics WHERE name = ANY($1)', [topics]);
  const unknown = topics.filter((t) => !known.some((k) => k.name === t));
  if (unknown.length) return { error: `Unknown topic: ${unknown.join(', ')}. Use a name from the topic list (/admin/topics).` };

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
    for (const t of known) await c.query('INSERT INTO record_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [recId, t.id]);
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
  const back = String(form.get('return_to') ?? '');
  redirect(back.startsWith('/admin') && !back.startsWith('//') ? back : `/admin/record/${recId}?saved=1`);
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

// ---------- Topics (controlled list; admins add) ----------

export async function addTopic(form: FormData) {
  await requireUser('admin');
  const name = String(form.get('name') ?? '').trim().normalize('NFC');
  const name_en = String(form.get('name_en') ?? '').trim() || null;
  const slug = String(form.get('slug') ?? '').trim().toLowerCase();
  const kind = String(form.get('kind'));
  if (!name || !/^[a-z0-9-]+$/.test(slug) || !['topic', 'person', 'org'].includes(kind)) throw new Error('Name, slug (a-z, 0-9, -) and kind are required');
  await pool.query('INSERT INTO topics (name, name_en, slug, kind) VALUES ($1,$2,$3,$4)', [name, name_en, slug, kind]);
  revalidatePath('/admin/topics');
}

// ---------- Statements (exact quotes) ----------

const PUB = ['verified', 'partially_verified'];

export async function addStatement(form: FormData) {
  const user = await requireUser();
  const recordId = Number(form.get('record_id'));
  const quote = String(form.get('quote') ?? '').trim().normalize('NFC');
  const locator = String(form.get('locator') ?? '').trim() || null;
  const context = String(form.get('context') ?? '').trim().normalize('NFC') || null;
  const topicIds = form.getAll('topic_id').map(Number).filter(Number.isInteger);
  if (!quote) throw new Error('Quote is required');
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows } = await c.query(`INSERT INTO statements (record_id, quote, locator, context, added_by) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (record_id, md5(quote)) DO NOTHING RETURNING id`, [recordId, quote, locator, context, user.email]);
    if (rows[0]) for (const t of topicIds) await c.query('INSERT INTO statement_topics VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, t]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  revalidatePath(`/admin/record/${recordId}`);
}

// Editors approve as verified / partially verified, or reject.
export async function setStatementReview(form: FormData) {
  await requireUser('editor');
  const id = Number(form.get('id'));
  const decision = String(form.get('decision'));
  if (PUB.includes(decision)) await pool.query(`UPDATE statements SET review_status = 'approved', verification_status = $1, updated_at = now() WHERE id = $2`, [decision, id]);
  else if (decision === 'rejected' || decision === 'pending') await pool.query('UPDATE statements SET review_status = $1, updated_at = now() WHERE id = $2', [decision, id]);
  else throw new Error('bad decision');
  revalidatePath('/admin/statements');
}

export async function deleteStatement(form: FormData) {
  await requireUser('editor');
  await pool.query('DELETE FROM statements WHERE id = $1', [Number(form.get('id'))]);
  revalidatePath('/admin/statements');
}

// ---------- Timeline ----------

export async function addTimelineEvent(form: FormData) {
  const user = await requireUser();
  const date = String(form.get('event_date') ?? '');
  const precision = String(form.get('date_precision') ?? 'day');
  const title = String(form.get('title') ?? '').trim().normalize('NFC');
  const description = String(form.get('description') ?? '').trim().normalize('NFC') || null;
  const category = String(form.get('category') ?? 'career');
  const sources = String(form.get('sources') ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [url, ...ev] = l.split('|').map((x) => x.trim());
    return { url, evidence: ev.join(' | ') || null };
  });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title || !['day', 'month', 'year'].includes(precision)) throw new Error('Date and title are required');
  if (!sources.length || sources.some((s) => !/^https?:\/\//.test(s.url))) throw new Error('At least one source URL is required');
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows } = await c.query(`INSERT INTO timeline_events (event_date, date_precision, title, description, category, added_by)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [date, precision, title, description, category, user.email]);
    for (const s of sources) await c.query('INSERT INTO timeline_sources (event_id, url, evidence) VALUES ($1,$2,$3)', [rows[0].id, s.url, s.evidence]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  revalidatePath('/admin/timeline');
}

export async function setTimelineReview(form: FormData) {
  await requireUser('editor');
  const id = Number(form.get('id'));
  const decision = String(form.get('decision'));
  if (PUB.includes(decision)) await pool.query(`UPDATE timeline_events SET review_status = 'approved', verification_status = $1, updated_at = now() WHERE id = $2`, [decision, id]);
  else if (decision === 'rejected' || decision === 'pending') await pool.query('UPDATE timeline_events SET review_status = $1, updated_at = now() WHERE id = $2', [decision, id]);
  else throw new Error('bad decision');
  revalidatePath('/admin/timeline');
}

export async function deleteTimelineEvent(form: FormData) {
  await requireUser('editor');
  await pool.query('DELETE FROM timeline_events WHERE id = $1', [Number(form.get('id'))]);
  revalidatePath('/admin/timeline');
}

// ---------- Wayback Machine ----------

// Asks the Internet Archive to save the original URL, then stores the snapshot link as an archive source.
export async function saveToWayback(form: FormData) {
  const user = await requireUser('editor');
  const id = Number(form.get('id'));
  const { rows } = await pool.query<{ url_original: string | null; url_archive: string | null }>('SELECT url_original, url_archive FROM records WHERE id = $1', [id]);
  const url = rows[0]?.url_original;
  if (!url || !/^https?:\/\//.test(url)) redirect(`/admin/record/${id}?wb=nourl`);
  let snap = '';
  try {
    const res = await fetch(`https://web.archive.org/save/${url}`, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
    const loc = res.headers.get('content-location');
    snap = res.url.includes('/web/') ? res.url : loc ? `https://web.archive.org${loc}` : '';
  } catch { /* fall back to the availability API below */ }
  // Anonymous saves often return a "saving…" page instead of a redirect, so fall back to the
  // official availability API, which returns the newest existing snapshot.
  if (!/^https:\/\/web\.archive\.org\/web\/\d+/.test(snap)) {
    try {
      const a = await fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(20000) });
      const j = await a.json() as { archived_snapshots?: { closest?: { available?: boolean; url?: string } } };
      const c = j.archived_snapshots?.closest;
      if (c?.available && c.url) snap = c.url.replace(/^http:/, 'https:');
    } catch { /* handled below */ }
  }
  if (!/^https:\/\/web\.archive\.org\/web\/\d+/.test(snap)) redirect(`/admin/record/${id}?wb=fail`);
  await pool.query('UPDATE records SET url_archive = COALESCE(url_archive, $1), updated_at = now() WHERE id = $2', [snap, id]);
  await pool.query(`INSERT INTO sources (record_id, url, source_kind, evidence) VALUES ($1,$2,'archive','Wayback Machine snapshot')`, [id, snap]);
  await pool.query('INSERT INTO verification_records (record_id, status, note, checked_by) VALUES ($1,$2,$3,$4)', [id, 'archived', 'Wayback snapshot saved', user.email]);
  redirect(`/admin/record/${id}?wb=ok`);
}
