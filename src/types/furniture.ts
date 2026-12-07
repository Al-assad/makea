import type * as THREE from 'three';

export type PartCategory = 'frame' | 'rail' | 'step' | 'panel' | 'leg' | 'hardware';

export type Vec3 = [number, number, number];

export type VisualStyle = 'matte-wood' | 'line-manual';

export type ViewMode = 'solid' | 'xray';

export type BuildCameraZoomMode = 'auto' | 'macro' | 'overview';

export interface BuildCameraCommand {
  token: number;
  kind: 'orbit-left' | 'orbit-right' | 'zoom-in' | 'zoom-out';
}

export type AppMode = 'unpack' | 'inspect' | 'guide' | 'build';

export type GuideDirection = 'assemble' | 'disassemble';

export interface PartPose {
  pos: Vec3;
  rot: Vec3;
  approachOffset?: Vec3;
}

export interface StepNeedItem {
  iconKind: string;
  code?: string;
  name: string;
  spec?: string;
  qty?: string;
  highlightPartIds?: string[];
}

export interface StepCaution {
  icon: 'protect' | 'two-people' | 'wall' | 'align';
  text: string;
}

export type LoupeKind =
  | 'dowel-tap'
  | 'cam-bolt'
  | 'cam-lock'
  | 'back-nail'
  | 'wall-bracket'
  | 'shelf-pin';

export interface StepLoupe {
  kind: LoupeKind;
  /** Anchor point in furniture-local space (transformed by stagePose when present) */
  anchorPos: Vec3;
  caption?: string;
}

export interface StageCallout {
  id: string;
  text: string;
  sub?: string;
  pos: Vec3;
  partIds?: string[];
}

export interface PrepToolSpec {
  id: string;
  name: string;
  iconKind: string;
  required: boolean;
  workaround: string;
}

export interface UnpackChecklistItem {
  id: string;
  code?: string;
  name: string;
  spec: string;
  qty: number;
  iconKind: string;
  partIds: string[];
  isHardware: boolean;
}

export interface PrepGuide {
  floorSpace: string;
  people: string;
  tools: PrepToolSpec[];
  checklist: UnpackChecklistItem[];
  unpackCameraPos: Vec3;
  unpackCameraTarget: Vec3;
  unpackCallouts: StageCallout[];
  notInBoxNote?: string;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedStageOverlay {
  loupeAnchor: ProjectedPoint | null;
  callouts: Array<{
    id: string;
    text: string;
    sub?: string;
    partIds?: string[];
    x: number;
    y: number;
    visible: boolean;
  }>;
}

export type FurnitureCategory =
  | 'stool'
  | 'table'
  | 'storage'
  | 'shelf'
  | 'chair'
  | 'sofa'
  | 'desk';

export type DifficultyLevel = '轻松' | '适中' | '进阶';

export interface PartSpec {
  id: string;
  name: string;
  enName: string;
  ikeaCode?: string;
  category: PartCategory;
  dimensions: string;
  material: string;
  tip: string;
  disassembleTip: string;
  stepIndex: number;
  assembledPos: Vec3;
  assembledRot: Vec3;
  explodeOffset: Vec3;
  approachOffset: Vec3;
  screwAxis?: 'x' | 'y' | 'z';
  buildRotationSteps?: number;
  buildRotateAxis?: 'x' | 'y' | 'z';
  trayGroup?: string;
  /** Optional explicit icon key matching PartIconKind */
  iconKind?: string;
  /** Optional manual letter code, e.g. 'A'..'G' */
  partCode?: string;
  /** Optional compact spec detail, e.g. '8 × 30 mm' */
  specDetail?: string;
  /** Optional flat-lay position in unpack / Parts checklist view */
  unpackPos?: Vec3;
  /** Optional flat-lay rotation in unpack / Parts checklist view */
  unpackRot?: Vec3;
}

export interface StepSpec {
  index: number;
  title: string;
  disassembleTitle: string;
  description: string;
  disassembleDescription: string;
  tip: string;
  /** Mode-specific tip for disassembly so assembly notes never leak into disassemble mode */
  disassembleTip?: string;
  partIds: string[];
  hardwareSummary: string;
  cameraPos: Vec3;
  cameraTarget: Vec3;
  usesAllenKey?: boolean;
  /** Whole-assembly posture on the floor during this step (e.g. lying flat, face-down, upright) */
  stagePose?: { pos: Vec3; rot: Vec3 };
  /** Per-part pose overrides for this step (e.g. open lids, extended sofa-bed carriage, flat-lay prep) */
  partOverrides?: Record<string, PartPose>;
  /** When true, only parts in partOverrides or partIds are visible on this step (isolated sub-assembly prep) */
  isolateParts?: boolean;
  /** Classic IKEA top-left boxed hardware count badge */
  hardwareBadge?: { iconKind: string; count: number; label?: string };
  /** Clean structured 'You need' rows for the docked manual sidebar */
  needItems?: StepNeedItem[];
  /** Single quiet inline caution note (replaces cheap alert boxes) */
  caution?: StepCaution;
  /** Circular magnifying loupe closeup anchored to a 3D joint */
  loupe?: StepLoupe;
  /** Circled A..G callout labels projected onto the 3D stage */
  callouts?: StageCallout[];
  /** Optional estimated minutes remaining from this step */
  estimatedMinutesLeft?: number;
}

export type BuildInteractionKind =
  | 'snap'
  | 'screw'
  | 'tap-hammer'
  | 'slide-track'
  | 'cam-lock'
  | 'click-latch';

export interface BuildTask {
  id: string;
  label: string;
  sublabel: string;
  partIds: string[];
  needsAlignment: boolean;
  primaryPartId: string;
  hardwareHint?: string;
  /** Tactile assembly interaction mechanic (defaults to screw if primaryPart has screwAxis, else snap) */
  interaction?: BuildInteractionKind;
  /** Optional tap count for tap-hammer interaction (defaults to 3) */
  tapCount?: number;
  /** Optional guide step index whose stagePose / partOverrides / loupe / callouts apply in build mode */
  guideStepIndex?: number;
}

export interface BuiltPartObject {
  id: string;
  group: THREE.Group;
  meshes: THREE.Mesh[];
  edges: THREE.LineSegments[];
  baseColors: Map<THREE.Mesh, number>;
  baseMaps: Map<THREE.Mesh, THREE.Texture | null>;
  isWood: boolean;
  isDowel: boolean;
}

export interface FurnitureMeta {
  id: string;
  series: string;
  cnName: string;
  subtitle: string;
  articleNumber: string;
  category: FurnitureCategory;
  categoryLabel: string;
  dimensions: string;
  materialSummary: string;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  partCount: number;
  hardwareCount: number;
  /** Short editorial description for the showroom card & hero */
  tagline: string;
  /** Signature accent color swatch representing the finish */
  swatchHex: string;
  /** Optional IKEA product page URL */
  ikeaUrl?: string;
  /** Floor reference ring radius in meters */
  floorRingRadius: number;
  defaultCameraPos: Vec3;
  defaultCameraTarget: Vec3;
  /** Hero showcase camera (slightly tighter/heroic angle) */
  heroCameraPos: Vec3;
  heroCameraTarget: Vec3;
}

export interface FurnitureModelDefinition {
  meta: FurnitureMeta;
  parts: PartSpec[];
  steps: StepSpec[];
  buildTasks: BuildTask[];
  buildParts: () => Map<string, BuiltPartObject>;
  /** Optional real-world unboxing prep guide (Tools with workarounds + flat-lay Parts checklist) */
  prepGuide?: PrepGuide;
}

export type FurnitureArchetype =
  | 'step-stool'
  | 'four-leg-table'
  | 'round-tray-table'
  | 'cube-grid-shelf'
  | 'tall-bookcase'
  | 'drawer-chest'
  | 'cabinet-door'
  | 'utility-cart'
  | 'office-desk'
  | 'seating-chair';

export type FinishTone =
  | 'birch'
  | 'pine'
  | 'oak'
  | 'walnut'
  | 'black-brown'
  | 'bamboo'
  | 'white'
  | 'warm-grey'
  | 'sage'
  | 'ikea-blue'
  | 'terracotta'
  | 'charcoal'
  | 'steel'
  | 'linen';

export interface ParametricVisualRecipe {
  legStyle?: 'square' | 'tapered-round' | 'splayed-round' | 'sled-metal' | 't-frame-desk' | 'plinth' | 'casters' | 'pedestal';
  handleStyle?: 'none' | 'knob' | 'bar' | 'cutout' | 'bevel';
  topFinish?: FinishTone;
  accentFinish?: FinishTone;
  doorStyle?: 'solid' | 'framed-glass' | 'louver' | 'sliding';
  openBack?: boolean;
  hasGlass?: boolean;
  hasLowerShelf?: boolean;
  hasApron?: boolean;
  roundedTop?: boolean;
  hasCableTray?: boolean;
  hasMonitorRiser?: boolean;
  chairStyle?: 'dining-slat' | 'dining-solid' | 'armchair-lounge' | 'swivel-office' | 'bar-stool' | 'bench-shoe';
  shelves?: number;
  drawers?: number;
  doors?: number;
  cols?: number;
  rows?: number;
}

export interface ParametricBlueprint {
  archetype: FurnitureArchetype;
  /** Real-world dimensions in centimeters: [width, depth, height] */
  dimsCm: [number, number, number];
  finish: FinishTone;
  /** Optional contrasting secondary finish (e.g. charcoal steel frame, linen cushion, oak top) */
  accentFinish?: FinishTone;
  /** Optional frosted glass shelf/top flag (e.g. VITTSJÖ, BAGGEBO, glass cabinets) */
  hasGlass?: boolean;
  /** Optional structural variant hints */
  shelves?: number; // for tall-bookcase / utility-cart
  drawers?: number; // for drawer-chest / office-desk
  cols?: number; // for cube-grid-shelf
  rows?: number; // for cube-grid-shelf
  doors?: number; // for cabinet-door
  hasLowerShelf?: boolean; // for four-leg-table
  hasBackrest?: boolean; // for seating-chair
  hasArmrests?: boolean; // for seating-chair
  /** Fine-grained per-item visual recipe overrides */
  recipe?: ParametricVisualRecipe;
}

export interface IkeaCatalogItem {
  id: string;
  series: string;
  cnName: string;
  articleNumber: string;
  category: FurnitureCategory;
  categoryLabel: string;
  dimensions: string;
  material: string;
  priceCny?: number;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  swatchHex: string;
  summary: string;
  /** If this item has an interactive 3D workbench model, points to model id */
  playableModelId?: string;
  /** True for the 7 hand-crafted flagship models with custom bores/curves */
  isHandcrafted?: boolean;
  /** Parametric 3D blueprint so every catalog item can enter the 3D workbench */
  blueprint?: ParametricBlueprint;
  ikeaCnUrl: string;
}
