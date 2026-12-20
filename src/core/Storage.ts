import type {
  BottomStyle,
  CharacterAppearance,
  EyebrowStyle,
  HairStyle,
  HeadAccessory,
  ShoeStyle,
  SockStyle,
  TopStyle,
  UserSettings,
  WristbandStyle,
} from '../game/types';

const PLAYER_NAME_KEY = 'vwyf_player_name';
const CLIENT_ID_KEY = 'vwyf_client_id';
const SETTINGS_KEY = 'vwyf_settings';
const APPEARANCE_KEY = 'vwyf_character_appearance';

export const DEFAULT_SETTINGS: UserSettings = {
  volume: 0.7,
  sensitivity: 1.0,
  quality: 'low',
  spikeSlowMo: true,
};

export const SKIN_TONE_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Porcelana', hex: '#fde2cc' },
  { label: 'Claro', hex: '#f7cfa8' },
  { label: 'Dourado', hex: '#f4c7a3' },
  { label: 'Bronzeado', hex: '#e0a97e' },
  { label: 'Caramelo', hex: '#c68652' },
  { label: 'Moreno', hex: '#9e6238' },
  { label: 'Escuro', hex: '#734224' },
  { label: 'Ébano', hex: '#4e2b18' },
];

export const HAIR_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Castanho Escuro', hex: '#3b3532' },
  { label: 'Preto', hex: '#1c1917' },
  { label: 'Castanho', hex: '#54351f' },
  { label: 'Loiro', hex: '#d8a846' },
  { label: 'Ruivo', hex: '#b54524' },
  { label: 'Branco', hex: '#f1f3f5' },
  { label: 'Cinza', hex: '#868e96' },
  { label: 'Azul', hex: '#228be6' },
  { label: 'Rosa', hex: '#e64980' },
];

export const EYE_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Castanho Escuro', hex: '#2e2623' },
  { label: 'Castanho', hex: '#3d2514' },
  { label: 'Preto', hex: '#14171f' },
  { label: 'Azul', hex: '#1c7ed6' },
  { label: 'Verde', hex: '#2f9e44' },
  { label: 'Âmbar', hex: '#c87f1e' },
  { label: 'Cinza', hex: '#6c7a89' },
];

export const CLOTHING_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Verde Praia', hex: '#2e9a62' },
  { label: 'Azul Oceano', hex: '#1c7ed6' },
  { label: 'Laranja Sol', hex: '#f76707' },
  { label: 'Vermelho', hex: '#e03131' },
  { label: 'Amarelo', hex: '#f2d06b' },
  { label: 'Roxo', hex: '#7950f2' },
  { label: 'Rosa', hex: '#f06595' },
  { label: 'Turquesa', hex: '#15aabf' },
  { label: 'Branco', hex: '#f5f5f5' },
  { label: 'Marinho', hex: '#23395b' },
  { label: 'Chumbo', hex: '#333333' },
  { label: 'Preto', hex: '#14161c' },
];

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  skinColor: '#f4c7a3',
  hairStyle: 'short',
  hairColor: '#3b3532',
  eyeColor: '#2e2623',
  eyebrowStyle: 'natural',
  topStyle: 'volleyball_jersey',
  topColor: '#2e9a62',
  topAccentColor: '#f2d06b',
  jerseyNumber: 1,
  bottomStyle: 'volleyball_shorts',
  bottomColor: '#23395b',
  shoeStyle: 'sneaker',
  shoeColor: '#f5f5f5',
  headAccessory: 'headband',
  accessoryColor: '#f2d06b',
  wristbands: 'both',
  socks: 'short',
};

const VALID_HAIR_STYLES: readonly HairStyle[] = ['short', 'medium', 'long', 'spiky', 'buzz', 'wavy', 'curly'];
const VALID_EYEBROW_STYLES: readonly EyebrowStyle[] = ['natural', 'thick', 'arched', 'determined'];
const VALID_TOP_STYLES: readonly TopStyle[] = ['volleyball_jersey', 'tank_top', 'short_sleeve', 'sport_shirt'];
const VALID_BOTTOM_STYLES: readonly BottomStyle[] = ['volleyball_shorts', 'sport_shorts', 'striped_shorts'];
const VALID_SHOE_STYLES: readonly ShoeStyle[] = ['sneaker', 'flip_flop', 'barefoot'];
const VALID_HEAD_ACC: readonly HeadAccessory[] = ['none', 'headband', 'cap', 'visor'];
const VALID_WRISTBANDS: readonly WristbandStyle[] = ['none', 'both', 'right'];
const VALID_SOCKS: readonly SockStyle[] = ['none', 'short', 'long'];

function validHex(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}

function validEnum<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function sanitizeAppearance(raw: Partial<CharacterAppearance> | null | undefined): CharacterAppearance {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE };
  const num =
    typeof raw.jerseyNumber === 'number' && Number.isFinite(raw.jerseyNumber)
      ? Math.max(1, Math.min(99, Math.round(raw.jerseyNumber)))
      : DEFAULT_APPEARANCE.jerseyNumber;

  // Migrate legacy multi-sneaker ids cleanly to the unified 'sneaker' option
  const rawShoe = raw.shoeStyle as string | undefined;
  const normalizedShoe =
    rawShoe === 'sneaker_classic' || rawShoe === 'sneaker_pro' || rawShoe === 'sneaker_runner'
      ? 'sneaker'
      : rawShoe;

  return {
    skinColor: validHex(raw.skinColor, DEFAULT_APPEARANCE.skinColor),
    hairStyle: validEnum(raw.hairStyle, VALID_HAIR_STYLES, DEFAULT_APPEARANCE.hairStyle),
    hairColor: validHex(raw.hairColor, DEFAULT_APPEARANCE.hairColor),
    eyeColor: validHex(raw.eyeColor, DEFAULT_APPEARANCE.eyeColor),
    eyebrowStyle: validEnum(raw.eyebrowStyle, VALID_EYEBROW_STYLES, DEFAULT_APPEARANCE.eyebrowStyle),
    topStyle: validEnum(raw.topStyle, VALID_TOP_STYLES, DEFAULT_APPEARANCE.topStyle),
    topColor: validHex(raw.topColor, DEFAULT_APPEARANCE.topColor),
    topAccentColor: validHex(raw.topAccentColor, DEFAULT_APPEARANCE.topAccentColor),
    jerseyNumber: num,
    bottomStyle: validEnum(raw.bottomStyle, VALID_BOTTOM_STYLES, DEFAULT_APPEARANCE.bottomStyle),
    bottomColor: validHex(raw.bottomColor, DEFAULT_APPEARANCE.bottomColor),
    shoeStyle: validEnum(normalizedShoe, VALID_SHOE_STYLES, DEFAULT_APPEARANCE.shoeStyle),
    shoeColor: validHex(raw.shoeColor, DEFAULT_APPEARANCE.shoeColor),
    headAccessory: validEnum(raw.headAccessory, VALID_HEAD_ACC, DEFAULT_APPEARANCE.headAccessory),
    accessoryColor: validHex(raw.accessoryColor, DEFAULT_APPEARANCE.accessoryColor),
    wristbands: validEnum(raw.wristbands, VALID_WRISTBANDS, DEFAULT_APPEARANCE.wristbands),
    socks: validEnum(raw.socks, VALID_SOCKS, DEFAULT_APPEARANCE.socks),
  };
}

export function createRandomAppearance(rng: () => number = Math.random): CharacterAppearance {
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  return {
    skinColor: pick(SKIN_TONE_PRESETS).hex,
    hairStyle: pick(VALID_HAIR_STYLES),
    hairColor: pick(HAIR_COLOR_PRESETS).hex,
    eyeColor: pick(EYE_COLOR_PRESETS).hex,
    eyebrowStyle: pick(VALID_EYEBROW_STYLES),
    topStyle: pick(VALID_TOP_STYLES),
    topColor: pick(CLOTHING_COLOR_PRESETS).hex,
    topAccentColor: pick(CLOTHING_COLOR_PRESETS).hex,
    jerseyNumber: 1 + Math.floor(rng() * 99),
    bottomStyle: pick(VALID_BOTTOM_STYLES),
    bottomColor: pick(CLOTHING_COLOR_PRESETS).hex,
    shoeStyle: pick(VALID_SHOE_STYLES),
    shoeColor: pick(CLOTHING_COLOR_PRESETS).hex,
    headAccessory: pick(VALID_HEAD_ACC),
    accessoryColor: pick(CLOTHING_COLOR_PRESETS).hex,
    wristbands: pick(VALID_WRISTBANDS),
    socks: pick(VALID_SOCKS),
  };
}

export function loadAppearance(): CharacterAppearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE };
    return sanitizeAppearance(JSON.parse(raw) as Partial<CharacterAppearance>);
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(appearance: CharacterAppearance): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(sanitizeAppearance(appearance)));
  } catch {
    // Ignore storage errors
  }
}

export function loadOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY)?.trim();
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `cli_${Math.random().toString(36).slice(2, 14)}`;
  }
}

export function loadPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name.trim());
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings> & { qualityMigratedV2?: boolean };
    // Migrate legacy pre-optimization saved settings (which defaulted to 'high') once to 'low'
    // while preserving any explicit user selection saved afterwards.
    const quality =
      parsed.qualityMigratedV2 &&
      (parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high')
        ? parsed.quality
        : DEFAULT_SETTINGS.quality;
    return {
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? Math.max(0.3, Math.min(2.0, parsed.sensitivity))
          : DEFAULT_SETTINGS.sensitivity,
      quality,
      spikeSlowMo: true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, qualityMigratedV2: true }));
  } catch {
    // Ignore storage errors
  }
}
