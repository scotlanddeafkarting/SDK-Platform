import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Scotland Deaf Karting (SDK)', template: '%s · Scotland Deaf Karting' },
  description: 'Scotland Deaf Karting — an independent Deaf-led karting organisation. Drive • Communicate • Belong.',
  icons: { icon: '/brand/sdk-logo-thumb.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'SDK', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#0B1628' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions add attributes to <html> (e.g. crxlauncher). Only affects this one tag.
    <html lang="en-GB" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
