'use client';
import { useRef, useState } from 'react';
import { getApprovalData } from '@/app/admin/actions';
import { RecordForm, type TopicOption } from './RecordForm';

// Approve opens a popup with the full record form, so type, date and topics are checked before approval.
export function ApproveButton({ id, returnTo }: { id: number; returnTo: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<{ init: Record<string, string>; topics: TopicOption[] } | null>(null);
  const [loading, setLoading] = useState(false);
  async function open() {
    setLoading(true);
    try {
      setData(await getApprovalData(id));
      ref.current?.showModal();
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <button type="button" onClick={open} disabled={loading}>{loading ? '…' : 'Approve'}</button>
      <dialog ref={ref} className="approve-dialog" onClose={() => setData(null)}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Check and approve #{id}</h2>
          <button type="button" className="secondary" onClick={() => ref.current?.close()}>Close</button>
        </div>
        {data && <RecordForm key={id} init={data.init} canReview topics={data.topics} approve returnTo={returnTo} />}
      </dialog>
    </>
  );
}
