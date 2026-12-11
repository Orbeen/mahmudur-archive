'use client';
import { upload } from '@vercel/blob/client';

export type Uploaded = { url: string; name: string; size: number };

// Uploads the chosen files to the private Blob store and returns their URLs.
export async function uploadFiles(files: File[], onProgress?: (msg: string) => void): Promise<Uploaded[]> {
  const out: Uploaded[] = [];
  for (const [i, f] of files.entries()) {
    const blob = await upload(`records/${f.name}`, f, {
      access: 'private',
      handleUploadUrl: '/api/upload',
      multipart: f.size > 20 * 1024 * 1024,
      onUploadProgress: (p) => onProgress?.(`Uploading ${i + 1}/${files.length}: ${f.name} ${Math.round(p.percentage)}%`),
    });
    out.push({ url: blob.url, name: f.name, size: f.size });
  }
  return out;
}

export const FILE_ACCEPT = '.pdf,.doc,.docx,.epub,.txt,image/*';
