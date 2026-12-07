# Contributing to MAKEA

Thank you for your interest in contributing to **MAKEA**! Whether you are adding a new procedural 3D furniture model, upgrading an existing parametric catalog item to a handcrafted bespoke model, fixing a bug, or improving translations, this guide will help you get started.

---

## Development Setup

1. **Fork & clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/makea.git
   cd makea
   ```
2. **Install dependencies** (Node.js 20+ recommended):
   ```bash
   npm install
   ```
3. **Start the dev server**:
   ```bash
   npm run dev
   ```
   The app will be available at `http://localhost:5173`.
4. **Verify type-checking & production build** before opening a PR:
   ```bash
   npm run build
   ```

---

## How to Add a New Procedural 3D Furniture Model

MAKEA uses two tiers of 3D models:
- **Handcrafted bespoke models** (`src/models/*.ts`, currently 115 models) — custom Three.js geometry, bores, hardware, step-by-step floor postures, and tactile build tasks.
- **Parametric models** (`src/models/parametricFactory.ts`) — automatically generated from a `ParametricBlueprint` in `src/data/ikeaCatalog.ts`.

Follow the steps below to add a new handcrafted bespoke model (or upgrade an existing catalog item from parametric to bespoke).

### Step 1: Create the Model File in `src/models/`

Create a new TypeScript file at `src/models/<modelName>.ts` (camelCase filename, e.g., `src/models/lack.ts` or `src/models/kallax.ts`).

Your file should export a `FurnitureModelDefinition` (defined in `src/types/furniture.ts`), either as a constant (e.g. `export const myModel: FurnitureModelDefinition = { ... }`) or a builder function (e.g. `export function buildMyModel(): FurnitureModelDefinition`).

Key fields of `FurnitureModelDefinition`:
- **`meta`** (`FurnitureMeta`): `id`, `series`, `cnName`, `subtitle`, `articleNumber`, `category`, `categoryLabel`, `dimensions`, `materialSummary`, `difficulty`, `estimatedMinutes`, `partCount`, `hardwareCount`, `tagline`, `swatchHex`, `floorRingRadius`, and camera positions (`defaultCameraPos`, `defaultCameraTarget`, `heroCameraPos`, `heroCameraTarget`).
- **`parts`** (`PartSpec[]`): Every structural part and hardware piece with its `assembledPos`, `assembledRot`, `explodeOffset`, `approachOffset`, `stepIndex`, and optional `unpackPos`/`unpackRot`.
- **`steps`** (`StepSpec[]`): Ordered assembly/disassembly guide steps (`partIds`, `cameraPos`, `cameraTarget`, optional `stagePose`, `partOverrides`, `hardwareBadge`, `needItems`, `caution`, `loupe`, `callouts`).
- **`buildTasks`** (`BuildTask[]`): Hands-on interactive build tasks using one of the 6 supported mechanics (`snap`, `screw`, `tap-hammer`, `slide-track`, `cam-lock`, `click-latch`).
- **`buildParts()`**: Returns `Map<string, BuiltPartObject>` built with Three.js geometries and shared helpers from `src/three/materials.ts` (`createStudioMaterialPalette`, `finalizeBuiltPart`) and `src/models/panelGeometry.ts` (`buildPanelPart`, `buildCamFastener`, `createPanelGeometry`).
- **`prepGuide`** *(optional)*: Unboxing tools checklist and flat-lay parts checklist for Unpack mode.

> **Tip**: Check `src/models/lack.ts` for a clean, self-contained reference implementation with all features (`prepGuide`, `stagePose`, `buildTasks`, and custom geometry).

### Step 2: Register the Model in `src/models/index.ts`

Keep the initial bundle slim by registering new bespoke models as **lazy-loaded chunks**:

1. Add a dynamic import loader entry in `rawLoaders` in `src/models/index.ts`:
   ```ts
   'my-model-id': () => import('./myModel').then((m) => m.myModel),
   ```
   *(Use the catalog item's `id` or `playableModelId` as the key.)*
2. Append `'my-model-id'` to `ALL_BESPOKE_IDS` in `src/models/index.ts` so it appears in the workbench flagship switcher.

> Only the 5 landing-hero showcase models belong in `EAGER_BESPOKE_MODELS`. All other models should be added to `rawLoaders`.

### Step 3: Add or Link the Entry in `src/data/ikeaCatalog.ts`

- **If adding a brand-new furniture item**: Add a new `CatalogEntry` object to the `items` array in `src/data/ikeaCatalog.ts` with its `id`, `series`, `cnName`, `articleNumber`, `category`, `material`, `difficulty`, `estimatedMinutes`, `swatchHex`, `summary`, `isHandcrafted: true`, `blueprint`, and `ikeaCnUrl`.
- **If upgrading an existing catalog item**: Find the item in `src/data/ikeaCatalog.ts`, set `isHandcrafted: true`, and make sure its `id` (or `playableModelId`) matches the key you registered in `src/models/index.ts`.

### Step 4: Localization (`src/i18n/`) *(Optional but Appreciated)*

MAKEA supports 6 locales (`zh-CN`, `en`, `ja`, `ko`, `de`, `sv`). The source text in model files is Chinese (`zh-CN`), and `src/i18n/localizeModel.ts` applies locale patches for other languages:
- Add model-specific overrides in `src/i18n/flagshipLocale.ts` if needed.
- Catalog-level metadata localization lives in `src/i18n/catalogLocale.ts`.

### Step 5: Generate the Catalog Thumbnail

Catalog cards display pre-rendered `.webp` thumbnails stored at `src/assets/thumbnails/<id>.webp`.

If you have Playwright and Google Chrome installed locally, you can regenerate thumbnails with:

```bash
node scripts/generate-thumbnails.mjs
```

The script boots a temporary Vite server, renders every model via `src/three/thumbnailRenderer.ts`, and writes `src/assets/thumbnails/<id>.webp`.

### Step 6: Test Locally

Run `npm run dev` and open your model directly via hash route:
- `http://localhost:5173/#/studio/<your-model-id>/inspect` — Check proportions, materials, X-Ray view, and exploded offsets.
- `http://localhost:5173/#/studio/<your-model-id>/guide` — Step through both **Assemble** and **Disassemble** directions.
- `http://localhost:5173/#/studio/<your-model-id>/build` — Complete every interactive build task end-to-end.
- `http://localhost:5173/#/catalog` — Verify the catalog card, category filter, and thumbnail.

---

## Pull Request Guidelines

- Run `npm run build` (`tsc && vite build`) and ensure it succeeds with zero errors or TypeScript warnings.
- Keep PRs focused — one new model or one logical change per PR is ideal.
- Include screenshots or a short screen recording for visual or 3D model changes.
- Respect the project's scope: do not commit external copyrighted 3D assets or scraped binaries; all geometry must be procedural Three.js code.
