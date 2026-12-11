import { query } from '../db/client.js';

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return base || 'event';
}

export async function generateUniqueSlug(
  titleOrSlug: string,
  excludeEventId?: string
): Promise<string> {
  const base = slugify(titleOrSlug);
  let candidate = base;
  let counter = 2;

  while (true) {
    const [existing] = await query<{ id: string }>(
      'SELECT "id" FROM "Event" WHERE "slug" = $1',
      [candidate]
    );

    if (!existing || existing.id === excludeEventId) {
      return candidate;
    }

    candidate = `${base}-${counter}`;
    counter += 1;
  }
}
