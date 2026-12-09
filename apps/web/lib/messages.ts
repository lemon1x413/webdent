'use client';

import { useTranslations } from 'next-intl';

let t: ReturnType<typeof useTranslations> | undefined;

/** api() runs outside React, so the root layout hands it the error texts of the current language. */
export function ErrorTexts() {
  t = useTranslations('errors');
  return null;
}

/** What the user reads when a request fails: a known API message translated, else the text for its status. */
export function errorMessage(status: number, body: unknown): string {
  if (!t) return String(status);
  const message = (body as { message?: unknown } | null)?.message;
  // Keys of the translated API messages are the messages themselves (errors.api in messages/*.json).
  if (typeof message === 'string' && t.has(`api.${message}`)) return t(`api.${message}`);
  return t.has(`status.${status}`) ? t(`status.${status}`) : t('unknown');
}
