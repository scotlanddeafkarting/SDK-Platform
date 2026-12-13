'use client';
import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { deleteAnnouncement } from './actions';

export function DeleteAnnouncementButton({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-red-300 px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
      </button>
      <ConfirmDialog
        open={open}
        pending={pending}
        title="Delete this announcement?"
        message={<>“{title}” will be removed from the website, the Member Portal and Discord. This cannot be undone.</>}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const fd = new FormData();
            fd.set('id', id);
            await deleteAnnouncement(fd);
          })
        }
      />
    </>
  );
}
