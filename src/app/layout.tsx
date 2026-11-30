import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Inter, Space_Grotesk, Syne } from 'next/font/google';
import { Providers } from '@/app/providers';
import { NetworkStatusIndicator } from '@/components/atoms/NetworkStatusIndicator';
import { PWAUpdater } from '@/components/atoms/PWAUpdater';
import { ThemeManager } from '@/components/atoms/ThemeManager';
import { SyncManagerInit } from '@/components/atoms/SyncManagerInit';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const syne = Syne({
  subsets: ['latin'],
  variable: '--font-syne',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Comet — The Speed of Light Comic Reader',
    template: '%s | Comet',
  },
  description:
    'Read your comic book collection offline. Supports .cbz and .cbr formats with seamless cloud sync.',
  keywords: ['comic reader', 'cbz', 'cbr', 'pwa', 'offline comic', 'manga reader'],
  authors: [{ name: 'Comet' }],
  creator: 'Comet',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
    shortcut: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Comet',
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    siteName: 'Comet',
    title: 'Comet — The Speed of Light Comic Reader',
    description: 'Read your comic book collection offline.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: '#0a0a0f',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // A nonce-based CSP requires every page to be rendered per-request so the
  // middleware-issued nonce can be applied to Next's inline hydration scripts.
  // Statically prerendered HTML is built without a request and therefore ships
  // nonce-less scripts that CSP blocks, so React never hydrates and every
  // framer-motion element stays stuck at its `initial` state (opacity: 0).
  // Reading request headers opts these routes into dynamic rendering.
  await headers();

  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${syne.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-comet-bg text-comet-text antialiased">
        <NetworkStatusIndicator />
        <PWAUpdater />
        <Providers>
          <ThemeManager />
          <SyncManagerInit />
          {children}
        </Providers>
      </body>
    </html>
  );
}
