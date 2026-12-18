import { describe, expect, it } from 'vitest';
import {
  createRandomAppearance,
  DEFAULT_APPEARANCE,
  HAIR_COLOR_PRESETS,
  loadAppearance,
  sanitizeAppearance,
  saveAppearance,
  SKIN_TONE_PRESETS,
} from '../core/Storage';
import { getServeGuideById, SERVE_GUIDE_STYLES } from '../game/serveGuide';
import {
  CHARACTER_LAYERS,
  type CharacterAppearance,
  type HairStyle,
  type ServeGuideStyleId,
} from '../game/types';

describe('Sistema de Personalização de Personagem', () => {
  it('suporta todos os 7 estilos de cabelo, tons de pele, roupas, acessórios, número e cores personalizadas', () => {
    const hairStyles: HairStyle[] = ['short', 'medium', 'long', 'spiky', 'buzz', 'wavy', 'curly'];
    for (const hairStyle of hairStyles) {
      const sanitized = sanitizeAppearance({
        ...DEFAULT_APPEARANCE,
        hairStyle,
        hairColor: '#33ff99', // custom hex color
        skinColor: SKIN_TONE_PRESETS[5].hex,
        topStyle: 'sport_shirt',
        bottomStyle: 'striped_shorts',
        shoeStyle: 'flip_flop',
        headAccessory: 'visor',
        wristbands: 'right',
        socks: 'long',
        eyebrowStyle: 'determined',
        jerseyNumber: 12,
      });
      expect(sanitized.hairStyle).toBe(hairStyle);
      expect(sanitized.hairColor).toBe('#33ff99');
      expect(sanitized.topStyle).toBe('sport_shirt');
      expect(sanitized.bottomStyle).toBe('striped_shorts');
      expect(sanitized.shoeStyle).toBe('flip_flop');
      expect(sanitized.headAccessory).toBe('visor');
      expect(sanitized.wristbands).toBe('right');
      expect(sanitized.socks).toBe('long');
      expect(sanitized.eyebrowStyle).toBe('determined');
      expect(sanitized.jerseyNumber).toBe(12);
    }
    expect(SKIN_TONE_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(HAIR_COLOR_PRESETS.length).toBeGreaterThanOrEqual(6);
  });

  it('sanitiza valores inválidos e limita o número da camisa entre 1 e 99', () => {
    const cleaned = sanitizeAppearance({
      skinColor: 'not-a-hex',
      hairStyle: 'invalid' as HairStyle,
      jerseyNumber: 250,
    });
    expect(cleaned.skinColor).toBe(DEFAULT_APPEARANCE.skinColor);
    expect(cleaned.hairStyle).toBe(DEFAULT_APPEARANCE.hairStyle);
    expect(cleaned.jerseyNumber).toBe(99);

    const lowNum = sanitizeAppearance({ jerseyNumber: -4 });
    expect(lowNum.jerseyNumber).toBe(1);

    // Migrates legacy multi-sneaker ids cleanly to the single 'sneaker' style
    const legacy = sanitizeAppearance({ shoeStyle: 'sneaker_pro' as unknown as CharacterAppearance['shoeStyle'] });
    expect(legacy.shoeStyle).toBe('sneaker');
  });

  it('gera aparências aleatórias válidas e persiste corretamente no localStorage', () => {
    // Deterministic seeded rng
    let s = 42;
    const rng = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };

    const randomApp = createRandomAppearance(rng);
    expect(sanitizeAppearance(randomApp)).toEqual(randomApp);

    // Mock localStorage in Node test env
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    try {
      const custom: CharacterAppearance = {
        ...randomApp,
        hairStyle: 'curly',
        topStyle: 'tank_top',
        jerseyNumber: 77,
      };
      saveAppearance(custom);
      const loaded = loadAppearance();
      expect(loaded).toEqual(custom);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });

  it('expõe todas as 7 camadas identificáveis do personagem para inspeção e personalização', () => {
    expect(CHARACTER_LAYERS).toEqual([
      'body',
      'face',
      'hair',
      'top',
      'bottom',
      'shoes',
      'accessories',
    ]);
  });
});

describe('Guia Opcional de Estilos de Saque (Modo Treinamento)', () => {
  it('contém todos os 6 estilos de saque com descrição, dica opcional e ilustração SVG', () => {
    const expectedIds: ServeGuideStyleId[] = [
      'standing',
      'jump',
      'jump_curve',
      'jump_float',
      'power',
      'super_power',
    ];
    expect(SERVE_GUIDE_STYLES.length).toBe(6);
    for (const id of expectedIds) {
      const entry = getServeGuideById(id);
      expect(entry.id).toBe(id);
      expect(entry.name.length).toBeGreaterThan(3);
      expect(entry.description.length).toBeGreaterThan(15);
      expect(entry.tip.length).toBeGreaterThan(15);
      expect(entry.illustrationSvg).toContain('<svg');
    }
  });
});
