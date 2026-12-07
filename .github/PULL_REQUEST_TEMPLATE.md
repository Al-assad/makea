## Summary

Briefly describe what this pull request changes and why.

## Type of Change

- [ ] New procedural 3D furniture model
- [ ] Enhancement / UI / interaction improvement
- [ ] Bug fix
- [ ] Localization (`src/i18n/`)
- [ ] Documentation / tooling

## Model Checklist (if adding or updating a 3D model)

- [ ] Added model file in `src/models/<modelName>.ts` exporting a `FurnitureModelDefinition`
- [ ] Registered in `src/models/index.ts` (`rawLoaders` and `ALL_BESPOKE_IDS`)
- [ ] Added or linked catalog entry in `src/data/ikeaCatalog.ts`
- [ ] Added localization entries in `src/i18n/` (if applicable)
- [ ] Generated/updated `.webp` thumbnail in `src/assets/thumbnails/` (if applicable)

## Verification

- [ ] `npm run build` passes with zero TypeScript or Vite errors
- [ ] Tested locally in `npm run dev` (Inspect, Guide, and Build modes, plus Solid & X-Ray views)

## Screenshots / Screen Recording

Attach before/after screenshots or a short clip for visual or 3D model changes.
