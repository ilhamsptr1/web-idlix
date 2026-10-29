import type { Metadata } from 'next';
import { Suspense } from 'react';
import './idlix-core.css';
import './idlix-player.css';
import './apple-tv.css';
import { AppProvider } from '@/context/AppContext';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

export const metadata: Metadata = {
  title: 'IMovie: Nonton Film & Series Sub Indo Full HD Tanpa Iklan',
  description:
    'Streaming film dan serial full movie dari era 90-an hingga sekarang dengan Subtitle Bahasa Indonesia, tanpa iklan.',
  icons: {
    icon: [{ url: '/favicon-64.png', type: 'image/png' }],
    apple: '/apple-touch-icon.png'
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className="antialiased" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark" />
        <link rel="icon" href="/favicon-64.png" type="image/png" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://images.metahub.space" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
        <link rel="dns-prefetch" href="https://images.metahub.space" />
      </head>
      <body className="font-[family-name:var(--font-sans)] min-h-svh flex flex-col text-text-primary bg-bg-dark">
        <AppProvider>
          <Suspense fallback={null}>
            <SiteHeader />
          </Suspense>
          <main className="app-main flex-1">{children}</main>
          <SiteFooter />
        </AppProvider>
      </body>
    </html>
  );
}

