'use client';
import { useState } from 'react';
import { uploadFiles, FILE_ACCEPT } from './FileUpload';
import { addAttachments } from '@/app/admin/actions';

// Upload more documents (PDF, scans, books) to an existing record.
export function AttachForm({ id }: { id: number }) {
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setMsg('');
    try {
      const up = await uploadFiles(files, setMsg);
      const fd = new FormData();
      fd.set('id', String(id));
      fd.set('uploads', JSON.stringify(up));
      await addAttachments(fd);
      setFiles([]); setMsg('Uploaded.');
    } catch (e) {
      setMsg('Upload failed: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }
  return (
    <div className="row">
      <input type="file" multiple accept={FILE_ACCEPT} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} style={{ maxWidth: 320 }} />
      <button type="button" disabled={!files.length || busy} onClick={go}>Upload new version</button>
      {msg && <span className="meta">{msg}</span>}
    </div>
  );
}
