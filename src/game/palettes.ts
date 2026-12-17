export interface RisoPalette {
  id: string;
  name: string;
  deskBg: string;
  paper: string;
  inkBlack: string;
  /** Indexed by 3-bit CMY bitmask: 0=paper, 1=C, 2=M, 3=C+M, 4=Y, 5=C+Y, 6=M+Y, 7=C+M+Y */
  mixes: [string, string, string, string, string, string, string, string];
  tapeColor: string;
  stencilColor: string;
}

export const RISO_PALETTES: RisoPalette[] = [
  {
    id: 'tokyo-riso',
    name: 'Tokyo Riso',
    deskBg: '#e7dfd0',
    paper: '#fbf7ef',
    inkBlack: '#181715',
    mixes: [
      '#fbf7ef', // 0: Raw Cotton Paper
      '#00a6e6', // 1: Riso Cyan (C)
      '#ff2e85', // 2: Fluo Pink (M)
      '#5832ff', // 3: Electric Indigo (C+M)
      '#ffd200', // 4: Sunflower Yellow (Y)
      '#00b86b', // 5: Riso Emerald (C+Y)
      '#ff5c1c', // 6: Riso Vermilion (M+Y)
      '#25222c', // 7: Deep Ink Charcoal (C+M+Y)
    ],
    tapeColor: '#e9c88b',
    stencilColor: '#d9ceb8',
  },
  {
    id: 'bauhaus-press',
    name: 'Bauhaus Press',
    deskBg: '#e3ddd2',
    paper: '#f9f5ec',
    inkBlack: '#141414',
    mixes: [
      '#f9f5ec',
      '#1e6bff', // C: Cobalt
      '#f22e52', // M: Crimson
      '#6824cc', // C+M: Plum
      '#ffcb05', // Y: Ochre
      '#00a86b', // C+Y: Viridian
      '#ff6619', // M+Y: Tangelo
      '#202026', // C+M+Y: Carbon
    ],
    tapeColor: '#e2c288',
    stencilColor: '#d4ccbc',
  },
  {
    id: 'kyoto-matcha',
    name: 'Kyoto Matcha',
    deskBg: '#e2e5da',
    paper: '#f7f7f0',
    inkBlack: '#1a1e18',
    mixes: [
      '#f7f7f0',
      '#00a8a8', // C: Teal
      '#ff4d6d', // M: Sakura Coral
      '#6638b6', // C+M: Iris
      '#ffd426', // Y: Yuzu
      '#3cb34a', // C+Y: Matcha
      '#ff7b29', // M+Y: Persimmon
      '#242a26', // C+M+Y: Sumi
    ],
    tapeColor: '#dfca95',
    stencilColor: '#ced4c5',
  },
  {
    id: 'nordic-print',
    name: 'Nordic Print',
    deskBg: '#dce3eb',
    paper: '#f6f8fb',
    inkBlack: '#151a24',
    mixes: [
      '#f6f8fb',
      '#0096ff', // C: Fjord Cyan
      '#ec2986', // M: Berry
      '#5336e8', // C+M: Ultramarine
      '#facc15', // Y: Nordic Sun
      '#10b981', // C+Y: Pine
      '#f97316', // M+Y: Amber
      '#1e2433', // C+M+Y: Slate Ink
    ],
    tapeColor: '#e5cc99',
    stencilColor: '#cbd5e1',
  },
  {
    id: 'retro-zine',
    name: 'Retro Zine',
    deskBg: '#ebe0ce',
    paper: '#fcf5e6',
    inkBlack: '#1b1613',
    mixes: [
      '#fcf5e6',
      '#00b4d8', // C: Aqua
      '#ff2a6d', // M: Hot Punch
      '#6d28d9', // C+M: Grape
      '#ffb703', // Y: Marigold
      '#22c55e', // C+Y: Acid Mint
      '#fb5607', // M+Y: Flame
      '#291f24', // C+M+Y: Espresso
    ],
    tapeColor: '#e8c484',
    stencilColor: '#dfd1b8',
  },
];

export function getRisoPaletteById(id: string): RisoPalette | undefined {
  return RISO_PALETTES.find((p) => p.id === id);
}

export function getRisoPaletteForLevel(levelNumber: number, preferredThemeId = 'auto'): RisoPalette {
  if (preferredThemeId && preferredThemeId !== 'auto') {
    const custom = getRisoPaletteById(preferredThemeId);
    if (custom) return custom;
  }
  return RISO_PALETTES[(Math.max(1, levelNumber) - 1) % RISO_PALETTES.length];
}
