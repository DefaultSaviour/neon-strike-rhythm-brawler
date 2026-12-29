/**
 * Game types and state definitions for Neon Strike: Rhythm Brawler
 */

import type { EnemyMotionStyle, EnemyPose } from '../game/enemyMotion';
import type { EnemySet } from '../game/enemyStyles';
import type { HeroId } from '../game/heroes';

export type Lane = 'left' | 'right';

/** What plays when you hit an enemy */
export type HitSoundMode = 'both' | 'tone' | 'surge' | 'off';

/** Acoustic frequency band a beat was detected in */
export type FrequencyBand = 'sub' | 'bass' | 'high';

/** 1 = lowest end of the band's Hz range, 3 = highest end */
export type EnemyTier = 1 | 2 | 3;

export type TimingJudgementType = 'PERFECT' | 'GOOD' | 'OK' | 'MISS';

export interface BeatNote {
  time: number;
  lane: Lane;
  enemyType: 'brawler' | 'speeder' | 'ronin';
  pitchCategory?: 'bass' | 'treble' | 'kick' | 'snare' | 'lead';
  band?: FrequencyBand;
  tier?: EnemyTier;
  color?: string;
  /** The note of the song's scale that sounds at the hit (Hz), for the hit tone (see audio/songKey.ts) */
  pitchHz?: number;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Custom';
  duration: number;
  description: string;
  notes: BeatNote[];
  /** The time of every beat (see audio/realBeats.ts); not there when the song has no steady beat */
  beats?: number[];
  isCustom?: boolean;
  audioBuffer?: AudioBuffer;
  audioUrl?: string;
}

export interface Enemy {
  id: string;
  lane: Lane;
  targetTime: number;
  spawnTime: number;
  speed: number;
  x: number;
  y: number;
  color: string;
  enemyType: 'brawler' | 'speeder' | 'ronin';
  pitchCategory?: 'bass' | 'treble' | 'kick' | 'snare' | 'lead';
  band: FrequencyBand;
  tier: EnemyTier;
  defeated: boolean;
  deathTime?: number;
  animPhase: number;
  /** Beats added to the motion cycle so neighbouring enemies lead with opposite feet */
  stepOffset?: number;
  /** Pitch (Hz) of the musical note this enemy was charted from */
  pitchHz?: number;
  /** A fist thrown by the end-of-song boss (see boss.ts), not a walking enemy */
  bossAttack?: boolean;
  /** Boss fists: thrown straight, lobbed over the player onto the far side, or a slow lightning bolt */
  bossMove?: 'fist' | 'lob' | 'bolt';
  /** Boss fists: seconds in the air */
  flight?: number;
  /** Boss fists: height above the straight fists' flight line (lobs) */
  lift?: number;
  /** Hard mode: needs two hits (see toughEnemies.ts) */
  tough?: boolean;
  /** Tough: the beat of its second hit, while its shield is still up */
  thenAt?: number;
  /** Tough: when (song time) and where the first hit threw it back */
  thrownAt?: number;
  thrownFrom?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  sparkType?: 'line' | 'dot' | 'ring' | 'ember' | 'flash';
}

export interface Point2D {
  x: number;
  y: number;
}

export interface SkeletonPose {
  head: Point2D;
  chest: Point2D;
  pelvis: Point2D;
  leftShoulder: Point2D;
  leftElbow: Point2D;
  leftHand: Point2D;
  rightShoulder: Point2D;
  rightElbow: Point2D;
  rightHand: Point2D;
  leftHip: Point2D;
  leftKnee: Point2D;
  leftFoot: Point2D;
  rightHip: Point2D;
  rightKnee: Point2D;
  rightFoot: Point2D;
  scarf?: Point2D[];
  /** A weapon held in the lead hand during this pose (drawn by fighterArt) */
  prop?: 'nunchaku' | 'pistol' | 'pistols' | 'shotgun' | 'pencil' | 'gourd' | 'gourdSwing' | 'bench' | 'chair' | 'ropeOver' | 'ropeUnder' | 'meat' | 'pole' | 'post' | 'oilcan';
  /** How far both hands are on the pistol in this pose: 1 = a two-handed grip, between 0 and 1 on the way in or out of one */
  twoHands?: number;
  /** How far the Lion is too scared to look (0 to 1): a paw near his face then goes right over his eyes */
  hides?: number;
  /** On the way from one pose of a move to the next: both of them, and how far (0 to 1) he is */
  between?: { a: SkeletonPose; b: SkeletonPose; t: number };
  /** Which way the Bride's katana points while it swings to or from her hip (only set on her drawn pose) */
  bladeDir?: Point2D;
  /** The weapon he is putting away, and how far (0 to 1) he is into the next pose without it */
  changing?: { prop: NonNullable<SkeletonPose['prop']>; t: number };
  /** Arms out to both sides: facing this way they are drawn swapped, or they would cross over him (see openArms.ts) */
  wide?: 'left' | 'right';
  /** The gun in this hand fires in this pose (muzzle flash; the trail is the bullet streak) */
  shot?: 'lead' | 'rear';
  /** Turning fast in this pose (a pirouette): draws a spin blur round the body */
  spin?: boolean;
  /** This arm has come off and flies into the enemy (The Scarecrow's hits): drawn at the end of the trail */
  flyingArm?: 'front' | 'back';
  bladeSlash?: {
    start: Point2D;
    end: Point2D;
    curveOffset: number;
    color: string;
    /** How far `end` was moved down off the limb's own line (see TrailSpec.down) */
    down?: number;
  };
}

/** One keyframe of a multi-hit move (see AttackMove.sequence). */
export interface MoveKey {
  /** The body at this keyframe, facing right (enemy-style skeleton) */
  pose: EnemyPose;
  /** Trail swept by the striking limb on the way into this keyframe */
  trail?: SkeletonPose['bladeSlash'];
  /** Milliseconds to reach this keyframe from the previous one (ignored for the first) */
  ms: number;
  /** Weapon in the lead hand at this keyframe */
  prop?: SkeletonPose['prop'];
  /** Both hands are on the pistol at this keyframe (1) or not (see SkeletonPose.twoHands) */
  twoHands?: number;
  /** See SkeletonPose.hides */
  hides?: number;
  /** See SkeletonPose.wide */
  wide?: SkeletonPose['wide'];
  /** The gun in this hand fires on the way into this keyframe (needs a trail: it's the bullet streak) */
  shot?: SkeletonPose['shot'];
  /** Turning fast on the way into this keyframe (a pirouette) */
  spin?: boolean;
  /** This arm flies off into the enemy on the way into this keyframe (shown with the trail) */
  flyingArm?: SkeletonPose['flyingArm'];
  /** A hold: the previous pose kept still, with its hit effect (trail, flash) still showing */
  hold?: boolean;
}

export interface AttackMove {
  id: number;
  name: string;
  description: string;
  durationMs: number;
  /** The impact pose (the first hit), facing right */
  pose: SkeletonPose;
  /**
   * Optional combo: keyframes played after the first hit lands (wind-down,
   * follow-up hits, landing). The first keyframe is the impact pose.
   */
  sequence?: MoveKey[];
  impactOffset?: Point2D;
  /** A slam: shakes the screen harder and gets a crowd-pop flash at the screen edges */
  slam?: boolean;
  /**
   * He never turns to face the enemy for this move: his body stays exactly as it is, and the whole
   * of him drifts over toward the side he is attacking instead (see STILL_DRIFT). Only the hit
   * effect goes to the enemy's side.
   */
  still?: boolean;
  /** Rooted to the spot: the hero turns to face the enemy as usual but never steps toward them */
  planted?: boolean;
  /**
   * For a hero who never turns (`still`): the keyframes for an attack to the LEFT, drawn exactly as
   * they should look (not mirrored). Without it the same poses are used for both sides.
   */
  leftSequence?: MoveKey[];
  /** While this move's tier is up, the hero holds this pose between attacks instead of their stance */
  restPose?: SkeletonPose;
  tier: 1 | 2 | 3 | 4 | 5; // 1: Basic, 2: Advanced Acrobatic, 3: Superhuman Cyber, 4: Overdrive Master, 5: God-Tier Finisher
}

export type GameStatus = 'MENU' | 'PLAYING' | 'PAUSED' | 'CLEARED' | 'GAME_OVER';

export interface GameScoreState {
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  okCount: number;
  missCount: number;
  totalNotes: number;
}

export interface HighScoreRecord {
  trackId: string;
  highScore: number;
  /** The longest combo ever on this song (kept even when a later run beats the score with a shorter one) */
  maxCombo: number;
  accuracy: number;
  grade: 'SSS' | 'SS' | 'S' | 'A' | 'B' | 'C' | 'D';
  cleared: boolean;
  timestamp: number;
}

export interface AudioSettings {
  volume: number;
  sfxVolume: number;
  latencyOffsetMs: number;
  scanlines: boolean;
  screenShake: 'none' | 'subtle' | 'normal';
  oneButtonMode: boolean;
  /** How enemies move while riding the conveyor */
  enemyMotion: EnemyMotionStyle;
  /** Which enemies you fight (see ENEMY_SETS in game/enemyStyles.ts); missing means the machines */
  enemySet?: EnemySet;
  /** Which hero you play (see game/heroes.ts) */
  hero: HeroId;
  /** The chosen backdrop pieces, one per layer (see game/backdrops); missing means the free piece */
  backdrop?: Partial<Record<'sky' | 'skyline' | 'centre' | 'floor', string>>;
  /** Hit feedback sound */
  hitSound: HitSoundMode;
  /** Which version of the defaults these settings were saved under (missing = 1) */
  settingsVersion?: number;
}
