import type { Metadata, Viewport } from 'next';
import './idlix-core.css';
import './idlix-player.css';
import './apple-tv.css';
import './cinex-theme.css';
import { AppProvider } from '@/context/AppContext';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

export const metadata: Metadata = {
  title: 'IMovie: Watch Free Movies, Series, Anime & Film Indonesia Sub Indo',
  description:
    'Streaming film bioskop, serial TV, anime, K-Drama, dan film Indonesia full movie dengan Subtitle Bahasa Indonesia.',
  icons: {
    icon: [
      { url: '/favicon.svg?v=2', type: 'image/svg+xml' },
      { url: '/favicon-64.png?v=2', sizes: '64x64', type: 'image/png' }
    ],
    shortcut: '/favicon-64.png?v=2',
    apple: '/apple-touch-icon.png?v=2'
  }
};

export const viewport: Viewport = {
  themeColor: '#0a0912',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-svh flex flex-col text-white" suppressHydrationWarning>
        <AppProvider>
          <SiteHeader />
          <main className="app-main flex-1">{children}</main>
          <SiteFooter />
        </AppProvider>
      </body>
    </html>
  );
}
