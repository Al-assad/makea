# MAKEA

**一个基于 React、Three.js、Vite 与 TypeScript 构建的宜家风格可玩 3D 程序化家具拼装工作室。**

[English](./README.md) · [中文](./README.zh-CN.md)

[![在线体验](https://img.shields.io/badge/Live_Demo-makea.pages.dev-0058a3?logo=cloudflarepages&logoColor=white)](https://makea.pages.dev)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![CI](https://github.com/Al-assad/makea/actions/workflows/ci.yml/badge.svg)](https://github.com/Al-assad/makea/actions/workflows/ci.yml)

<p align="center">
  <a href="https://makea.pages.dev">
    <img src="./docs/screenshots/hero-zh.webp" alt="MAKEA — 可玩 3D 家具拼装工作室" width="100%" />
  </a>
</p>

## 在线体验

**[立即体验 MAKEA → https://makea.pages.dev](https://makea.pages.dev)**

| 266 款 3D 家具货架 | 交互式 3D 拼装工坊 |
| :---: | :---: |
| ![MAKEA 货架](./docs/screenshots/catalog-zh.webp) | ![MAKEA 拼装工坊](./docs/screenshots/studio-zh.webp) |

---

## 核心特性

- **266 款可交互 3D 家具**：覆盖 7 大品类（凳子、桌几、储物、书架与搁架、椅子、沙发、书桌与办公），包含 **115 款手工精雕程序化 Three.js 模型**与**参数化 3D 工厂**（`src/models/parametricFactory.ts`），图鉴中的每一款家具都可以进入 3D 工作台拆解与拼装。
- **100% 程序化几何建模**：无需下载外部 `.glb`/`.gltf` 模型文件，所有板件、木销、偏心轮、螺杆、弯木框架与软垫均由 Three.js 代码实时生成，并通过动态 `import()` 按需分包加载（`src/models/index.ts`）。
- **四大工作台模式**：
  - **结构透视（Inspect）**：平滑爆炸图滑块、360° 轨道视角与单件尺寸/材质查看。
  - **图解步骤（Guide）**：支持组装与拆卸双向切换，包含地面摆放姿态、3D 标注气泡、五金数量徽章与细节放大镜（Loupe）。
  - **动手拼装（Build）**：六种触感交互机制（`snap` 吸附、`screw` 拧紧、`tap-hammer` 敲击、`slide-track` 滑轨推入、`cam-lock` 锁紧偏心轮、`click-latch` 卡扣），配合键盘快捷键与 Web Audio 合成音效。
  - **开箱清点（Unpack）**：平铺板件与五金清单、工具准备与替代方案提示（针对配置了 `prepGuide` 的模型）。
- **实体 / X 光双视图**：随时在哑光木纹实体模式与半透明技术线框（X-Ray）模式间切换。
- **6 语言国际化（i18n）**：原生支持简体中文（`zh-CN`）、English（`en`）、日本語（`ja`）、한국어（`ko`）、Deutsch（`de`）、Svenska（`sv`）。
- **本地进度记录**：通过 `localStorage` 自动保存已拼装完成的家具记录、视图偏好与音效开关。

---

## 快速开始

### 环境要求

- **Node.js 20+**（推荐）
- **npm**

### 本地开发

```bash
# 1. 克隆仓库
git clone https://github.com/Al-assad/makea.git
cd makea

# 2. 安装依赖
npm install

# 3. 启动开发服务器（http://localhost:5173）
npm run dev
```

### 构建与预览

```bash
# TypeScript 类型检查并构建生产产物（输出到 dist/）
npm run build

# 本地预览生产构建（http://localhost:4173）
npm run preview
```

---

## 技术栈

- **前端框架**：[React 18](https://react.dev/) + [TypeScript 5](https://www.typescriptlang.org/) + [Lucide React](https://lucide.dev/)
- **3D 渲染**：[Three.js](https://threejs.org/)（`three@0.170`）
- **构建工具**：[Vite 6](https://vite.dev/)
- **字体**：`@fontsource/plus-jakarta-sans`
- **部署**：纯静态单页应用，可直接部署到 Cloudflare Pages（构建命令 `npm run build`，输出目录 `dist`）

---

## 项目结构

```text
makea/
├── index.html                  # 应用入口 HTML
├── scripts/
│   └── generate-thumbnails.mjs # 通过 Vite + Playwright 批量渲染 WebP 缩略图
├── src/
│   ├── App.tsx                 # Hash 路由（#/, #/catalog, #/studio/:id/:mode）
│   ├── assets/thumbnails/      # 预渲染的 266 张 .webp 目录缩略图
│   ├── components/             # LandingHero、CatalogHome、AssemblyWorkbench、3D 视口
│   ├── data/
│   │   ├── ikeaCatalog.ts      # 266 款家具目录元数据与参数化蓝图
│   │   └── parametricRecipes.ts# 参数化外观配方
│   ├── i18n/                   # 6 语言 UI 与模型文本本地化（zh-CN, en, ja, ko, de, sv）
│   ├── models/
│   │   ├── index.ts            # 手工模型注册表（首屏预加载 + 懒加载）与参数化回退
│   │   ├── parametricFactory.ts# 参数化 3D 家具生成器
│   │   ├── panelGeometry.ts    # 通用板件、孔位与偏心轮几何构建工具
│   │   └── *.ts                # 115 个手工精雕程序化 3D 家具模型
│   ├── three/                  # 材质调色板、几何工具与缩略图渲染器
│   ├── types/furniture.ts      # 核心 TypeScript 类型定义
│   └── utils/sound.ts          # Web Audio API 程序化交互音效
└── .github/                    # GitHub Actions CI、Issue 模板与 PR 模板
```

---

## 参与贡献

欢迎提交 Pull Request —— 无论是新增程序化 3D 家具模型、将参数化目录项升级为手工精雕模型，还是完善多语言翻译！

请查阅 **[CONTRIBUTING.md](./CONTRIBUTING.md)**，了解开发环境配置以及新增 3D 家具模型的完整步骤。

---

## 商标免责声明

**MAKEA** 是一个独立的非商业开源项目，仅用于学习交流与交互式 3D 可视化展示。本项目与 **Inter IKEA Systems B.V.** 及其关联公司**无任何隶属、授权、赞助或官方合作关系**。

目录中提及的所有产品名称、系列名称、货号与商标均归其各自权利人所有，此处仅作识别与参考之用。

---

## 开源协议

本项目基于 [GNU Affero General Public License v3.0 (AGPL-3.0)](./LICENSE) 开源。Copyright © 2026 Linying Assad.

任何基于本项目的修改或衍生版本（包括仅以网页服务形式部署上线，不分发安装包的情况）均须同样以 AGPL-3.0 协议开源。如需闭源商业授权，请联系作者。
