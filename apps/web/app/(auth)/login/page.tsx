import { LoginForm } from './LoginForm';

/** Only a path on this site, so ?next= cannot send the user to another site after login. */
function safeNext(next: string | undefined) {
  return next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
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
