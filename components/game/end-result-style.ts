import { Check, Equal, type LucideIcon, X } from 'lucide-react-native';

import { colors } from '@/theme/colors';
import type { GameResult } from '@/types/game';

const cardColors = colors.dayCard;

export type EndResultStyle = {
  Icon: LucideIcon;
  /** Soft fill behind the result badge and reveal note. */
  background: string;
  /** Fill of the end node. */
  fill: string;
  /** Ring around the end node, and the result's text color. */
  ring: string;
};

/** Green tick for a win, red cross for a loss and yellow equals for a draw. */
export const END_RESULT_STYLES: Record<GameResult, EndResultStyle> = {
  draw: {
    Icon: Equal,
    background: cardColors.endDrawBackground,
    fill: cardColors.endDraw,
    ring: cardColors.endDrawRing,
  },
  lost: {
    Icon: X,
    background: cardColors.endLostBackground,
    fill: cardColors.endLost,
    ring: cardColors.endLostRing,
  },
  won: {
    Icon: Check,
    background: cardColors.endWonBackground,
    fill: cardColors.endWon,
    ring: cardColors.endWonRing,
  },
};
