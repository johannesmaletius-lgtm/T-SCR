import type { ClubId } from '../career/data';

// Only the fictional clubs have custom artwork. The real SCR name remains plain text.
const signs = import.meta.glob('../../design/assets/career/clubs/*.svg', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;

export const signOf = (id: string): string | undefined => signs[`../../design/assets/career/clubs/${id}.svg`];

export function clubMark(id: ClubId): string {
  const url = signOf(id);
  return url ? `<img class="club-mark" src="${url}" alt="" aria-hidden="true" width="24" height="24">` : '';
}
