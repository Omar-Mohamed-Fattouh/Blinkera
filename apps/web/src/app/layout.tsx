import './globals.css';
import type { Metadata } from 'next';
import { DM_Sans, Syne } from 'next/font/google';

const bodyFont = DM_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap'
});

const displayFont = Syne({
  subsets: ['latin'],
  variable: '--font-syne',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'Blinkera',
  description: 'Managed B2B marketplace and business brokerage. Submit needs, receive curated provider proposals, and close with transparent commercial terms.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
