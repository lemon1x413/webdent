import { CancelDeletion } from './CancelDeletion';

/** FR-7: opened from the emailed link /cancel-deletion?token=… */
export default async function CancelDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return <CancelDeletion token={typeof token === 'string' ? token : ''} />;
}
