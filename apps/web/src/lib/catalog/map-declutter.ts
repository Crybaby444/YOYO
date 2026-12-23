/** A map spot at its point on screen (px), with its items' count and lowest price a day (cents). */
export type PlacedCell = { key: string; x: number; y: number; count: number; cents: number };

/** One pill on screen: one spot, or several spots too close to show apart at this zoom. */
export type PillGroup = { keys: string[]; x: number; y: number; count: number; cents: number };

/** Air kept between two pills, in px. */
const AIR = 4;

/**
 * Pills that would cover each other are merged into one (every label in full): the
 * merged pill sits at the middle of its spots weighted by their items, counts them all and keeps the lowest
 * price. A merged pill is wider than either, so merging repeats until no two pills touch. `size` gives a
 * pill's box for a group (its label decides the width). Pills are tried biggest first, so a crowded spot keeps
 * its place and small ones join it.
 */
export function declutter(
  cells: PlacedCell[],
  size: (group: PillGroup) => { width: number; height: number },
): PillGroup[] {
  const groups: PillGroup[] = [...cells]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .map((cell) => ({ keys: [cell.key], x: cell.x, y: cell.y, count: cell.count, cents: cell.cents }));
  const boxes = groups.map(size);
  const touch = (i: number, j: number) =>
    Math.abs(groups[i]!.x - groups[j]!.x) * 2 < boxes[i]!.width + boxes[j]!.width + AIR * 2 &&
    Math.abs(groups[i]!.y - groups[j]!.y) * 2 < boxes[i]!.height + boxes[j]!.height + AIR * 2;

  // Each pill takes in every pill it touches; a pill that grew is checked against all the others again.
  for (let i = 0; i < groups.length; i++) {
    for (let j = 0; j < groups.length; j++) {
      if (j === i || !touch(i, j)) continue;
      const a = groups[i]!;
      const b = groups[j]!;
      const count = a.count + b.count;
      groups[i] = {
        keys: [...a.keys, ...b.keys],
        x: (a.x * a.count + b.x * b.count) / count,
        y: (a.y * a.count + b.y * b.count) / count,
        count,
        cents: Math.min(a.cents, b.cents),
      };
      boxes[i] = size(groups[i]!);
      groups.splice(j, 1);
      boxes.splice(j, 1);
      if (j < i) i--;
      j = -1;
    }
  }
  return groups;
}
