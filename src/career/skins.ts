import { SKINS as DESIGNS, type Skin as Design } from '../cosmetics/skins';

/** Colours by material name (docs/MODEL-CONTRACT.md). Head and cage stay closed and dark: no faces. */
export interface Kit {
  jersey: number;
  trim: number; // stripes and the number
  pants: number;
  helmet: number;
  cage: number;
  gloves: number;
  skates: number;
  stick: number;
  number?: number; // optional independent back-number colour
  pattern?: Design; // original textured artwork; legacy kits remain solid
}

export interface Skin {
  id: string;
  name: string;
  price: number;
  kit: Kit;
}

const DARK = { cage: 0x0a0d14, skates: 0x16181e, stick: 0x22262e };

const skin = (id: string, name: string, price: number, jersey: number, trim: number, pants: number, helmet = jersey, gloves = pants, more: Partial<Kit> = {}): Skin => ({
  id, name, price, kit: { ...DARK, jersey, trim, pants, helmet, gloves, ...more },
});

/** The first one is the club kit everybody starts with. Keep skins brighter than the visitors' muted colours (data.ts). */
const LEGACY_SKINS: Skin[] = [
  skin('heim', 'Heimblau', 0, 0x1d5cba, 0xf5f8fc, 0x092b58, 0x174d9c),
  skin('zitrone', 'Zitrone', 1_500, 0xffd21f, 0x15171c, 0x15171c),
  skin('minze', 'Minze', 1_500, 0x7fe3c0, 0x0d3b34, 0x0d3b34, 0xf3fff9),
  skin('flieder', 'Flieder', 2_500, 0xb79cf2, 0xfff7e6, 0x3a2470, 0x3a2470),
  skin('blutorange', 'Blutorange', 2_500, 0xff5a1f, 0xffe9c9, 0x4a130c),
  skin('kirsche', 'Kirsche', 3_500, 0xc8102e, 0xffffff, 0x14090b, 0xffffff, 0xc8102e),
  skin('limette', 'Limette', 5_000, 0xb6ff1a, 0x0d1206, 0x0d1206, 0x0d1206, 0xb6ff1a),
  skin('kaugummi', 'Kaugummi', 5_000, 0xff5fae, 0xffffff, 0x1b2a6b, 0xffffff, 0xff5fae),
  skin('nachtschicht', 'Nachtschicht', 7_500, 0x0b0d13, 0x2ff3ff, 0x0b0d13, 0x0b0d13, 0x2ff3ff, { skates: 0x2ff3ff, stick: 0x2ff3ff }),
  skin('polar', 'Polar', 10_000, 0xffffff, 0xd9a520, 0xffffff, 0xd9a520, 0xd9a520, { stick: 0xffffff }),
  skin('gold', 'Meistergold', 15_000, 0xe0a81c, 0x201503, 0xe0a81c, 0xe0a81c, 0x201503, { skates: 0xe0a81c, stick: 0xe0a81c }),
];

const color = (value: string) => parseInt(value.slice(1), 16);
export const DESIGN_SKINS: Skin[] = DESIGNS.map((design) => ({
  id: design.id, name: design.name, price: 0,
  kit: { ...DARK, jersey: color(design.base), trim: color(design.accent),
    pants: color(design.pants), helmet: color(design.helmet), gloves: color(design.gloves),
    skates: color(design.skates), stick: color(design.stick), number: color(design.number),
    pattern: design },
}));
/** Preserve paid legacy kits and purchases; the new ten original designs are free. */
export const SKINS: Skin[] = [LEGACY_SKINS[0], ...DESIGN_SKINS, ...LEGACY_SKINS.slice(1)];

export const skinOf = (id: string): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0];
