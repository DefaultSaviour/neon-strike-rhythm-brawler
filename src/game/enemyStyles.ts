import { BeatNote, EnemyTier, FrequencyBand } from '../types/game';

export interface EnemyStyle {
  name: string;
  /** Main neon body color (hex, #rrggbb so alpha suffixes can be appended) */
  color: string;
  /** Secondary highlight color for eyes, weapons and effects */
  accent: string;
  /** Render scale relative to the player */
  scale: number;
  /** Limb thickness multiplier: heavies are chunky, highs are slim */
  limbScale: number;
}

/**
 * Enemy roster: 3 frequency bands x 3 tiers.
 * Tier 1 = beats sitting at the LOW extreme of the band's Hz range,
 * Tier 3 = beats sitting at the HIGH extreme.
 *
 *  - sub  (kick / sub,   ~36-145 Hz)   -> red / orange heavies
 *  - bass (bassline,     ~105-300 Hz)  -> purple / magenta groove fighters
 *  - high (snare / lead, ~800-6500 Hz) -> cyan / mint / white aerial units
 */
export const ENEMY_STYLES: Record<FrequencyBand, Record<EnemyTier, EnemyStyle>> = {
  sub: {
    1: { name: 'Titan', color: '#ff1744', accent: '#ff8a80', scale: 1.15, limbScale: 1.3 },
    2: { name: 'Breaker', color: '#ff3d5a', accent: '#ffd0d8', scale: 1.0, limbScale: 1.2 },
    3: { name: 'Rammer', color: '#ff6a2b', accent: '#ffd180', scale: 0.96, limbScale: 1.2 },
  },
  bass: {
    1: { name: 'Warlord', color: '#9d4dff', accent: '#e1c4ff', scale: 1.08, limbScale: 1.1 },
    2: { name: 'Ronin', color: '#d84dff', accent: '#ffe600', scale: 1.0, limbScale: 1.0 },
    3: { name: 'Acid Dancer', color: '#ff4fd8', accent: '#b6ff3d', scale: 0.95, limbScale: 0.95 },
  },
  high: {
    1: { name: 'Speeder', color: '#00e5ff', accent: '#ffffff', scale: 0.98, limbScale: 0.9 },
    2: { name: 'Wraith', color: '#3dffb0', accent: '#d0fff0', scale: 1.0, limbScale: 0.9 },
    3: { name: 'Seraph', color: '#c8f8ff', accent: '#7df9ff', scale: 1.0, limbScale: 0.9 },
  },
};

/** The enemies drawn from Gemini's art, and the name of their pieces (heroParts.ts, public/fighters/<name>/) */
export const ENEMY_ART: Record<FrequencyBand, Partial<Record<EnemyTier, string>>> = {
  sub: { 1: 'titan', 2: 'breaker', 3: 'rammer' },
  bass: { 1: 'warlord', 2: 'ronin', 3: 'acidDancer' },
  high: { 1: 'speeder', 2: 'wraith', 3: 'seraph' },
};

/**
 * The sets of enemies. A set changes only how they look: the colours, sizes and names stay, because they show which sound
 * an enemy is. An enemy that a set has no drawing of is the machine.
 */
export const ENEMY_SETS = {
  machines: ENEMY_ART,
  oaps: {
    sub: { 1: 'granny', 2: 'bobble', 3: 'biker' },
    bass: { 1: 'grandad', 2: 'angler', 3: 'hippy' },
    high: { 1: 'jogger', 2: 'swimmer', 3: 'tennis' },
  },
  pirates: {
    sub: { 1: 'captain', 2: 'cook', 3: 'gunner' },
    bass: { 1: 'bosun', 2: 'corsair', 3: 'punk' },
    high: { 1: 'cabinBoy', 2: 'parrot', 3: 'sailor' },
  },
  ninjas: {
    sub: { 1: 'shogun', 2: 'drifter', 3: 'oni' },
    bass: { 1: 'shadow', 2: 'kunoichi', 3: 'sneaky' },
    high: { 1: 'spark', 2: 'frog', 3: 'kitsune' },
  },
} satisfies Record<string, typeof ENEMY_ART>;
export type EnemySet = keyof typeof ENEMY_SETS;

/** Enemies drawn as people, not machines: a hit knocks them over whole, never into pieces (see knockOver in debrisPhysics.ts) */
export const FALLS_WHOLE: ReadonlySet<string> = new Set(enemySetArt('oaps'));
/** The ninjas: a hit finds only smoke and a log (see vanish in debrisPhysics.ts) */
export const VANISHES: ReadonlySet<string> = new Set(enemySetArt('ninjas'));

/** What the player reads about each set, in the order the Enemies tab shows them. */
export const ENEMY_SET_LIST: ReadonlyArray<{ id: EnemySet; label: string; description: string }> = [
  { id: 'machines', label: 'Machines', description: 'Iron animals. They break into pieces.' },
  { id: 'oaps', label: 'The OAPs', description: 'Grannies and grandads with a bad temper. They fall over whole.' },
  { id: 'pirates', label: 'Bone Pirates', description: 'A crew of cheerful skeletons. They break into bones and gold coins.' },
  { id: 'ninjas', label: 'The Ninjas', description: 'Hit one, and only a puff of smoke and a log are left.' },
];
export const DEFAULT_ENEMY_SET: EnemySet = 'machines';

export function isEnemySet(value: unknown): value is EnemySet {
  return typeof value === 'string' && Object.hasOwn(ENEMY_SETS, value);
}

/** Dev builds only: ?enemies=oaps starts with that set, whatever is saved */
export function enemySetFromAddress(): EnemySet | null {
  const asked = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('enemies') : null;
  return isEnemySet(asked) ? asked : null;
}
let enemySet: EnemySet = DEFAULT_ENEMY_SET;

/** Play with this set from now on (it is saved with the settings: see gameEngine.ts) */
export function setEnemySet(set: EnemySet) {
  enemySet = set;
}

/** The set being played */
export function enemySetInUse(): EnemySet {
  return enemySet;
}

/** Draw something with another set's enemies (the Enemies tab shows sets that are not in use) */
export function withEnemySet(set: EnemySet, draw: () => void) {
  const was = enemySet;
  enemySet = set;
  try {
    draw();
  } finally {
    enemySet = was;
  }
}

/** The names of the pieces of every enemy in a set */
export function enemySetArt(set: EnemySet): string[] {
  return Object.values(ENEMY_SETS[set]).flatMap((tiers) => Object.values(tiers));
}

/** Every enemy in a set, with the colour of its outline */
export function enemySetColours(set: EnemySet): { who: string; color: string }[] {
  return (Object.keys(ENEMY_SETS[set]) as FrequencyBand[]).flatMap((band) =>
    ([1, 2, 3] as EnemyTier[]).map((tier) => ({ who: ENEMY_SETS[set][band][tier] ?? '', color: ENEMY_STYLES[band][tier].color }))
  );
}

/** The name of this enemy's pieces in the set being played */
export function enemyArtName(band: FrequencyBand, tier: EnemyTier): string | undefined {
  const set: typeof ENEMY_ART = ENEMY_SETS[enemySet];
  return set[band][tier] ?? ENEMY_ART[band][tier];
}

export const BAND_LABELS: Record<FrequencyBand, string> = {
  sub: 'Kick / Sub',
  bass: 'Bassline',
  high: 'Highs',
};

/** Resolve band + tier for a note or enemy, with a fallback for charts made before band analysis existed. */
export function resolveBandTier(target: {
  band?: FrequencyBand;
  tier?: EnemyTier;
  pitchCategory?: BeatNote['pitchCategory'];
}): { band: FrequencyBand; tier: EnemyTier } {
  if (target.band) {
    return { band: target.band, tier: target.tier ?? 2 };
  }
  const p = target.pitchCategory;
  const band: FrequencyBand = p === 'kick' ? 'sub' : p === 'bass' ? 'bass' : 'high';
  return { band, tier: 2 };
}

export function getEnemyStyle(band: FrequencyBand, tier: EnemyTier): EnemyStyle {
  return ENEMY_STYLES[band][tier];
}
