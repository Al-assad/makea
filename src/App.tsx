import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AssemblyWorkbench } from './components/AssemblyWorkbench';
import { CatalogHome } from './components/CatalogHome';
import { LandingHero } from './components/LandingHero';
import type { AppMode, ViewMode } from './types/furniture';
import { IKEA_CATALOG } from './data/ikeaCatalog';
import {
  DEFAULT_FURNITURE_ID,
  FURNITURE_MODEL_MAP,
  FURNITURE_MODELS,
  getFurnitureModelById,
} from './models';
import { useLocale } from './i18n';
import { localizeModel } from './i18n/localizeModel';
import { soundEngine } from './utils/sound';

const VIEW_STORAGE_KEY = 'makea_view_mode_v1';
const SOUND_STORAGE_KEY = 'makea_sound_enabled_v1';
const LEGACY_VIEW_KEYS = ['makea_visual_preference', 'flatpack_visual_preference'];
const LANDING_MODEL_IDS = ['billy', 'bekvam', 'fjallbo', 'raskog'];
const COMPLETED_STORAGE_KEY = 'makea_completed_v1';
const LEGACY_COMPLETED_STORAGE_KEY = 'flatpack_completed_v1';

interface RouteState {
  view: 'landing' | 'catalog' | 'workbench';
  modelId: string;
  mode: AppMode;
}

function parseHashRoute(): RouteState {
  if (typeof window === 'undefined') {
    return { view: 'landing', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
  }
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'catalog') {
    return { view: 'catalog', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
  }
  const [segment, id, modeSeg] = hash.split('/');
  const model = segment === 'studio' && id ? getFurnitureModelById(id, IKEA_CATALOG) : undefined;
  if (model) {
    const mode: AppMode = modeSeg === 'guide' || modeSeg === 'build' ? modeSeg :
      modeSeg === 'unpack' && model.prepGuide ? 'unpack' : 'inspect';
    return { view: 'workbench', modelId: id, mode };
  }
  return { view: 'landing', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
}

function loadViewPreference(): ViewMode | null {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === 'solid' || saved === 'sketch' || saved === 'xray') return saved;
    for (const key of LEGACY_VIEW_KEYS) {
      const legacy = window.localStorage.getItem(key);
      if (legacy === 'line-manual') return 'sketch';
      if (legacy === 'matte-wood') return 'solid';
    }
  } catch {
    // The current session can still use the default for each route.
  }
  return null;
}

function loadSoundPreference() {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function loadCompletedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      window.localStorage.getItem(COMPLETED_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_COMPLETED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function App() {
  const { locale } = useLocale();
  const [route, setRoute] = useState<RouteState>(parseHashRoute);
  const [viewPreference, setViewPreference] = useState(loadViewPreference);
  const viewMode = viewPreference ?? (
    route.view === 'workbench' && (route.mode === 'unpack' || route.mode === 'guide') ? 'sketch' : 'solid'
  );
  const changeViewMode = useCallback((value: ViewMode) => {
    setViewPreference(value);
    try { window.localStorage.setItem(VIEW_STORAGE_KEY, value); } catch { /* session preference still applies */ }
  }, []);
  const [soundOn, setSoundOn] = useState(loadSoundPreference);
  const [completedIds, setCompletedIds] = useState<string[]>(loadCompletedIds);

  useEffect(() => {
    soundEngine.setEnabled(soundOn);
    try { window.localStorage.setItem(SOUND_STORAGE_KEY, String(soundOn)); } catch { /* session preference still applies */ }
  }, [soundOn]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const markCompleted = useCallback((modelId: string) => {
    setCompletedIds((prev) => {
      if (prev.includes(modelId)) return prev;
      const next = [...prev, modelId];
      try {
        window.localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const navigate = useCallback((hash: string) => {
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute(parseHashRoute());
  }, []);

  const enterCatalog = useCallback(() => navigate('#/catalog'), [navigate]);
  const backToLanding = useCallback(() => navigate('#/'), [navigate]);
  const enterWorkbench = useCallback((modelId: string, mode: AppMode) => {
    const model = getFurnitureModelById(modelId, IKEA_CATALOG) ?? FURNITURE_MODEL_MAP[DEFAULT_FURNITURE_ID];
    const validMode = mode === 'unpack' && !model.prepGuide ? 'inspect' : mode;
    navigate(`#/studio/${model.meta.id}/${validMode}`);
  }, [navigate]);

  const rawWorkbenchModel = useMemo(() => {
    if (route.view !== 'workbench') return null;
    return (
      getFurnitureModelById(route.modelId, IKEA_CATALOG) ??
      FURNITURE_MODEL_MAP[DEFAULT_FURNITURE_ID]
    );
  }, [route.view, route.modelId]);

  const activeWorkbenchModel = useMemo(() => rawWorkbenchModel && localizeModel(rawWorkbenchModel, locale), [rawWorkbenchModel, locale]);
  const localizedModels = useMemo(() => FURNITURE_MODELS.map((model) => localizeModel(model, locale)), [locale]);

  const previewModels = useMemo(
    () => LANDING_MODEL_IDS.map((id) => localizeModel(FURNITURE_MODEL_MAP[id], locale)),
    [locale],
  );
  const toggleSound = useCallback(() => {
    const next = !soundOn;
    // Resume audio inside the button or keyboard gesture.
    soundEngine.setEnabled(next);
    setSoundOn(next);
    if (next) soundEngine.playUiPress();
  }, [soundOn]);

  if (route.view === 'workbench' && activeWorkbenchModel) {
    return (
      <AssemblyWorkbench
        model={activeWorkbenchModel}
        allModels={localizedModels}
        initialMode={route.mode}
        viewMode={viewMode}
        onChangeViewMode={changeViewMode}
        onModeChange={(mode) => enterWorkbench(activeWorkbenchModel.meta.id, mode)}
        soundOn={soundOn}
        onToggleSound={toggleSound}
        isCompleted={completedIds.includes(activeWorkbenchModel.meta.id)}
        onCompleteBuild={() => markCompleted(activeWorkbenchModel.meta.id)}
        onSelectModel={(id) => enterWorkbench(id, route.mode)}
        onBackHome={enterCatalog}
      />
    );
  }

  if (route.view === 'landing') {
    return (
      <LandingHero
        previewModels={previewModels}
        viewMode={viewMode}
        onChangeViewMode={changeViewMode}
        soundOn={soundOn}
        onToggleSound={toggleSound}
        completedCount={completedIds.length}
        totalCount={IKEA_CATALOG.length}
        onEnterCatalog={enterCatalog}
        onTryBilly={() => enterWorkbench('billy', 'unpack')}
        onEnterModel={enterWorkbench}
      />
    );
  }

  return (
    <CatalogHome
      flagshipModels={FURNITURE_MODELS}
      viewMode={viewMode}
      onChangeViewMode={changeViewMode}
      catalog={IKEA_CATALOG}
      completedIds={completedIds}
      soundOn={soundOn}
      onToggleSound={toggleSound}
      onEnterWorkbench={enterWorkbench}
      onBackLanding={backToLanding}
    />
  );
}

export default App;
