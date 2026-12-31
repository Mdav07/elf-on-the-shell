export const ELF_POSES = [
  "idle",
  "hiding",
  "caught",
  "working",
  "holding-card",
  "proud",
  "sorry",
  "mischief",
] as const;

export type ElfPose = (typeof ELF_POSES)[number];

/** The drawing's coordinate space. Every pose shares it, so swapping poses never shifts the elf. */
export const ELF_VIEWBOX = { width: 240, height: 300 } as const;

/** Where the soles of the boots rest. Line this up with a floor or shelf. */
export const ELF_FLOOR_Y = 282;

/**
 * In the "hiding" pose nothing is drawn below this line except the mittens curling over it.
 * Line it up with the top edge of whatever the elf is hiding behind.
 */
export const ELF_LEDGE_Y = 153;

export type Eyes = "open" | "side" | "wide" | "happy" | "sad" | "focus" | "wink" | "sheepish";
export type Mouth = "smirk" | "none" | "eep" | "tongue" | "smile" | "grin" | "frown" | "giggle" | "oops";
export type Hat = "flop" | "up" | "droop";
export type Point = readonly [x: number, y: number];

export interface Limb {
  /** SVG path from the shoulder to the wrist. */
  d: string;
  hand: Point;
  /** Direction the thumb points, in degrees; 0 is right and 90 is down. */
  thumb: number;
  /** Fingers up and spread instead of a closed mitten. */
  open?: boolean;
}

export interface Leg {
  d: string;
  ankle: Point;
  turn: number;
  facing: "left" | "right";
}

export interface PoseSpec {
  label: string;
  eyes: Eyes;
  mouth: Mouth;
  hat: Hat;
  /** Degrees. Positive leans toward the viewer's right. */
  headTilt: number;
  /** Degrees each ear lifts (positive) or droops (negative). */
  ears: number;
  /** Brow height offset and inner-end lift. */
  brows: { y: number; inner: number };
  arms: readonly [Limb, Limb] | null;
  legs: readonly [Leg, Leg] | null;
}

const standing: readonly [Leg, Leg] = [
  { d: "M105 228 L103 262", ankle: [103, 262], turn: 0, facing: "left" },
  { d: "M135 228 L137 262", ankle: [137, 262], turn: 0, facing: "right" },
];

const shyFeet: readonly [Leg, Leg] = [
  { d: "M104 228 L96 262", ankle: [96, 262], turn: 0, facing: "right" },
  { d: "M136 228 L144 262", ankle: [144, 262], turn: 0, facing: "left" },
];

/** Caught red-handed: any pose can wear this face. Only the face changes, so the elf still hasn't "moved". */
export const SHEEPISH = { eyes: "sheepish", ears: -20, brows: { y: -7, inner: 8 } } as const;

export const POSES: Record<ElfPose, PoseSpec> = {
  idle: {
    label: "The elf, standing around looking pleased with itself",
    eyes: "open", mouth: "smirk", hat: "flop", headTilt: -3, ears: 4,
    brows: { y: 0, inner: 0 },
    arms: [
      { d: "M94 184 C80 192 72 202 70 214", hand: [69, 219], thumb: 0 },
      { d: "M146 184 C160 192 168 202 170 214", hand: [171, 219], thumb: 180 },
    ],
    legs: standing,
  },
  hiding: {
    label: "The elf, peeking over the edge of its hiding spot",
    eyes: "side", mouth: "none", hat: "flop", headTilt: 0, ears: 0,
    brows: { y: -2, inner: 0 },
    arms: null, legs: null,
  },
  caught: {
    label: "The elf, frozen mid-step because you looked",
    eyes: "wide", mouth: "eep", hat: "up", headTilt: 5, ears: 14,
    brows: { y: -9, inner: 2 },
    arms: [
      { d: "M94 184 C78 188 62 190 50 180", hand: [44, 170], thumb: 0, open: true },
      { d: "M146 184 C164 194 180 194 190 184", hand: [196, 174], thumb: 180, open: true },
    ],
    legs: [
      { d: "M106 228 C98 238 90 242 80 246", ankle: [78, 247], turn: 24, facing: "left" },
      { d: "M134 228 L134 262", ankle: [134, 262], turn: 0, facing: "left" },
    ],
  },
  working: {
    label: "The elf, checking things off a list",
    eyes: "focus", mouth: "tongue", hat: "flop", headTilt: 5, ears: 0,
    brows: { y: 1, inner: -1 },
    arms: [
      { d: "M94 186 C76 194 72 212 90 218", hand: [95, 219], thumb: -50 },
      { d: "M146 184 C172 186 180 200 168 206", hand: [161, 207], thumb: 190 },
    ],
    legs: standing,
  },
  "holding-card": {
    label: "The elf, holding up a card with a question for you",
    eyes: "open", mouth: "smile", hat: "flop", headTilt: 4, ears: 6,
    brows: { y: -4, inner: 3 },
    arms: [
      { d: "M94 184 C74 186 64 194 62 206", hand: [63, 212], thumb: 0 },
      { d: "M146 184 C166 186 176 194 178 206", hand: [177, 212], thumb: 180 },
    ],
    legs: standing,
  },
  proud: {
    label: "The elf, hands on hips, extremely proud",
    eyes: "happy", mouth: "grin", hat: "flop", headTilt: -6, ears: 10,
    brows: { y: -4, inner: 0 },
    arms: [
      { d: "M94 184 C70 186 60 204 84 214", hand: [89, 215], thumb: 40 },
      { d: "M146 184 C170 186 180 204 156 214", hand: [151, 215], thumb: 140 },
    ],
    legs: standing,
  },
  sorry: {
    label: "The elf, wringing its mittens and looking sorry",
    eyes: "sad", mouth: "frown", hat: "droop", headTilt: 5, ears: -24,
    brows: { y: -3, inner: 7 },
    arms: [
      { d: "M94 186 C82 198 90 210 106 210", hand: [111, 209], thumb: -60 },
      { d: "M146 186 C158 198 150 210 134 210", hand: [129, 209], thumb: 240 },
    ],
    legs: shyFeet,
  },
  mischief: {
    label: "The elf, giggling with a stolen cookie that has a bite missing",
    eyes: "wink", mouth: "giggle", hat: "flop", headTilt: -7, ears: 12,
    brows: { y: -2, inner: -5 },
    arms: [
      { d: "M94 186 C74 194 74 206 90 206", hand: [97, 204], thumb: -40 },
      { d: "M146 184 C168 194 194 194 202 182", hand: [205, 176], thumb: 215 },
    ],
    legs: shyFeet,
  },
};
