'use client';
import { useState, type InputHTMLAttributes } from 'react';

/**
 * File box that shrinks photos in the browser before the form is sent (max 2000 px, JPEG).
 * Needed on Vercel, which refuses any upload over 4.5 MB. PDFs and files the browser
 * can't read (e.g. HEIC on some phones) are sent as they are, if small enough.
 */
const MAX_SEND = 4 * 1024 * 1024;

async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    if (blob && blob.size < file.size) return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    /* browser can't read it: send the original */
  }
  return file;
}

export function ShrinkPhotoInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'>) {
  const [note, setNote] = useState('');
  return (
    <>
      <input
        {...props}
        type="file"
        onChange={async (e) => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          setNote('');
          if (!file) return;
          const small = await shrink(file);
          if (small.size > MAX_SEND) {
            input.value = '';
            setNote('That file is too large (max 4 MB). Take the photo again at a lower size, or use a smaller PDF.');
            return;
          }
          if (small !== file) {
            const dt = new DataTransfer();
            dt.items.add(small);
            input.files = dt.files;
          }
        }}
      />
      {note && (
        <span role="alert" className="mt-1 block text-xs font-semibold text-red-600">
          {note}
        </span>
      )}
    </>
  );
}
