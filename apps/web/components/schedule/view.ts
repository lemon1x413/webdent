import { cookies } from 'next/headers';

/**
 * The view in the address, else the one last chosen (Schedule keeps it in the scheduleView
 * cookie), else the day. Read on the server, so the remembered week shows without a flash.
 */
export async function scheduleView(view: string | undefined) {
  const chosen = view ?? (await cookies()).get('scheduleView')?.value;
  return chosen === 'week' ? 'week' : 'day';
}
