import { getRequestConfig } from 'next-intl/server';
import { connection } from 'next/server';

/**
 * The language is a deployment setting: a new language is a new file in messages/ and
 * LOCALE=<its name> in the environment of the web container, without changes to the code.
 */
export default getRequestConfig(async () => {
  // Read at request time, so the same image serves the language its environment names.
  await connection();
  const locale = process.env.LOCALE ?? 'uk';
  try {
    return { locale, messages: (await import(`../messages/${locale}.json`)).default };
  } catch {
    // A typo in LOCALE must not take every page down.
    console.error(`Unknown LOCALE "${locale}", using uk`);
    return { locale: 'uk', messages: (await import('../messages/uk.json')).default };
  }
});
