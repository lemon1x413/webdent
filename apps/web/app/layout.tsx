import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Commissioner } from 'next/font/google';
import { ErrorTexts } from '@/lib/messages';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');
  return { title: 'WebDent', description: t('description') };
}

// Bundled into the build by Next, so pages make no requests to Google.
const font = Commissioner({ subsets: ['latin', 'cyrillic'], variable: '--font-sans' });

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await getLocale()} className={font.variable}>
      <body>
        <NextIntlClientProvider>
          <ErrorTexts />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
