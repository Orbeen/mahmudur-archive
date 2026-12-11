'use client';
import { upload } from '@vercel/blob/client';

export type Uploaded = { url: string; name: string; size: number; sha256: string };

async function sha256(f: File) {
  const buf = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Refuses files whose exact content is already in the archive, then uploads the rest to the private Blob store.
export async function uploadFiles(files: File[], onProgress?: (msg: string) => void): Promise<Uploaded[]> {
  onProgress?.('Checking files for duplicates…');
  const hashes = await Promise.all(files.map(sha256));
  if (new Set(hashes).size < hashes.length) throw new Error('The same file was chosen twice.');
  const res = await fetch('/api/similar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hashes }) });
  const { files: dups } = (await res.json()) as { files: { filename: string; record_id: number; title_original: string }[] };
  if (dups?.length) throw new Error(dups.map((d) => `"${d.filename}" is already uploaded on record #${d.record_id} (${d.title_original})`).join('; '));
  const out: Uploaded[] = [];
  for (const [i, f] of files.entries()) {
    const blob = await upload(`records/${f.name}`, f, {
      access: 'private',
      handleUploadUrl: '/api/upload',
      multipart: f.size > 20 * 1024 * 1024,
      onUploadProgress: (p) => onProgress?.(`Uploading ${i + 1}/${files.length}: ${f.name} ${Math.round(p.percentage)}%`),
    });
    out.push({ url: blob.url, name: f.name, size: f.size, sha256: hashes[i] });
  }
  return out;
}

export const FILE_ACCEPT = '.pdf,.doc,.docx,.epub,.txt,image/*';
