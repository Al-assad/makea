import type * as THREE from 'three';

export type PartCategory = 'frame' | 'rail' | 'step' | 'panel' | 'leg' | 'hardware';

export type Vec3 = [number, number, number];

export type VisualStyle = 'matte-wood' | 'line-manual';

export type FurnitureCategory =
  | 'stool'
  | 'table'
  | 'storage'
  | 'shelf'
  | 'chair'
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
}

export interface StepSpec {
  index: number;
  title: string;
  disassembleTitle: string;
  description: string;
  disassembleDescription: string;
  tip: string;
  partIds: string[];
  hardwareSummary: string;
  cameraPos: Vec3;
  cameraTarget: Vec3;
  usesAllenKey?: boolean;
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
