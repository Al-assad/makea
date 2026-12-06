import type {
  FurnitureCategory,
  FurnitureModelDefinition,
  IkeaCatalogItem,
} from '../types/furniture';

export type Locale = 'zh-CN' | 'en' | 'ja' | 'ko' | 'de' | 'sv';

export const SUPPORTED_LOCALES: readonly Locale[] = [
  'zh-CN',
  'en',
  'ja',
  'ko',
  'de',
  'sv',
] as const;

export interface LocaleInfo {
  code: Locale;
  nativeName: string;
  shortLabel: string;
  htmlLang: string;
}

export const LOCALE_META: Record<Locale, LocaleInfo> = {
  'zh-CN': {
    code: 'zh-CN',
    nativeName: '简体中文',
    shortLabel: '中文',
    htmlLang: 'zh-CN',
  },
  en: {
    code: 'en',
    nativeName: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
  },
  ja: {
    code: 'ja',
    nativeName: '日本語',
    shortLabel: '日本語',
    htmlLang: 'ja',
  },
  ko: {
    code: 'ko',
    nativeName: '한국어',
    shortLabel: '한국어',
    htmlLang: 'ko',
  },
  de: {
    code: 'de',
    nativeName: 'Deutsch',
    shortLabel: 'DE',
    htmlLang: 'de',
  },
  sv: {
    code: 'sv',
    nativeName: 'Svenska',
    shortLabel: 'SV',
    htmlLang: 'sv',
  },
};

export type NonSourceLocale = Exclude<Locale, 'zh-CN'>;

export interface PartLocaleOverride {
  name?: string;
  material?: string;
  tip?: string;
  disassembleTip?: string;
}

export interface StepNeedLocaleOverride {
  name?: string;
  spec?: string;
  qty?: string;
}

export interface StepLocaleOverride {
  title?: string;
  disassembleTitle?: string;
  description?: string;
  disassembleDescription?: string;
  tip?: string;
  disassembleTip?: string;
  hardwareSummary?: string;
  cautionText?: string;
  loupeCaption?: string;
  hardwareBadgeLabel?: string;
  needItems?: StepNeedLocaleOverride[];
}

export interface BuildTaskLocaleOverride {
  label?: string;
  sublabel?: string;
  hardwareHint?: string;
}

export interface PrepGuideLocaleOverride {
  floorSpace?: string;
  people?: string;
  notInBoxNote?: string;
  tools?: Record<string, { name: string; workaround: string }>;
  checklist?: Record<string, { name: string; spec?: string }>;
}

export interface ModelLocalePatch {
  meta?: {
    cnName?: string;
    subtitle?: string;
    categoryLabel?: string;
    materialSummary?: string;
    tagline?: string;
  };
  prepGuide?: PrepGuideLocaleOverride;
  /** Exact partId overrides */
  parts?: Record<string, PartLocaleOverride>;
  /** Optional dynamic resolver for repetitive hardware IDs (e.g. billy-dowel-*, billy-nail-*) */
  resolvePart?: (partId: string, enName: string) => PartLocaleOverride | undefined;
  steps?: Record<number, StepLocaleOverride>;
  buildTasks?: Record<string, BuildTaskLocaleOverride>;
}

export type LocalizedCatalogItem = IkeaCatalogItem & {
  /** Localized display title without duplicating Swedish series name in non-Chinese locales */
  localizedName: string;
  localizedCategory: string;
  localizedMaterial: string;
  localizedSummary: string;
  localizedDifficulty: string;
};

export type CategoryLocaleMap = Record<Locale, Record<FurnitureCategory, string>>;

export type ModelLocalizer = (
  model: FurnitureModelDefinition,
  locale: Locale,
) => FurnitureModelDefinition;
