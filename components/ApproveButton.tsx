'use client';
import { useRef, useState } from 'react';
import { getApprovalData } from '@/app/admin/actions';
import { RecordForm, type TopicOption } from './RecordForm';

// Approve opens a popup with the full record form, so type, date and topics are checked before approval.
export function ApproveButton({ id, returnTo }: { id: number; returnTo: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<{ init: Record<string, string>; topics: TopicOption[] } | null>(null);
  const [error, setError] = useState(false);
  // Open the popup at once and load the form inside it, so a slow server never looks like a dead button.
  async function open() {
    setError(false);
    setData(null);
    ref.current?.showModal();
    try {
      setData(await getApprovalData(id));
    } catch {
      // Usually an old page after a new deploy, or an expired login.
      setError(true);
    }
  }
  return (
    <>
      <button type="button" onClick={open}>Approve</button>
      <dialog ref={ref} className="approve-dialog" onClose={() => setData(null)}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Check and approve #{id}</h2>
          <button type="button" className="secondary" onClick={() => ref.current?.close()}>Close</button>
        </div>
        {!data && !error && <p className="meta">লোড হচ্ছে… / Loading…</p>}
        {error && (
          <p className="notice">লোড হয়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন। / Could not load. Refresh the page and try again.{' '}
            <button type="button" onClick={() => location.reload()}>Refresh</button></p>
        )}
        {data && <RecordForm key={id} init={data.init} canReview topics={data.topics} approve returnTo={returnTo} />}
      </dialog>
    </>
  );
}
