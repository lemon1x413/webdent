import { CancelDeletion } from './CancelDeletion';

export default async function CancelDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return <CancelDeletion token={typeof token === 'string' ? token : ''} />;
}
