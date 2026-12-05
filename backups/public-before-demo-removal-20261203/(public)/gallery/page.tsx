import { ImageIcon } from 'lucide-react';
import { PageHero } from '@/components/ui';

export const metadata = { title: 'Gallery' };

export default function GalleryPage() {
  return (
    <>
      <PageHero eyebrow="Gallery" title="On and off the track" intro="Photos from SDK events will appear here, with consent from everyone shown." />
      <section className="mx-auto grid max-w-7xl gap-4 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl bg-gradient-to-br from-navy to-saltire-dark text-white/70">
            <ImageIcon className="h-10 w-10" aria-hidden="true" />
            <span className="mt-2 text-sm">Photo coming soon</span>
          </div>
        ))}
      </section>
    </>
  );
}
