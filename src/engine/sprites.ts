import { Season } from './types';

export type SpriteCanvas = HTMLCanvasElement;

function makePixelSprite(rows: string[], palette: Record<string, string>): SpriteCanvas {
  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

// 16x16 Hand-crafted pixel art sprites
const RABBIT_ROWS = [
  '................',
  '................',
  '....o..o........',
  '...owo.wo.......',
  '...opo.po.......',
  '...owowwo.......',
  '..owwwwwwwo.....',
  '..owwewwwwo.....',
  '..owwwwwppo.....',
  '...oowwwwwo.....',
  '.oowwwwwwwwo....',
  '.owwwwwwwwwwo...',
  '..owwwoowwwwo...',
  '...oo...oo.oo...',
  '................',
  '................',
];

const DEER_ROWS = [
  '..o..o...o..o...',
  '...oo.o.o.oo....',
  '....o..o..o.....',
  '..........ooo...',
  '.........obbbo..',
  '........obbebo..',
  '........obbppo..',
  '........obbo....',
  '..ooo..obbo.....',
  '.obbbobbbbbo....',
  '.obsbbsbbssbo...',
  '.obbbbbbbbbbo...',
  '..obbo..obbo....',
  '..obo....obo....',
  '..odo....odo....',
  '................',
];

const FOX_ROWS = [
  '................',
  '................',
  '..........o..o..',
  '.........ofo.fo.',
  '.........offffo.',
  '.ooo....offefwo.',
  'owwfo...offffwo.',
  'owfffo.offffwo..',
  '.oofffoffffwo...',
  '..oofffffffo....',
  '...offfffffo....',
  '...ofo...ofo....',
  '...odo...odo....',
  '................',
  '................',
  '................',
];

const WOLF_ROWS = [
  '................',
  '................',
  '..........o..o..',
  '.........ogo.go.',
  '.........oggggo.',
  '.oo.....oggeggo.',
  'ogggo..oggglggo.',
  'oggggo.ogggggo..',
  '.ooggogggggggo..',
  '..ogggllgglgo...',
  '...ogggggggo....',
  '...ogo...ogo....',
  '...odo...odo....',
  '................',
  '................',
  '................',
];

const BOAR_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '....oooooooo....',
  '..oobbbbbbbboo..',
  '.obbbdbbbbbbbo..',
  '.obbbbbbbbewwbo.',
  '.obbbbbbbbppwoo.',
  '..obbbddbbbbbo..',
  '...obbo..obbo...',
  '...odo...odo....',
  '................',
  '................',
  '................',
  '................',
];

const BEETLE_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '......o..o......',
  '....o.oooo.o....',
  '.....otllto.....',
  '...oottttttoo...',
  '....otltllto....',
  '...oottttttoo...',
  '....oottttoo....',
  '.....o.oo.o.....',
  '................',
  '................',
  '................',
  '................',
];

const OAK_ROWS = [
  '.....oooooo.....',
  '...oohhhhhhoo...',
  '..ohhhhlhhhhho..',
  '.ohllhhmhhhlhho.',
  '.ohhlhmmhmmhhho.',
  '.ohmmhmmhhmmhho.',
  '..ommmmmmmmmmo..',
  '...oodmmmmddo...',
  '....oootttoo....',
  '......otto......',
  '......otso......',
  '......otto......',
  '......otto......',
  '.....ootsso.....',
  '.....oooooo.....',
  '................',
];

const PINE_ROWS = [
  '.......oo.......',
  '......ohho......',
  '.....ohllho.....',
  '....ohmmmmho....',
  '.....ooddoo.....',
  '....ohhhhhho....',
  '...ohllmmhhho...',
  '..ohmmmmmmmmho..',
  '...oodmmdmdoo...',
  '..ohhhhhmmhhho..',
  '.ohllmmmmmmhhho.',
  '..ooddddddddoo..',
  '......otto......',
  '......otso......',
  '......oooo......',
  '................',
];

const BUSH_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...oohhhhhhoo...',
  '..ohhlhrmmhhho..',
  '..ohmrhmmmhmho..',
  '..ommmhmrrmmmo..',
  '...odmmmmmdoo...',
  '....oddddddo....',
  '.....oooooo.....',
  '................',
  '................',
  '................',
  '................',
];

const CACTUS_ROWS = [
  '................',
  '.......oo.......',
  '......ohho..o...',
  '......ohgo.oho..',
  '..o...ohgo.ogo..',
  '.oho..ohgo.ogo..',
  '.ogo..ohggogoo..',
  '.ogoo.ohgggo....',
  '..ogggohggo.....',
  '...oooggggo.....',
  '......ohggo.....',
  '......ogggo.....',
  '......ogggo.....',
  '.....ooddgoo....',
  '.....oooooo.....',
  '................',
];

const MUSHROOM_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '......oooo......',
  '....oorrrroo....',
  '...orwrrwrwro...',
  '...orrrrrrrro...',
  '...ooddddddoo...',
  '......owwo......',
  '......owwo......',
  '.....oowwwo.....',
  '.....oooooo.....',
  '................',
  '................',
  '................',
];

const CARCASS_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....oo...oo....',
  '....obbo.obbo...',
  '...obwwbobwwo...',
  '...oowwwwwwoo...',
  '....owdoodwo....',
  '.....oo..oo.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const GRASS_FULL_ROWS = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....l.....l.....',
  '...l.l...m.l....',
  '..m..m..m..m..l.',
  '...m.m.l.m.m.m..',
  '....m.m.m.m.m...',
  '.....d.d.d.d....',
  '................',
  '................',
  '................',
  '................',
];

const FOLK_ROWS = [
  '................',
  '......oooo......',
  '.....ohhhho.....',
  '.....ossesso....',
  '.....osssso.....',
  '......oooo......',
  '....ooccccoo....',
  '...ooccccccoo...',
  '...osccllccso...',
  '....occcccco....',
  '....ooddddoo....',
  '.....od..do.....',
  '.....oo..oo.....',
  '................',
  '................',
  '................',
];

const APE_ROWS = [
  '................',
  '.....oooooo.....',
  '....obbbbbbo....',
  '...obofeffobo...',
  '....obffffbo....',
  '...ooobbbbooo...',
  '..obbbbbbbbbbo..',
  '..obbbfbbfbbbo..',
  '...oobbbbbboo...',
  '...obbbbbbbbo...',
  '....obb..bbo....',
  '....obo..obo....',
  '....ooo..ooo....',
  '................',
  '................',
  '................',
];

const HUT_ROWS = [
  '.......oo.......',
  '......osso......',
  '.....ossrro.....',
  '....orrrrrro....',
  '...orrrssrrro...',
  '..orrrrrrrrrro..',
  '.ooddddddddddod.',
  '..owwwddddwwwo..',
  '..owwwoooowwwo..',
  '..owwwoffowwwo..',
  '..owwwoffowwwo..',
  '..owwwoooowwwo..',
  '..oooooooooooo..',
  '................',
  '................',
  '................',
];

const GRANARY_ROWS = [
  '................',
  '....oooooooo....',
  '..oorrrrrrrroo..',
  '.orrrssrrrrrrro.',
  '.ooddddddddddod.',
  '..oowwwwwwwwoo..',
  '..owgwgwgwgwwo..',
  '..oowwwwwwwwoo..',
  '..owwoooooowwo..',
  '..owwofggfowwo..',
  '..owwoooooowwo..',
  '...oowwwwwwoo...',
  '...ooddddddoo...',
  '................',
  '................',
  '................',
];

const TOWER_ROWS = [
  '.....oooooo.....',
  '....orrssrrro...',
  '....orrrrrrro...',
  '.....oooooo.....',
  '.....owwwwo.....',
  '.....owddwo.....',
  '.....owwwwo.....',
  '....oowddwoo....',
  '....owwwwwwo....',
  '....owwoowwo....',
  '....owwoowwo....',
  '...ooowddwooo...',
  '...oooooooooo...',
  '................',
  '................',
  '................',
];

const TOTEM_ROWS = [
  '................',
  '......oooo......',
  '.....owwwwo.....',
  '.....oweewwo....',
  '.....oowwoo.....',
  '......oGoo......',
  '.....obbbbo.....',
  '.....oGbbGo.....',
  '.....obbbbo.....',
  '......oooo......',
  '.....owwwwo.....',
  '.....obbbbo.....',
  '....ooddddoo....',
  '....oooooooo....',
  '................',
  '................',
];

export interface SpriteAtlas {
  animals: Map<string, SpriteCanvas>;
  plants: Map<string, SpriteCanvas>;
  shelters: Map<string, SpriteCanvas>;
  mushroom: SpriteCanvas;
  carcass: SpriteCanvas;
  grass: Record<Season, SpriteCanvas>;
  oak: Record<Season, SpriteCanvas>;
  pine: Record<Season, SpriteCanvas>;
  bush: Record<Season, SpriteCanvas>;
  cactus: SpriteCanvas;
  getCustomSprite: (id: string, color: string, accent: string) => SpriteCanvas;
}

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const animals = new Map<string, SpriteCanvas>();
  animals.set(
    'rabbit',
    makePixelSprite(RABBIT_ROWS, {
      o: '#332820',
      w: '#ebe3d3',
      p: '#e59ea0',
      e: '#1f1814',
    })
  );
  animals.set(
    'deer',
    makePixelSprite(DEER_ROWS, {
      o: '#2b1e16',
      b: '#b87a46',
      s: '#f2e4c7',
      d: '#634129',
      p: '#473022',
      e: '#1a1410',
    })
  );
  animals.set(
    'fox',
    makePixelSprite(FOX_ROWS, {
      o: '#2e1a12',
      f: '#d9692b',
      w: '#f6ede0',
      d: '#4f2918',
      e: '#1a110d',
    })
  );
  animals.set(
    'wolf',
    makePixelSprite(WOLF_ROWS, {
      o: '#1f2326',
      g: '#7b828a',
      l: '#cfd4d8',
      d: '#3e4449',
      e: '#e8b949',
    })
  );
  animals.set(
    'boar',
    makePixelSprite(BOAR_ROWS, {
      o: '#261b14',
      b: '#70513d',
      d: '#4a3326',
      p: '#b87d76',
      w: '#f2e8d0',
      e: '#1a120d',
    })
  );
  animals.set(
    'beetle',
    makePixelSprite(BEETLE_ROWS, {
      o: '#162422',
      t: '#3b827d',
      l: '#8bd8cd',
    })
  );
  animals.set(
    'folk',
    makePixelSprite(FOLK_ROWS, {
      o: '#241a12',
      h: '#593b25',
      s: '#e8c19a',
      e: '#1a120d',
      c: '#4f855b',
      l: '#8cc28e',
      d: '#664a35',
    })
  );
  animals.set(
    'ape',
    makePixelSprite(APE_ROWS, {
      o: '#1e1510',
      b: '#7a4d34',
      f: '#e0ba94',
      e: '#1a120d',
    })
  );

  const shelters = new Map<string, SpriteCanvas>();
  shelters.set(
    'hut',
    makePixelSprite(HUT_ROWS, {
      o: '#241a12',
      s: '#e6c675',
      r: '#c29248',
      d: '#734f2c',
      w: '#bfa17e',
      f: '#332215',
    })
  );
  shelters.set(
    'granary',
    makePixelSprite(GRANARY_ROWS, {
      o: '#241a12',
      s: '#e8c266',
      r: '#9e6b3b',
      d: '#5e3d21',
      w: '#cbb492',
      g: '#e3b94f',
      f: '#422c1b',
    })
  );
  shelters.set(
    'watchtower',
    makePixelSprite(TOWER_ROWS, {
      o: '#1e1915',
      s: '#e0c69b',
      r: '#8d5b3e',
      w: '#a6a49d',
      d: '#696660',
    })
  );
  shelters.set(
    'totem',
    makePixelSprite(TOTEM_ROWS, {
      o: '#1e1915',
      w: '#e0d3be',
      e: '#45c7b8',
      G: '#f0be59',
      b: '#785038',
      d: '#4f3322',
    })
  );
  shelters.set(
    'farm',
    makePixelSprite(
      [
        '................',
        '................',
        '................',
        '..oooooooooooo..',
        '.oossddssddssso.',
        '.ossddssddssddo.',
        '.oddyyddyyddyyo.',
        '.oddyyddyyddyyo.',
        '.ossggssggssggo.',
        '.ossggssggssggo.',
        '.oddyyddyyddyyo.',
        '.oddyyddyyddyyo.',
        '..oooooooooooo..',
        '................',
        '................',
        '................',
      ],
      { o: '#2d2116', s: '#7d5b37', d: '#543b22', y: '#d9b54c', g: '#78b84b' }
    )
  );
  shelters.set(
    'market',
    makePixelSprite(
      [
        '................',
        '................',
        '...oooooooooo...',
        '..orwwrwwrwwro..',
        '.orwwrwwrwwrwro.',
        '.oooooooooooooo.',
        '..o..oooooo..o..',
        '..o..ocgcyo..o..',
        '..o..owwwwo..o..',
        '..o..oddddo..o..',
        '..o..........o..',
        '..oooooooooooo..',
        '................',
        '................',
        '................',
        '................',
      ],
      { o: '#261b12', r: '#c94f47', w: '#f5ebd8', c: '#d99e46', g: '#7dc25b', y: '#f0c75e', d: '#6e4e2e' }
    )
  );
  shelters.set(
    'city_hall',
    makePixelSprite(
      [
        '.......oo.......',
        '......oGGo......',
        '.....oooooo.....',
        '....obbbbbbo....',
        '...obbbbbbboo...',
        '..oooooooooooo..',
        '..owwsowwsowwo..',
        '..owwsowwsowwo..',
        '..owwwodddwwwo..',
        '..owwwodddwwwo..',
        '..osssodddssso..',
        '..osssodddssso..',
        '.oooooooooooooo.',
        '................',
        '................',
        '................',
      ],
      { o: '#1f1914', G: '#f0be59', b: '#4b7ca8', w: '#e6dfd0', s: '#b5afa2', d: '#573b24' }
    )
  );
  shelters.set(
    'workshop',
    makePixelSprite(
      [
        '................',
        '...........ooo..',
        '...........ogo..',
        '...........ooo..',
        '..oooooooo..o...',
        '.orrrrrrrrooo...',
        '.orrrrrrrrooo...',
        '..ooooooooooo...',
        '..osssodddsss...',
        '..osfsodddsss...',
        '..osssodddsss...',
        '..ooooooooooo...',
        '................',
        '................',
        '................',
        '................',
      ],
      { o: '#1d1713', r: '#8d5536', s: '#b0a99d', d: '#5c4128', f: '#f09446', g: '#d9d5cc' }
    )
  );

  const oak: Record<Season, SpriteCanvas> = {
    [Season.Spring]: makePixelSprite(OAK_ROWS, {
      o: '#1e2c18',
      h: '#5ba345',
      l: '#9cd66d',
      m: '#3f7d32',
      d: '#274f20',
      t: '#6d4b32',
      s: '#4c3220',
    }),
    [Season.Summer]: makePixelSprite(OAK_ROWS, {
      o: '#182613',
      h: '#458734',
      l: '#6db04d',
      m: '#2f6524',
      d: '#1d4017',
      t: '#63432b',
      s: '#452d1c',
    }),
    [Season.Autumn]: makePixelSprite(OAK_ROWS, {
      o: '#2e1d12',
      h: '#d97f2e',
      l: '#f0b84b',
      m: '#b34c29',
      d: '#752f1b',
      t: '#5e3f28',
      s: '#402819',
    }),
    [Season.Winter]: makePixelSprite(OAK_ROWS, {
      o: '#23292b',
      h: '#d8e3e6',
      l: '#f2f7f8',
      m: '#6b7e78',
      d: '#44524e',
      t: '#544032',
      s: '#3b2b21',
    }),
  };

  const pine: Record<Season, SpriteCanvas> = {
    [Season.Spring]: makePixelSprite(PINE_ROWS, {
      o: '#142419',
      h: '#3e7a4e',
      l: '#63a66f',
      m: '#2b593a',
      d: '#1c3d28',
      t: '#5b3f2b',
      s: '#3d281b',
    }),
    [Season.Summer]: makePixelSprite(PINE_ROWS, {
      o: '#112016',
      h: '#336b43',
      l: '#51915f',
      m: '#234c31',
      d: '#163320',
      t: '#543927',
      s: '#392518',
    }),
    [Season.Autumn]: makePixelSprite(PINE_ROWS, {
      o: '#18211a',
      h: '#446b42',
      l: '#6b9158',
      m: '#2d4d2f',
      d: '#1e3320',
      t: '#543927',
      s: '#392518',
    }),
    [Season.Winter]: makePixelSprite(PINE_ROWS, {
      o: '#1c2629',
      h: '#dce6e9',
      l: '#f5f9fa',
      m: '#395e52',
      d: '#243d35',
      t: '#4d3a2c',
      s: '#33241b',
    }),
  };

  const bush: Record<Season, SpriteCanvas> = {
    [Season.Spring]: makePixelSprite(BUSH_ROWS, {
      o: '#1c2916',
      h: '#5f9e42',
      l: '#93cf65',
      m: '#3f732b',
      d: '#264a1a',
      r: '#e04f5f',
    }),
    [Season.Summer]: makePixelSprite(BUSH_ROWS, {
      o: '#172412',
      h: '#4b8733',
      l: '#78b54c',
      m: '#326122',
      d: '#1f3f15',
      r: '#db4444',
    }),
    [Season.Autumn]: makePixelSprite(BUSH_ROWS, {
      o: '#291c12',
      h: '#b58435',
      l: '#dbad4f',
      m: '#875b24',
      d: '#573915',
      r: '#c93838',
    }),
    [Season.Winter]: makePixelSprite(BUSH_ROWS, {
      o: '#222a2c',
      h: '#d6e1e3',
      l: '#eef4f5',
      m: '#5a6e64',
      d: '#394740',
      r: '#a84242',
    }),
  };

  const grass: Record<Season, SpriteCanvas> = {
    [Season.Spring]: makePixelSprite(GRASS_FULL_ROWS, { l: '#a6dc6b', m: '#6cab42', d: '#3f7326' }),
    [Season.Summer]: makePixelSprite(GRASS_FULL_ROWS, { l: '#8ec458', m: '#589435', d: '#35631e' }),
    [Season.Autumn]: makePixelSprite(GRASS_FULL_ROWS, { l: '#e0b75a', m: '#b58c38', d: '#735720' }),
    [Season.Winter]: makePixelSprite(GRASS_FULL_ROWS, { l: '#dce6e8', m: '#9eb0ab', d: '#647570' }),
  };

  const cactus = makePixelSprite(CACTUS_ROWS, {
    o: '#1f2e18',
    h: '#72ad58',
    g: '#4a8540',
    d: '#2f5c29',
  });

  const mushroom = makePixelSprite(MUSHROOM_ROWS, {
    o: '#291b18',
    r: '#cc4941',
    w: '#f5ebda',
    d: '#8c2f29',
  });

  const carcass = makePixelSprite(CARCASS_ROWS, {
    o: '#2e241d',
    b: '#b89f8d',
    w: '#ece3d5',
    d: '#7d6254',
  });

  const customCache = new Map<string, SpriteCanvas>();
  const getCustomSprite = (id: string, color: string, accent: string): SpriteCanvas => {
    const existing = customCache.get(id);
    if (existing) return existing;
    const sp = makePixelSprite(
      [
        '................',
        '................',
        '................',
        '......oooo......',
        '....ooccccoo....',
        '...occaccacco...',
        '...occeccceco...',
        '...occcccccco...',
        '....occcacco....',
        '.....oo..oo.....',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { o: '#1f1b17', c: color, a: accent, e: '#ffffff' }
    );
    customCache.set(id, sp);
    return sp;
  };

  const plants = new Map<string, SpriteCanvas>();
  plants.set('cactus', cactus);

  cachedAtlas = {
    animals,
    plants,
    shelters,
    mushroom,
    carcass,
    grass,
    oak,
    pine,
    bush,
    cactus,
    getCustomSprite,
  };
  return cachedAtlas;
}
