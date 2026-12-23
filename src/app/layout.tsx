import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { SplashScreen } from '@/components/SplashScreen';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://zangrade.zandev.id'),
  title: 'ZanGrade — AI Academic Grading Assistant',
  description:
    'Koreksi lembar jawaban ujian tulisan tangan mahasiswa secara cepat, konsisten, transparan, dan dapat diaudit. Foto → AI Nilai → Export Excel.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    url: 'https://zangrade.zandev.id',
    siteName: 'ZanGrade',
    title: 'ZanGrade — AI Academic Grading Assistant',
    description:
      'Koreksi lembar jawaban tulisan tangan mahasiswa berbasis rubrik objektif, section-aware, evidence-based, & one-click Export Excel.',
    images: [
      {
        url: '/og-share.png',
        width: 1080,
        height: 1080,
        alt: 'ZanGrade — AI Academic Grading Assistant',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'ZanGrade — AI Academic Grading Assistant',
    description:
      'Koreksi lembar jawaban tulisan tangan mahasiswa berbasis rubrik objektif & Export Excel.',
    images: ['/og-share.png'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ZanGrade',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B162C',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="font-sans antialiased bg-[#FAFAFA] text-slate-900 min-h-screen">
        <SplashScreen />
        {children}
      </body>
    </html>
  );
}
