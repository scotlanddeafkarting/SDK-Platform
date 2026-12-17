import type { MetadataRoute } from 'next';

/** Makes the website installable as "SDK" on phones (needed for push notifications on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/portal',
    name: 'Scotland Deaf Karting',
    short_name: 'SDK',
    description: 'Scotland Deaf Karting — Member Portal. Drive • Communicate • Belong.',
    start_url: '/portal',
    scope: '/',
    display: 'standalone',
    background_color: '#0B1628',
    theme_color: '#0B1628',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
