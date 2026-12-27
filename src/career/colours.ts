/** Club colours: who can be told apart on the ice, and what can be read on white boards. */
export interface ClubKit {
  jersey: number;
  trim: number;
  dark: number;
}

const split = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** 0..765, weighted the way eyes do it ("redmean"). */
export function difference(a: number, b: number): number {
  const [r1, g1, b1] = split(a);
  const [r2, g2, b2] = split(b);
  const red = (r1 + r2) / 2;
  return Math.sqrt((2 + red / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - red) / 256) * (b1 - b2) ** 2);
}

/** 0..1 */
export const brightness = (c: number) => {
  const [r, g, b] = split(c);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

export const ALIKE = 170; // below this two jerseys look the same from the stands

const WHITE = 0xf2efe8;

/** What the visitors wear: their own jersey, or a change jersey when it would look like ours. */
export function visitorsKit(own: ClubKit, theirs: ClubKit): ClubKit {
  const apart = (jersey: number) => difference(own.jersey, jersey) >= ALIKE;
  if (apart(theirs.jersey)) return theirs;
  return { jersey: apart(theirs.trim) ? theirs.trim : WHITE, trim: theirs.jersey, dark: theirs.dark };
}

/** The club's own colour where it is dark enough for white boards and ice. */
export const inkOf = (kit: ClubKit) => (brightness(kit.jersey) < 0.48 ? kit.jersey : kit.dark);
