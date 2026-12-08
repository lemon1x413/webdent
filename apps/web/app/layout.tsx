import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Commissioner } from 'next/font/google';
import './globals.css';

export const metadata: Metadata = {
  title: 'WebDent',
  description: 'Вебзастосунок підтримки діяльності стоматологічного кабінету',
};

// Bundled into the build by Next, so pages make no requests to Google.
const font = Commissioner({ subsets: ['latin', 'cyrillic'], variable: '--font-sans' });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
