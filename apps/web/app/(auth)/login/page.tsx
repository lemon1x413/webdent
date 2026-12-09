import { LoginForm } from './LoginForm';

/**
 * Only a path on this site, so ?next= cannot send the user to another site after login. Parsed as
 * the browser parses it: it drops tabs and newlines, so "/\t/evil.com" means "//evil.com".
 */
function safeNext(next: string | undefined) {
  if (!next?.startsWith('/')) return '/';
  const url = new URL(next, 'http://x');
  return url.origin === 'http://x' ? url.pathname + url.search + url.hash : '/';
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const target = typeof next === 'string' ? next : undefined;
  return <LoginForm next={safeNext(target)} expired={target !== undefined} />;
}
