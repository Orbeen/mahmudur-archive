'use client';
import { useActionState, useState, startTransition } from 'react';
import { saveRecord } from '@/app/admin/actions';
import { uploadFiles, FILE_ACCEPT } from './FileUpload';
import { useSimilar, SimilarList } from './SimilarRecords';
import { TYPE_LABELS, VERIFICATION_LABELS } from '@/lib/labels';

export type TopicOption = { id: number; name: string };

type Init = Record<string, string | number | null | undefined>;

// approve: used in the Approve popup. Saves the edits and approves in one step, then returns to returnTo.
export function RecordForm({ init = {}, canReview = false, topics = [], approve = false, returnTo }:
  { init?: Init; canReview?: boolean; topics?: TopicOption[]; approve?: boolean; returnTo?: string }) {
  const [state, dispatch, pending] = useActionState(saveRecord, null);
  const [progress, setProgress] = useState('');
  const [uploadError, setUploadError] = useState('');
  const { recs, onFormInput } = useSimilar(Number(init.id) || 0);
  async function action(fd: FormData) {
    setUploadError('');
    const files = (fd.getAll('files') as File[]).filter((f) => f.size > 0);
    fd.delete('files');
    try {
      if (files.length) fd.set('uploads', JSON.stringify(await uploadFiles(files, setProgress)));
    } catch (e) {
      setUploadError(`Upload failed: ${(e as Error).message}`);
      return;
    } finally {
      setProgress('');
    }
    startTransition(() => dispatch(fd));
  }
  const v = (k: string) => (init[k] ?? '') as string;
  const text = (name: string, label: string, type = 'text') => (
    <div><label>{label}</label><input name={name} type={type} defaultValue={v(name)} /></div>
  );
  return (
    // onSubmit (not action=) so React does not clear the fields when the server returns an error.
    <form onSubmit={(e) => { e.preventDefault(); action(new FormData(e.currentTarget)); }} className="search" onInput={(e) => onFormInput(e.currentTarget)}>
      {init.id && <input type="hidden" name="id" value={String(init.id)} />}
      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
      {approve && <p className="meta">Required to approve: type, published date and at least one topic (*).</p>}
      <div className="grid2">
        <div><label>Type *</label>
          <select name="record_type" defaultValue={v('record_type') || 'newspaper_column'}>
            {Object.entries(TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></div>
        <div><label>Verification</label>
          <select name="verification_status" defaultValue={v('verification_status') || 'unverified'}>
            {Object.entries(VERIFICATION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></div>
        {approve ? <input type="hidden" name="review_status" value="approved" /> : canReview ? (
          <div><label>Review</label>
            <select name="review_status" defaultValue={v('review_status') || 'pending'}>
              <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
            </select></div>
        ) : (
          <div><label>Review</label><p className="meta">Pending until an editor approves.</p></div>
        )}
      </div>
      <div><label>Original title * (exactly as published)</label><input name="title_original" defaultValue={v('title_original')} required /></div>
      <SimilarList recs={recs} />
      <div className="grid2">
        {text('title_en', 'English title (translation)')}
        <div><label>Language</label><select name="language" defaultValue={v('language')}><option value="">—</option><option value="bn">Bangla</option><option value="en">English</option></select></div>
        <div><label>Published date{approve ? ' *' : ''} (only if on source)</label>
          <input name="published_date" type="date" defaultValue={v('published_date')} required={approve} /></div>
        <div><label>Date precision</label><select name="date_precision" defaultValue={v('date_precision') || 'unknown'}>
          {['day', 'month', 'year', 'unknown'].map((p) => <option key={p}>{p}</option>)}</select></div>
        {text('role', 'Role (author, speaker, guest…)')}
        {text('outlet', 'Outlet (newspaper, channel, publisher, platform)')}
        {text('programme', 'Programme / column name')}
        <div><label>Account type (social/YouTube)</label><select name="account_type" defaultValue={v('account_type')}>
          <option value="">—</option><option value="personal">Personal</option><option value="official_org">Official organisation</option><option value="third_party">Third party</option></select></div>
        {text('url_original', 'Original URL')}
        {text('url_archive', 'Archived URL')}
        {text('publisher', 'Publisher')}
        {text('isbn', 'ISBN')}
        {text('edition', 'Edition')}
        {text('page_count', 'Page count', 'number')}
        {text('duration', 'Duration')}
      </div>
      <fieldset className="row topics-pick">
        <legend className="meta">Topics{approve ? ' * (at least one)' : ''} — list managed at /admin/topics</legend>
        {topics.map((t) => (
          <label key={t.id} className="row"><input type="checkbox" name="topic" value={t.name}
            defaultChecked={v('topics').split('\n').includes(t.name)} /> {t.name}</label>
        ))}
      </fieldset>
      <div><label>Summary (only facts stated on the source)</label><textarea name="summary" defaultValue={v('summary')} /></div>
      <div><label>Sources — one per line: url | original/archive/catalog/secondary | evidence</label>
        <textarea name="sources" defaultValue={v('sources')} /></div>
      <div><label>Upload document (PDF, scan, Word, book). Needed if the item is not on the web. Only the team can see files.</label>
        <input type="file" name="files" multiple accept={FILE_ACCEPT} /></div>
      <div><label>Research note (added to history)</label><textarea name="note" /></div>
      {progress && <p className="meta">{progress}</p>}
      <SimilarList recs={recs} />
      {(uploadError || state?.error) && <p style={{ color: '#a3261b' }}>{uploadError || state?.error}
        {state?.dupId && <> <a href={`/admin/record/${state.dupId}`}>Open record #{state.dupId}</a></>}</p>}
      <button disabled={pending || !!progress}>{approve ? 'Save & Approve' : 'Save'}</button>
    </form>
  );
}
