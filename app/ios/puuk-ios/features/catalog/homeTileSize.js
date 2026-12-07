import { spacing } from '../../shared/theme';

export const HOME_TILE_COLUMNS = 3;
export const HOME_TILE_GAP = spacing.sm;

/**
 * Side of a square Home tile: three tiles fill the width between the screen
 * gutters, so genre mixes and recently listened share one grid.
 */
export function homeTileSize(screenWidth) {
  const width = screenWidth > 0 ? screenWidth : 390;
  const free =
    width - spacing.gutter * 2 - HOME_TILE_GAP * (HOME_TILE_COLUMNS - 1);
  return Math.floor(free / HOME_TILE_COLUMNS);
}
