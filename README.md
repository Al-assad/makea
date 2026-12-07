# MAKEA

**A playable 3D IKEA-inspired procedural furniture assembly studio built with React, Three.js, Vite, and TypeScript.**

[English](./README.md) · [中文](./README.zh-CN.md)

[![Live Demo](https://img.shields.io/badge/Live_Demo-makea.pages.dev-0058a3?logo=cloudflarepages&logoColor=white)](https://makea.pages.dev)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![CI](https://github.com/Al-assad/makea/actions/workflows/ci.yml/badge.svg)](https://github.com/Al-assad/makea/actions/workflows/ci.yml)

<p align="center">
  <a href="https://makea.pages.dev">
    <img src="./docs/screenshots/hero-en.webp" alt="MAKEA — Playable 3D Furniture Assembly Studio" width="100%" />
  </a>
</p>

## Live Demo

**[Play MAKEA Live → https://makea.pages.dev](https://makea.pages.dev)**

| 266-Item 3D Catalog | Playable 3D Assembly Studio |
| :---: | :---: |
| ![MAKEA Catalog](./docs/screenshots/catalog-en.webp) | ![MAKEA Assembly Studio](./docs/screenshots/studio-en.webp) |

---

## Features

- **266 Playable 3D Furniture Items**: Browse 7 categories (Stools, Tables, Storage, Shelves, Chairs, Sofas, and Desks), powered by **115 handcrafted bespoke procedural Three.js models** plus a **parametric 3D factory** (`src/models/parametricFactory.ts`) so every catalog item can be opened in the 3D workbench.
- **100% Procedural Geometry**: Zero external `.glb`/`.gltf` model downloads — every panel, dowel, cam lock, screw, bentwood frame, and cushion is generated directly in Three.js with code-split lazy loading (`src/models/index.ts`).
- **Four Studio Modes**:
  - **Inspect**: Smooth exploded-view slider, 360° orbit camera, and per-part material & dimension inspection.
  - **Guide**: Step-by-step assemble and disassemble manual with floor postures, 3D callouts, hardware badges, and circular magnifying loupe close-ups.
  - **Build**: Tactile hands-on assembly with six interaction mechanics (`snap`, `screw`, `tap-hammer`, `slide-track`, `cam-lock`, `click-latch`), keyboard shortcuts, and synthesized Web Audio feedback.
  - **Unpack**: Flat-lay parts checklist and real-world tool preparation guide (for models with `prepGuide`).
- **Solid & X-Ray View Modes**: Toggle between matte studio shading and translucent technical X-Ray view at any time.
- **6-Language Internationalization (i18n)**: Built-in support for English (`en`), Simplified Chinese (`zh-CN`), Japanese (`ja`), Korean (`ko`), German (`de`), and Swedish (`sv`).
- **Local Progress Tracking**: Remembers completed builds, view preferences, and audio settings in `localStorage`.

---

## Quick Start

### Prerequisites

- **Node.js 20+** (recommended)
- **npm**

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/Al-assad/makea.git
cd makea

# 2. Install dependencies
npm install

# 3. Start the development server (http://localhost:5173)
npm run dev
```

### Build & Preview

```bash
# Type-check with TypeScript and build for production (outputs to dist/)
npm run build

# Preview the production build locally (http://localhost:4173)
npm run preview
```

---

## Tech Stack

- **UI**: [React 18](https://react.dev/) + [TypeScript 5](https://www.typescriptlang.org/) + [Lucide React](https://lucide.dev/)
- **3D Engine**: [Three.js](https://threejs.org/) (`three@0.170`)
- **Bundler**: [Vite 6](https://vite.dev/)
- **Typography**: `@fontsource/plus-jakarta-sans`
- **Deployment**: Static SPA ready for Cloudflare Pages (`npm run build` → `dist/`)

---

## Project Structure

```text
makea/
├── index.html                  # App entry HTML
├── scripts/
│   └── generate-thumbnails.mjs # Renders WebP thumbnails via Vite + Playwright
├── src/
│   ├── App.tsx                 # Hash routing (#/, #/catalog, #/studio/:id/:mode)
│   ├── assets/thumbnails/      # Pre-rendered .webp catalog thumbnails (266)
│   ├── components/             # LandingHero, CatalogHome, AssemblyWorkbench, 3D Viewport
│   ├── data/
│   │   ├── ikeaCatalog.ts      # 266-item catalog metadata & parametric blueprints
│   │   └── parametricRecipes.ts# Archetype visual recipes
│   ├── i18n/                   # 6-language UI & model localization (zh-CN, en, ja, ko, de, sv)
│   ├── models/
│   │   ├── index.ts            # Eager & lazy bespoke model registry + parametric fallback
│   │   ├── parametricFactory.ts# Parametric 3D furniture generator
│   │   ├── panelGeometry.ts    # Shared panel, bore & cam-fastener geometry helpers
│   │   └── *.ts                # 115 handcrafted procedural 3D furniture models
│   ├── three/                  # Materials palette, geometry builders & thumbnail renderer
│   ├── types/furniture.ts      # Core TypeScript types (FurnitureModelDefinition, PartSpec, etc.)
│   └── utils/sound.ts          # Procedural Web Audio API sound effects
└── .github/                    # CI workflow, issue templates, PR template
```

---

## Contributing

Contributions are welcome — especially new procedural 3D furniture models, bespoke upgrades to parametric items, and localization improvements!

Please read **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the full development setup and a step-by-step guide on creating and registering a new 3D furniture model.

---

## Trademark Disclaimer

**MAKEA** is an independent, non-commercial open-source project created for educational and interactive 3D visualization purposes. It is **not affiliated with, endorsed by, sponsored by, or officially connected to Inter IKEA Systems B.V.** or any of its subsidiaries.

All product names, series names, article numbers, and trademarks mentioned in the catalog are the property of their respective owners and are used solely for identification and reference.

---

## License

Licensed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](./LICENSE). Copyright © 2026 Linying Assad.

Any modified or derivative version—including hosted web deployments—must also be released as open source under AGPL-3.0. For commercial/proprietary licensing inquiries, please contact the author.
