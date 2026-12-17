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
    name: 'Classic Crayon Box',
    deskBg: '#dfd4be',
    paper: '#fcf8ee',
    inkBlack: '#2b2623',
    mixes: [
      '#fcf8ee', // 0: Notebook Paper
      '#1e9ce6', // 1: Sky Crayon (C)
      '#f24b7c', // 2: Berry Pink Crayon (M)
      '#6847d6', // 3: Grape Crayon (C+M)
      '#f7ca18', // 4: Dandelion Crayon (Y)
      '#2eb85c', // 5: Grass Green Crayon (C+Y)
      '#f77225', // 6: Tangerine Crayon (M+Y)
      '#3d3538', // 7: Charcoal Wax (C+M+Y)
    ],
    tapeColor: '#edd498',
    stencilColor: '#dfd3bc',
  },
  {
    id: 'bauhaus-press',
    name: 'Art Class Pastels',
    deskBg: '#d9d3c7',
    paper: '#faf6ed',
    inkBlack: '#292724',
    mixes: [
      '#faf6ed',
      '#3b82f6', // C: Cornflower
      '#f45b69', // M: Watermelon
      '#7c52d9', // C+M: Lavender Ink
      '#f5c518', // Y: Buttercup
      '#28b47b', // C+Y: Mint Leaf
      '#f97a32', // M+Y: Apricot
      '#39353c', // C+M+Y: Graphite
    ],
    tapeColor: '#e9ce94',
    stencilColor: '#dad0be',
  },
  {
    id: 'kyoto-matcha',
    name: 'Forest Sketchbook',
    deskBg: '#d4dacb',
    paper: '#f8f7ef',
    inkBlack: '#272e24',
    mixes: [
      '#f8f7ef',
      '#1aa6a6', // C: River Teal
      '#ef5d6c', // M: Rosehip
      '#7249b8', // C+M: Plum
      '#f4c82c', // Y: Honey
      '#4ab54e', // C+Y: Moss
      '#f28230', // M+Y: Persimmon
      '#353b34', // C+M+Y: Pine Charcoal
    ],
    tapeColor: '#e5d19b',
    stencilColor: '#d2d8c8',
  },
  {
    id: 'nordic-print',
    name: 'Graph Paper Cool',
    deskBg: '#cfd8e3',
    paper: '#f7f9fc',
    inkBlack: '#232a36',
    mixes: [
      '#f7f9fc',
      '#1890f0', // C: Marker Blue
      '#e54288', // M: Berry Pink
      '#5c47de', // C+M: Royal Violet
      '#f4c820', // Y: Lemon
      '#1fb57a', // C+Y: Clover
      '#f47629', // M+Y: Mandarin
      '#323847', // C+M+Y: Pencil Lead
    ],
    tapeColor: '#ead39e',
    stencilColor: '#d3dce8',
  },
  {
    id: 'retro-zine',
    name: 'Kraft Diary',
    deskBg: '#d8c5a8',
    paper: '#faf0dc',
    inkBlack: '#30241c',
    mixes: [
      '#faf0dc',
      '#15aabf', // C: Robin Egg
      '#e8456c', // M: Hibiscus
      '#7440cc', // C+M: Mulberry
      '#f5b818', // Y: Marigold
      '#32b55c', // C+Y: Meadow
      '#f26722', // M+Y: Rust Orange
      '#403230', // C+M+Y: Espresso Wax
    ],
    tapeColor: '#e8c788',
    stencilColor: '#e2d0b4',
  },
];

const pigments = [
  ['#007eb3', '#d22a6b', '#8039ad', '#ffc617', '#00895e', '#eb6120'],
  ['#0081b8', '#ff6784', '#633bd0', '#e1cc26', '#00a783', '#ea6f25'],
  ['#5164ef', '#d5309a', '#652cc3', '#ffc52e', '#00ab76', '#f45023'],
  ['#4aa7ee', '#f33a69', '#a153be', '#f8cd25', '#62b547', '#ff763f'],
  ['#236bdd', '#ed327f', '#6739c6', '#eac600', '#1fbb8e', '#ed6312'],
  ['#267eaa', '#cf3859', '#98468a', '#e8af22', '#549f5d', '#df5c24'],
  ['#1a96d3', '#de224b', '#8943cd', '#ffbc18', '#08aa61', '#ff5026'],
  ['#278ae4', '#ed5e95', '#7760c9', '#f3ce41', '#03a090', '#ec6921'],
];
export const rewardPalettes: RisoPalette[] = pigments.map((colors, i) => ({
  ...RISO_PALETTES[0],
  id: 'book' + i,
  name:
    ['Wildflower', 'Reef', 'Moonlight', 'Sherbet', 'Nebula', 'Woodland', 'Firelight', 'Glacier'][i] +
    ' crayons',
  mixes: ['#fcf8ee', ...colors, '#352f39'] as RisoPalette['mixes'],
}));

export function getRisoPaletteById(id: string): RisoPalette | undefined {
  return [...RISO_PALETTES, ...rewardPalettes].find((p) => p.id === id);
}

export function getRisoPaletteForLevel(levelNumber: number, preferredThemeId = 'auto'): RisoPalette {
  if (preferredThemeId && preferredThemeId !== 'auto') {
    const custom = getRisoPaletteById(preferredThemeId);
    if (custom) return custom;
  }
  return RISO_PALETTES[(Math.max(1, levelNumber) - 1) % RISO_PALETTES.length];
}
