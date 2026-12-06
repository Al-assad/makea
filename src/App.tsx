import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AssemblyWorkbench } from './components/AssemblyWorkbench';
import { CatalogHome } from './components/CatalogHome';
import type { AppMode, VisualStyle } from './types/furniture';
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

const VISUAL_STORAGE_KEY = 'makea_visual_preference';
const LEGACY_VISUAL_STORAGE_KEY = 'flatpack_visual_preference';
const COMPLETED_STORAGE_KEY = 'makea_completed_v1';
const LEGACY_COMPLETED_STORAGE_KEY = 'flatpack_completed_v1';

interface RouteState {
  view: 'home' | 'workbench';
  modelId: string;
  mode: AppMode;
}

function parseHashRoute(): RouteState {
  if (typeof window === 'undefined') {
    return { view: 'home', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
  }
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash) {
    return { view: 'home', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
  }
  const [segment, id, modeSeg] = hash.split('/');
  const model = segment === 'studio' && id ? getFurnitureModelById(id, IKEA_CATALOG) : undefined;
  if (model) {
    const mode: AppMode = modeSeg === 'guide' || modeSeg === 'build' ? modeSeg :
      modeSeg === 'unpack' && model.prepGuide ? 'unpack' : 'inspect';
    return { view: 'workbench', modelId: id, mode };
  }
  return { view: 'home', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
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
  const [visualPreference, setVisualPreference] = useState<VisualStyle | null>(() => {
    try {
      const value =
        window.localStorage.getItem(VISUAL_STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_VISUAL_STORAGE_KEY);
      return value === 'line-manual' || value === 'matte-wood' ? value : null;
    } catch {
      return null;
    }
  });
  const changeVisualPreference = useCallback((value: VisualStyle) => {
    setVisualPreference(value);
    try { window.localStorage.setItem(VISUAL_STORAGE_KEY, value); } catch { /* session preference still applies */ }
  }, []);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [completedIds, setCompletedIds] = useState<string[]>(loadCompletedIds);

  useEffect(() => {
    soundEngine.enabled = soundOn;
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

  const enterWorkbench = useCallback((modelId: string, mode: AppMode) => {
    const resolved = getFurnitureModelById(modelId, IKEA_CATALOG);
    const validId = resolved ? resolved.meta.id : DEFAULT_FURNITURE_ID;
    const validMode = mode === 'unpack' && !resolved?.prepGuide ? 'inspect' : mode;
    const nextHash = `#/studio/${validId}/${validMode}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute({ view: 'workbench', modelId: validId, mode: validMode });
  }, []);

  const selectModelInWorkbench = useCallback((modelId: string) => {
    const resolved = getFurnitureModelById(modelId, IKEA_CATALOG);
    const validId = resolved ? resolved.meta.id : DEFAULT_FURNITURE_ID;
    setRoute((prev) => {
      const mode = prev.mode === 'unpack' && !resolved?.prepGuide ? 'inspect' : prev.mode;
      const nextHash = `#/studio/${validId}/${mode}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      return { view: 'workbench', modelId: validId, mode };
    });
  }, []);

  const backHome = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setRoute((prev) => ({ ...prev, view: 'home' }));
  }, []);

  const rawWorkbenchModel = useMemo(() => {
    if (route.view !== 'workbench') return null;
    return (
      getFurnitureModelById(route.modelId, IKEA_CATALOG) ??
      FURNITURE_MODEL_MAP[DEFAULT_FURNITURE_ID]
    );
  }, [route.view, route.modelId]);

  const activeWorkbenchModel = useMemo(() => rawWorkbenchModel && localizeModel(rawWorkbenchModel, locale), [rawWorkbenchModel, locale]);
  const localizedModels = useMemo(() => FURNITURE_MODELS.map((model) => localizeModel(model, locale)), [locale]);

  if (route.view === 'workbench' && activeWorkbenchModel) {
    return (
      <AssemblyWorkbench
        model={activeWorkbenchModel}
        allModels={localizedModels}
        initialMode={route.mode}
        visualPreference={visualPreference}
        onVisualPreference={changeVisualPreference}
        onModeChange={(mode) => enterWorkbench(activeWorkbenchModel.meta.id, mode)}
        soundOn={soundOn}
        onToggleSound={() => setSoundOn((v) => !v)}
        isCompleted={completedIds.includes(activeWorkbenchModel.meta.id)}
        onCompleteBuild={() => markCompleted(activeWorkbenchModel.meta.id)}
        onSelectModel={selectModelInWorkbench}
        onBackHome={backHome}
      />
    );
  }

  return (
    <CatalogHome
      flagshipModels={FURNITURE_MODELS}
      visualStyle={visualPreference ?? 'matte-wood'}
      onVisualPreference={changeVisualPreference}
      catalog={IKEA_CATALOG}
      completedIds={completedIds}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onEnterWorkbench={enterWorkbench}
    />
  );
}

export default App;
