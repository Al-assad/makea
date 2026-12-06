import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AssemblyWorkbench } from './components/AssemblyWorkbench';
import { CatalogHome } from './components/CatalogHome';
import type { AppMode } from './components/FurnitureViewport';
import { IKEA_CATALOG } from './data/ikeaCatalog';
import {
  DEFAULT_FURNITURE_ID,
  FURNITURE_MODEL_MAP,
  FURNITURE_MODELS,
  getFurnitureModelById,
} from './models';
import { soundEngine } from './utils/sound';

const COMPLETED_STORAGE_KEY = 'flatpack_completed_v1';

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
  if (segment === 'studio' && id && getFurnitureModelById(id, IKEA_CATALOG)) {
    const mode: AppMode =
      modeSeg === 'guide' || modeSeg === 'build' ? modeSeg : 'inspect';
    return { view: 'workbench', modelId: id, mode };
  }
  return { view: 'home', modelId: DEFAULT_FURNITURE_ID, mode: 'build' };
}

function loadCompletedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function App() {
  const [route, setRoute] = useState<RouteState>(parseHashRoute);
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
    const nextHash = `#/studio/${validId}/${mode}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute({ view: 'workbench', modelId: validId, mode });
  }, []);

  const selectModelInWorkbench = useCallback((modelId: string) => {
    const resolved = getFurnitureModelById(modelId, IKEA_CATALOG);
    const validId = resolved ? resolved.meta.id : DEFAULT_FURNITURE_ID;
    setRoute((prev) => {
      const nextHash = `#/studio/${validId}/${prev.mode}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      return { view: 'workbench', modelId: validId, mode: prev.mode };
    });
  }, []);

  const backHome = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setRoute((prev) => ({ ...prev, view: 'home' }));
  }, []);

  const activeWorkbenchModel = useMemo(() => {
    if (route.view !== 'workbench') return null;
    return (
      getFurnitureModelById(route.modelId, IKEA_CATALOG) ??
      FURNITURE_MODEL_MAP[DEFAULT_FURNITURE_ID]
    );
  }, [route.view, route.modelId]);

  if (route.view === 'workbench' && activeWorkbenchModel) {
    return (
      <AssemblyWorkbench
        model={activeWorkbenchModel}
        allModels={FURNITURE_MODELS}
        initialMode={route.mode}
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
      catalog={IKEA_CATALOG}
      completedIds={completedIds}
      soundOn={soundOn}
      onToggleSound={() => setSoundOn((v) => !v)}
      onEnterWorkbench={enterWorkbench}
    />
  );
}

export default App;
