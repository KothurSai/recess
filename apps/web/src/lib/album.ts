import { DECK, masteryFor } from '@recess/shared';
import type { Foil } from '@/components/GameCover';

/** What a card's edge looks like at each mastery tier: plain, bronze, silver, silver, gold. */
const EDGE: Foil[] = [0, 1, 2, 2, 3];
export const EDGE_NAME = ['Plain', 'Bronze', 'Silver', 'Gold'] as const;
export const foilFor = (points: number | undefined): Foil => (points ? EDGE[masteryFor(points).tier]! : 0);
/** Which cards a player holds. A card joins the album the first time its game counts. */
export const album = (mastery: Record<string, number>) => DECK.map((c) => ({ ...c, points: mastery[c.id] ?? 0, owned: (mastery[c.id] ?? 0) > 0, foil: foilFor(mastery[c.id]) }));
