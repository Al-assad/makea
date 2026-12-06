import type { FurnitureModelDefinition, StageCallout } from '../types/furniture';
import { BILLY_LOCALES } from './billyLocale';
import { localizeCategory } from './catalogLocale';
import { getFlagshipLocalePatch } from './flagshipLocale';
import { hasSourceText, localizeParametricModel } from './parametricLocale';
import type { Locale } from './types';

export function localizeModel(model: FurnitureModelDefinition, locale: Locale): FurnitureModelDefinition {
  if (locale === 'zh-CN') return model;

  const patch = model.meta.id === 'billy' ? BILLY_LOCALES[locale] : getFlagshipLocalePatch(model, locale);
  const localized = localizeParametricModel(model, locale);
  if (!patch) return localized;

  const parts = localized.parts.map((part) => {
    const override = patch.parts?.[part.id] ?? patch.resolvePart?.(part.id, part.enName);
    return override ? { ...part, ...override } : part;
  });
  const partNames = new Map(parts.map(({ id, name }) => [id, name]));
  function callouts(source: StageCallout[] | undefined, fallback: StageCallout[] | undefined) {
    return source?.map((callout, index) => ({
      ...callout,
      text: hasSourceText(callout.text)
        ? (callout.partIds?.map((id) => partNames.get(id)).find(Boolean) ?? fallback?.[index]?.text ?? callout.id)
        : callout.text,
      sub: callout.sub && hasSourceText(callout.sub) ? fallback?.[index]?.sub : callout.sub,
    }));
  }

  const steps = localized.steps.map((step, index) => {
    const original = model.steps[index];
    const override = patch.steps?.[step.index];
    const projected = callouts(original.callouts, step.callouts);
    if (!override) return { ...step, callouts: projected };
    const { cautionText, loupeCaption, hardwareBadgeLabel, needItems, ...copy } = override;
    return {
      ...step,
      ...copy,
      callouts: projected,
      caution: step.caution && { ...step.caution, text: cautionText ?? step.caution.text },
      loupe: step.loupe && { ...step.loupe, caption: loupeCaption ?? step.loupe.caption },
      hardwareBadge: step.hardwareBadge && { ...step.hardwareBadge, label: hardwareBadgeLabel ?? step.hardwareBadge.label },
      needItems: step.needItems?.map((need, i) => ({ ...need, ...needItems?.[i] })),
    };
  });
  const prep = localized.prepGuide;
  const prepPatch = patch.prepGuide;
  const prepGuide = prep && {
    ...prep,
    floorSpace: prepPatch?.floorSpace ?? prep.floorSpace,
    people: prepPatch?.people ?? prep.people,
    notInBoxNote: prepPatch?.notInBoxNote ?? prep.notInBoxNote,
    tools: prep.tools.map((tool) => ({ ...tool, ...prepPatch?.tools?.[tool.id] })),
    checklist: prep.checklist.map((row) => ({ ...row, ...prepPatch?.checklist?.[row.id] })),
    unpackCallouts: callouts(model.prepGuide?.unpackCallouts, prep.unpackCallouts) ?? prep.unpackCallouts,
  };

  return {
    ...localized,
    meta: { ...localized.meta, ...patch.meta, id: model.meta.id, categoryLabel: localizeCategory(model.meta.category, locale) },
    parts, steps, prepGuide,
    buildTasks: localized.buildTasks.map((task) => ({ ...task, ...patch.buildTasks?.[task.id] })),
    buildParts: model.buildParts,
  };
}
