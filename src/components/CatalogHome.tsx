/// <reference types="vite/client" />
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FurnitureViewport } from './FurnitureViewport';
import { PartIcon, getIconForFurniture } from './PartIcons';
import { BrandMark } from './BrandMark';
import { AuthorColophon, AuthorLinkButtons } from './AuthorLinks';
import { useLocale } from '../i18n';
import { localizeCatalogItem, localizeCategoryShort } from '../i18n/catalogLocale';
import { localizeModel } from '../i18n/localizeModel';
import type { LocalizedCatalogItem } from '../i18n/types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ViewModeToggle, viewModeToViewportProps } from './ViewModeToggle';
import { ScaleSlider } from './ScaleSlider';
import { MobileSheetHandle, useMobileViewport } from './MobileSheetHandle';
import {
  getFurnitureModelById,
  getLoadedFurnitureModelById,
  loadFurnitureModelById,
} from '../models';
import type {
  AppMode,
  ViewMode,
  FurnitureCategory,
  FurnitureModelDefinition,
  IkeaCatalogItem,
} from '../types/furniture';
import { soundEngine } from '../utils/sound';

interface CatalogHomeProps {
  flagshipModels: FurnitureModelDefinition[];
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  catalog: IkeaCatalogItem[];
  completedIds: string[];
  soundOn: boolean;
  onToggleSound: () => void;
  onEnterWorkbench: (modelId: string, mode: AppMode) => void;
  onBackLanding: () => void;
}

type FilterKey = 'all' | FurnitureCategory;

const FILTER_TABS: FilterKey[] = ['all', 'sofa', 'chair', 'stool', 'table', 'storage', 'shelf', 'desk'];

const PAGE_SIZE = 36;

interface IndicatorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function measureActiveTile(grid: HTMLDivElement): { tile: HTMLElement; rect: IndicatorRect } | null {
  const tile = grid.querySelector<HTMLElement>('.crate-tile.active');
  if (!tile) return null;
  const gridRect = grid.getBoundingClientRect();
  const tileRect = tile.getBoundingClientRect();
  const x = Math.round((tileRect.left - gridRect.left - grid.clientLeft) * 100) / 100;
  const y = Math.round((tileRect.top - gridRect.top - grid.clientTop) * 100) / 100;
  const w = Math.round(tileRect.width * 100) / 100;
  const h = Math.round(tileRect.height * 100) / 100;
  if (w <= 0 || h <= 0) return null;
  return { tile, rect: { x, y, w, h } };
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const thumbnails = import.meta.glob<string>('../assets/thumbnails/*.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});
const CrateTile: React.FC<{
  item: LocalizedCatalogItem;
  isSelected: boolean;
  isDone: boolean;
  onSelect: () => void;
}> = React.memo(({ item, isSelected, isDone, onSelect }) => {
  const { t } = useLocale();
  const targetId = item.playableModelId ?? item.id;
  const thumbUrl = thumbnails[`../assets/thumbnails/${targetId}.webp`];

  return (
    <button
      type="button"
      role="listitem"
      data-model-id={targetId}
      aria-current={isSelected ? 'true' : undefined}
      className={`crate-tile ${isSelected ? 'active' : ''} ${isDone ? 'done' : ''}`}
      onClick={onSelect}
    >
      <div className="crate-thumb">
        {isDone && (
          <span className="crate-done-stamp" title={t('completed')}>
            <Check size={11} strokeWidth={3} />
          </span>
        )}

        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={item.series}
            className="crate-3d-render"
            loading="lazy" decoding="async"
            draggable={false}
          />
        ) : (
          <div className="crate-placeholder" aria-hidden="true">
            <PartIcon
              kind={getIconForFurniture(
                item.playableModelId ?? item.category,
                item.blueprint?.archetype,
              )}
              size={34}
            />
          </div>
        )}
      </div>

      <div className="crate-meta">
        <span className="crate-series">{item.series.split('/').map((segment, index) => (
          <React.Fragment key={index}>{index > 0 && <>/<wbr /></>}{segment}</React.Fragment>
        ))}</span>
        <span className="crate-cn">{item.localizedName}</span>
      </div>
    </button>
  );
});

export const CatalogHome: React.FC<CatalogHomeProps> = ({
  flagshipModels,
  viewMode,
  onChangeViewMode,
  catalog,
  completedIds,
  soundOn,
  onToggleSound,
  onEnterWorkbench,
  onBackLanding,
}) => {
  const { t, locale } = useLocale();
  const isMobileViewport = useMobileViewport();
  const [mobileShelfExpanded, setMobileShelfExpanded] = useState(false);
  const shelfBodyId = useId();
  const shelfRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [featuredId, setFeaturedId] = useState<string>(
    flagshipModels[0]?.meta.id ?? 'poang',
  );
  const [heroExplode, setHeroExplode] = useState<number>(0);
  const [heroExplodeImmediate, setHeroExplodeImmediate] = useState<boolean>(false);
  const [resetCamToken, setResetCamToken] = useState(0);
  const [cameraMoved, setCameraMoved] = useState(false);
  const [cameraDragged, setCameraDragged] = useState(false);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [shelfOpen, setShelfOpen] = useState<boolean>(true);

  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageStart, setPageStart] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  const shelfGridRef = useRef<HTMLDivElement | null>(null);
  const crateGridRef = useRef<HTMLDivElement | null>(null);
  const selectionIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const lastIndicatorRectRef = useRef<IndicatorRect | null>(null);
  const indicatorMovingTimerRef = useRef<number | null>(null);
  const indicatorMoveGenRef = useRef(0);
  const mobileCollapseTimerRef = useRef<number | null>(null);
  const prevIndicatorContextRef = useRef<{
    featuredId: string;
    activeFilter: FilterKey;
    searchQuery: string;
    pageStart: number;
    isMobileViewport: boolean;
    mobileShelfExpanded: boolean;
    shelfOpen: boolean;
    hadVisibleActive: boolean;
  } | null>(null);
  const pendingScrollTargetRef = useRef<string | null>(null);
  const [scrollTargetToken, setScrollTargetToken] = useState(0);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const cancelPendingMobileCollapse = useCallback(() => {
    if (mobileCollapseTimerRef.current !== null) {
      window.clearTimeout(mobileCollapseTimerRef.current);
      mobileCollapseTimerRef.current = null;
    }
  }, []);

  const clearIndicatorMovingTimer = useCallback(() => {
    if (indicatorMovingTimerRef.current !== null) {
      window.clearTimeout(indicatorMovingTimerRef.current);
      indicatorMovingTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingMobileCollapse();
      clearIndicatorMovingTimer();
    };
  }, [cancelPendingMobileCollapse, clearIndicatorMovingTimer]);

  const syncSelectionIndicator = useCallback((animate: boolean): boolean => {
    const grid = crateGridRef.current;
    const indicator = selectionIndicatorRef.current;
    if (!grid || !indicator) return false;

    const measured = measureActiveTile(grid);
    if (!measured) {
      clearIndicatorMovingTimer();
      delete indicator.dataset.moving;
      delete grid.dataset.indicatorReady;
      lastIndicatorRectRef.current = null;
      return false;
    }

    const { x, y, w, h } = measured.rect;
    const prevRect = lastIndicatorRectRef.current;
    const rectChanged =
      prevRect !== null &&
      (Math.abs(x - prevRect.x) >= 0.5 ||
        Math.abs(y - prevRect.y) >= 0.5 ||
        Math.abs(w - prevRect.w) >= 0.5 ||
        Math.abs(h - prevRect.h) >= 0.5);
    const canAnimate = animate && !prefersReducedMotion() && prevRect !== null && rectChanged;

    clearIndicatorMovingTimer();

    if (!canAnimate) {
      delete indicator.dataset.moving;
      indicator.style.transition = 'none';
      indicator.style.width = `${w}px`;
      indicator.style.height = `${h}px`;
      indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      void indicator.offsetWidth;
      indicator.style.transition = '';
    } else {
      const distance = Math.hypot(x - prevRect.x, y - prevRect.y);
      const durationMs = Math.round(Math.min(290, Math.max(210, 195 + distance * 0.16)));
      indicator.style.setProperty('--crate-glide-ms', `${durationMs}ms`);
      const gen = ++indicatorMoveGenRef.current;
      indicator.dataset.moving = 'true';
      indicator.style.width = `${w}px`;
      indicator.style.height = `${h}px`;
      indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      indicatorMovingTimerRef.current = window.setTimeout(() => {
        if (indicatorMoveGenRef.current === gen) {
          delete indicator.dataset.moving;
        }
        indicatorMovingTimerRef.current = null;
      }, durationMs + 400);
    }

    lastIndicatorRectRef.current = { x, y, w, h };
    grid.dataset.indicatorReady = 'true';
    return true;
  }, [clearIndicatorMovingTimer]);

  const handleIndicatorTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLSpanElement>) => {
      if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
      clearIndicatorMovingTimer();
      delete event.currentTarget.dataset.moving;
    },
    [clearIndicatorMovingTimer],
  );

  const [rawFeaturedModel, setRawFeaturedModel] = useState<FurnitureModelDefinition>(
    () => getLoadedFurnitureModelById(featuredId, catalog) ?? getFurnitureModelById(featuredId, catalog) ?? flagshipModels[0],
  );

  useEffect(() => {
    const immediate = getLoadedFurnitureModelById(featuredId, catalog);
    if (immediate) {
      setRawFeaturedModel(immediate);
      return;
    }
    let alive = true;
    loadFurnitureModelById(featuredId, catalog).then((loaded) => {
      if (alive && loaded) setRawFeaturedModel(loaded);
    }).catch(() => {
      if (!alive) return;
      const fallback = getFurnitureModelById(featuredId, catalog);
      if (fallback) setRawFeaturedModel(fallback);
    });
    return () => {
      alive = false;
    };
  }, [featuredId, catalog]);

  const featuredModel = useMemo(() => localizeModel(rawFeaturedModel, locale), [rawFeaturedModel, locale]);
  const localizedCatalog = useMemo(() => catalog.map((item) => localizeCatalogItem(item, locale)), [catalog, locale]);

  const pendingItem = featuredModel.meta.id === featuredId ? undefined : localizedCatalog.find(item => (item.playableModelId ?? item.id) === featuredId);
  const hoveredPart = featuredModel.parts.find((part) => part.id === hoveredPartId);
  const viewportProps = viewModeToViewportProps(viewMode);
  const resetCamera = () => {
    setResetCamToken((token) => token + 1);
    setCameraMoved(false);
    setCameraDragged(false);
    soundEngine.playUiPress();
  };

  const isFeaturedCompleted = completedSet.has(featuredId);
  const isHeroExploded = heroExplode > 0.05;

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return localizedCatalog.filter((item) => {
      if (activeFilter !== 'all' && item.category !== activeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.series.toLowerCase().includes(q) ||
        item.cnName.toLowerCase().includes(q) ||
        item.localizedName.toLowerCase().includes(q) ||
        item.localizedCategory.toLowerCase().includes(q) ||
        item.articleNumber.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [localizedCatalog, activeFilter, searchQuery]);

  const visibleCatalog = useMemo(
    () => filteredCatalog.slice(pageStart, visibleLimit),
    [filteredCatalog, pageStart, visibleLimit],
  );

  const remainingCount = Math.max(0, filteredCatalog.length - visibleLimit);

  const handleSelectFurniture = (id: string, isMystery = false) => {
    cancelPendingMobileCollapse();
    const changed = id !== featuredId;
    if (changed) {
      setCameraMoved(false);
      setCameraDragged(false);
      setHoveredPartId(null);
    }
    setFeaturedId(id);
    setHeroExplodeImmediate(false);
    setHeroExplode(0);
    if (isMystery) {
      setMobileShelfExpanded(false);
      soundEngine.playMysteryPop();
      return;
    }
    soundEngine.playItemDrop();
    if (isMobileViewport && mobileShelfExpanded) {
      if (!changed || prefersReducedMotion()) {
        pendingScrollTargetRef.current = id;
        setScrollTargetToken((n) => n + 1);
        setMobileShelfExpanded(false);
      } else {
        mobileCollapseTimerRef.current = window.setTimeout(() => {
          mobileCollapseTimerRef.current = null;
          pendingScrollTargetRef.current = id;
          setScrollTargetToken((n) => n + 1);
          setMobileShelfExpanded(false);
        }, 210);
      }
      return;
    }
    setMobileShelfExpanded(false);
  };

  const handleRandomPick = () => {
    const useFilteredPool = filteredCatalog.length > 1;
    const pool = useFilteredPool ? filteredCatalog : localizedCatalog;
    const candidates = pool.filter(
      (c) => (c.playableModelId ?? c.id) !== featuredId,
    );
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    if (!pick) return;
    const targetId = pick.playableModelId ?? pick.id;

    let targetIndex = filteredCatalog.findIndex(
      (c) => (c.playableModelId ?? c.id) === targetId,
    );
    if (targetIndex === -1) {
      setSearchQuery('');
      setActiveFilter('all');
      targetIndex = localizedCatalog.findIndex(
        (c) => (c.playableModelId ?? c.id) === targetId,
      );
    }

    if (targetIndex >= 0 && (targetIndex < pageStart || targetIndex >= visibleLimit)) {
      const nextLimit = Math.ceil((targetIndex + 1) / PAGE_SIZE) * PAGE_SIZE;
      setPageStart(nextLimit - PAGE_SIZE);
      setVisibleLimit(nextLimit);
    }

    pendingScrollTargetRef.current = targetId;
    setScrollTargetToken((n) => n + 1);
    handleSelectFurniture(targetId, true);
  };

  useEffect(() => {
    const targetId = pendingScrollTargetRef.current;
    if (!targetId) return;

    const scrollToTile = (behavior: ScrollBehavior) => {
      const container = shelfGridRef.current;
      if (!container) return false;
      const tiles = container.querySelectorAll<HTMLElement>('[data-model-id]');
      let targetEl: HTMLElement | null = null;
      for (const el of tiles) {
        if (el.dataset.modelId === targetId) {
          targetEl = el;
          break;
        }
      }
      if (!targetEl) return false;

      const containerRect = container.getBoundingClientRect();
      const tileRect = targetEl.getBoundingClientRect();
      const isHorizontalStrip = isMobileViewport && !mobileShelfExpanded;

      if (isHorizontalStrip) {
        const targetLeft =
          container.scrollLeft +
          (tileRect.left - containerRect.left) -
          (container.clientWidth - tileRect.width) / 2;
        container.scrollTo({
          left: Math.max(0, targetLeft),
          top: 0,
          behavior,
        });
      } else {
        const targetTop =
          container.scrollTop +
          (tileRect.top - containerRect.top) -
          (container.clientHeight - tileRect.height) / 2;
        container.scrollTo({
          top: Math.max(0, targetTop),
          left: 0,
          behavior,
        });
      }
      return true;
    };

    let raf1 = 0;
    let raf2 = 0;
    let settleTimer: number | undefined;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const scrolled = scrollToTile('instant');
        if (!scrolled) return;

        if (isMobileViewport) {
          settleTimer = window.setTimeout(() => {
            scrollToTile('instant');
            if (pendingScrollTargetRef.current === targetId) {
              pendingScrollTargetRef.current = null;
            }
          }, 280);
        } else if (pendingScrollTargetRef.current === targetId) {
          pendingScrollTargetRef.current = null;
        }
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
    };
  }, [scrollTargetToken, visibleCatalog.length, isMobileViewport, mobileShelfExpanded]);

  const handleFilterChange = (next: FilterKey) => {
    setActiveFilter(next);
    setPageStart(0);
    setVisibleLimit(PAGE_SIZE);
    if (shelfGridRef.current) shelfGridRef.current.scrollTop = 0;
    soundEngine.playUiPress();
  };

  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsOverflow, setTabsOverflow] = useState({ left: false, right: false });

  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const sync = () => {
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setTabsOverflow((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', sync);
      ro?.disconnect();
    };
  }, [locale, shelfOpen, isMobileViewport]);

  const scrollTabsBy = (delta: number) => {
    tabsRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  };


  useLayoutEffect(() => {
    if (!isMobileViewport && !shelfOpen) {
      prevIndicatorContextRef.current = {
        featuredId,
        activeFilter,
        searchQuery,
        pageStart,
        isMobileViewport,
        mobileShelfExpanded,
        shelfOpen,
        hadVisibleActive: false,
      };
      return;
    }

    const prev = prevIndicatorContextRef.current;
    const sameLayoutContext =
      prev !== null &&
      prev.hadVisibleActive &&
      prev.activeFilter === activeFilter &&
      prev.searchQuery === searchQuery &&
      prev.pageStart === pageStart &&
      prev.isMobileViewport === isMobileViewport &&
      prev.mobileShelfExpanded === mobileShelfExpanded &&
      prev.shelfOpen === shelfOpen;
    const selectionChanged = prev !== null && prev.featuredId !== featuredId;
    const hadVisibleActive = syncSelectionIndicator(sameLayoutContext && selectionChanged);
    prevIndicatorContextRef.current = {
      featuredId,
      activeFilter,
      searchQuery,
      pageStart,
      isMobileViewport,
      mobileShelfExpanded,
      shelfOpen,
      hadVisibleActive,
    };
  }, [
    featuredId,
    activeFilter,
    searchQuery,
    pageStart,
    visibleLimit,
    isMobileViewport,
    mobileShelfExpanded,
    shelfOpen,
    locale,
    syncSelectionIndicator,
  ]);

  useEffect(() => {
    if (!isMobileViewport && !shelfOpen) return;
    const grid = crateGridRef.current;
    if (!grid) return;

    const snapIfLayoutChanged = () => {
      const measured = measureActiveTile(grid);
      if (!measured) return;
      const prev = lastIndicatorRectRef.current;
      if (
        prev &&
        Math.abs(prev.x - measured.rect.x) <= 0.25 &&
        Math.abs(prev.y - measured.rect.y) <= 0.25 &&
        Math.abs(prev.w - measured.rect.w) <= 0.25 &&
        Math.abs(prev.h - measured.rect.h) <= 0.25
      ) {
        return;
      }
      syncSelectionIndicator(false);
    };

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(snapIfLayoutChanged) : null;
    observer?.observe(grid);
    const activeTile = grid.querySelector<HTMLElement>('.crate-tile.active');
    if (activeTile) observer?.observe(activeTile);

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) snapIfLayoutChanged();
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [
    featuredId,
    activeFilter,
    searchQuery,
    pageStart,
    visibleLimit,
    isMobileViewport,
    mobileShelfExpanded,
    shelfOpen,
    locale,
    syncSelectionIndicator,
  ]);

  const openMobileSearch = () => {
    cancelPendingMobileCollapse();
    soundEngine.playUiPress();
    setMobileShelfExpanded(true);
    window.setTimeout(() => searchInputRef.current?.focus(), 180);
  };

  return (
    <div data-shelf-expanded={mobileShelfExpanded} className={`game-home-shell ${shelfOpen || isMobileViewport ? 'shelf-open' : 'shelf-closed'}`}>
      {/* ==================== LEFT: BOUNDED 3D MINIATURE CODEX SHELF ==================== */}
      <aside ref={shelfRef} className="game-shelf" aria-label={t('catalog')}>
        {isMobileViewport && (
          <div className="mobile-shelf-header-row">
            <MobileSheetHandle
              expanded={mobileShelfExpanded}
              controls={shelfBodyId}
              label={t('shelf')}
              className="mobile-shelf-handle"
              sheetRef={shelfRef}
              getSnapHeights={() => ({
                collapsed: 204,
                expanded: Math.min(window.innerHeight * 0.84, window.innerHeight - 52),
              })}
              onChange={(expanded) => {
                cancelPendingMobileCollapse();
                setMobileShelfExpanded(expanded);
              }}
            >
              <span className="mobile-shelf-handle-title">
                <BrandMark className="mobile-shelf-cube" />
                <strong>{t('shelf')}</strong>
                <span className="mobile-shelf-count">{filteredCatalog.length}</span>
              </span>
              <span className="mobile-shelf-progress">
                {t('completed')} <b>{completedIds.length}/{catalog.length}</b>
              </span>
            </MobileSheetHandle>
            {!mobileShelfExpanded && (
              <button
                type="button"
                className="g-btn g-btn-icon mobile-shelf-search-btn"
                onClick={openMobileSearch}
                aria-label={t('search')}
                title={t('search')}
              >
                <Search size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="shelf-header">
          <button type="button" className="shelf-brand" aria-label={`MAKEA · ${t('landing.backHome')}`}
            onClick={() => { soundEngine.playUiPress(); onBackLanding(); }}>
            <BrandMark />
            <span className="shelf-brand-text">
              <span className="shelf-title">MAKEA</span>
              <span className="shelf-progress-line">
                <span>{t('completed')}</span>
                <strong>
                  {completedIds.length} / {catalog.length}
                </strong>
              </span>
            </span>
          </button>

          <button
            type="button"
            className="g-btn g-btn-icon"
            onClick={() => {
              setShelfOpen(false);
              soundEngine.playUiPress();
            }}
            title={t('closeShelf')}
            aria-label={t('closeShelf')}
          >
            <PanelLeftClose size={16} />
          </button>
        </div>

        {/* Instant Box Search + Mystery Box Dice */}
        <div className="shelf-search-row">
          <div className="game-search-well">
            <Search size={15} className="game-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPageStart(0);
                setVisibleLimit(PAGE_SIZE);
                if (isMobileViewport && shelfGridRef.current) shelfGridRef.current.scrollTop = 0;
              }}
              placeholder={t('search')}
              aria-label={t('search')}
            />
            {searchQuery && (
              <button
                type="button"
                className="game-search-clear"
                onClick={() => {
                  setSearchQuery('');
                  setPageStart(0);
                  setVisibleLimit(PAGE_SIZE);
                  soundEngine.playUiPress();
                }}
                aria-label={t('clear')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="g-btn g-btn-icon mystery-btn"
            onClick={handleRandomPick}
            title={t('random')}
            aria-label={t('random')}
          >
            <Dices size={17} />
          </button>
        </div>

        {/* Single-Row Category Tabs with Auto Edge Fade & Wheel Scroll */}
        <div className="shelf-tabs-rail">
          {tabsOverflow.left && (
            <div className="shelf-tabs-fade left">
              <button
                type="button"
                className="shelf-tabs-arrow"
                aria-label="Scroll categories left"
                onClick={() => scrollTabsBy(-140)}
              >
                <ChevronLeft size={15} strokeWidth={2.2} />
              </button>
            </div>
          )}
          <div
            ref={tabsRef}
            className="shelf-tabs-well"
            role="group"
            aria-label={t('categories')}
            onWheel={handleTabsWheel}
          >
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  className={`shelf-tab ${active ? 'active' : ''}`}
                  onClick={(e) => {
                    handleFilterChange(tab);
                    e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                  }}
                >
                  <span>{tab === 'all' ? t('all') : localizeCategoryShort(tab, locale)}</span>
                </button>
              );
            })}
          </div>
          {tabsOverflow.right && (
            <div className="shelf-tabs-fade right">
              <button
                type="button"
                className="shelf-tabs-arrow"
                aria-label="Scroll categories right"
                onClick={() => scrollTabsBy(140)}
              >
                <ChevronRight size={15} strokeWidth={2.2} />
              </button>
            </div>
          )}
        </div>

        {/* Bounded Scrollable Unified 3D Miniature Grid */}
        <div ref={shelfGridRef} className="shelf-scroll-body" id={shelfBodyId}>
          {pageStart > 0 && (!isMobileViewport || mobileShelfExpanded) && (
            <button className="g-btn g-btn-sm" onClick={() => setPageStart(n => Math.max(0, n - PAGE_SIZE))}>
              <ChevronLeft size={14} />{t('more', { count: pageStart })}
            </button>
          )}
          <div ref={crateGridRef} className="crate-grid" role="list">
            <span
              ref={selectionIndicatorRef}
              className="crate-selection-indicator"
              aria-hidden="true"
              onTransitionEnd={handleIndicatorTransitionEnd}
            />
            {visibleCatalog.map((item) => {
              const targetId = item.playableModelId ?? item.id;
              return (
                <CrateTile
                  key={item.id}
                  item={item}
                  isSelected={featuredId === targetId}
                  isDone={completedSet.has(targetId)}
                  onSelect={() => handleSelectFurniture(targetId)}
                />
              );
            })}
          </div>

          {filteredCatalog.length === 0 && (
            <div className="shelf-empty">
              <p>{t('emptySearch', { query: searchQuery })}</p>
              <button
                type="button"
                className="g-btn g-btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                  soundEngine.playUiPress();
                }}
              >
                {t('showAll', { count: catalog.length })}
              </button>
            </div>
          )}

          {remainingCount > 0 && (
            <div className="shelf-more-wrap">
              <button
                type="button"
                className="g-btn g-btn-sm grow"
                onClick={() => {
                  setVisibleLimit((n) => n + 48);
                  soundEngine.playUiPress();
                }}
              >
                {t('more', { count: remainingCount })}
              </button>
            </div>
          )}

          <AuthorColophon className="shelf-disclaimer" />
        </div>
      </aside>

      {/* ==================== RIGHT: ALWAYS-ON LIVE 3D TURNTABLE DIORAMA ==================== */}
      <main className="game-stage-area" data-view={viewMode} aria-label={t('stage')}>
        <div className="game-stage-canvas" onPointerMove={(event) => {
          if (event.target instanceof HTMLCanvasElement && event.buttons && (event.movementX || event.movementY)) setCameraDragged(true);
        }}>
          <FurnitureViewport
            model={featuredModel}
            variant="showcase"
            {...viewportProps}
            explode={heroExplode}
            explodeImmediate={heroExplodeImmediate}
            resetCameraToken={resetCamToken}
            onCameraMoved={(moved) => {
              setCameraMoved(moved);
              if (!moved) setCameraDragged(false);
            }}
            onHoverPart={setHoveredPartId}
          />
          {hoveredPart && (
            <div className="stage-part-tag">
              <strong>{hoveredPart.name}</strong>
              {hoveredPart.dimensions && <span>{hoveredPart.dimensions}</span>}
            </div>
          )}
          {cameraMoved && cameraDragged && (
            <button type="button" className="paper-button camera-reset" onClick={resetCamera}>
              <RotateCcw size={13} /> {t('resetViewShort')}
            </button>
          )}
        </div>

        <div className="stage-hud-top">
          <div className="stage-hud-left">
            {isMobileViewport && (
              <button
                type="button"
                className="g-btn g-btn-icon"
                onClick={() => {
                  soundEngine.playUiPress();
                  onBackLanding();
                }}
                aria-label={t('landing.backHome')}
              >
                <ArrowLeft size={15} aria-hidden="true" />
              </button>
            )}
            {!shelfOpen && !isMobileViewport && (
              <button
                type="button"
                className="g-btn"
                onClick={() => {
                  setShelfOpen(true);
                  soundEngine.playUiPress();
                }}
              >
                <PanelLeftOpen size={15} />
                <span>{t('shelf')}</span>
                <span className="g-pill-yellow">{catalog.length}</span>
              </button>
            )}
          </div>

          <div className="stage-hud-right game-stage-tools">
            <ViewModeToggle value={viewMode} onChange={onChangeViewMode} />
            <LanguageSwitcher />
            <button
              type="button"
              className="g-btn g-btn-icon"
              onClick={onToggleSound}
              aria-pressed={soundOn}
              title={soundOn ? t('mute') : t('unmute')}
              aria-label={soundOn ? t('mute') : t('unmute')}
            >
              {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <AuthorLinkButtons />
          </div>
        </div>

        {/* Bottom Game Console */}
        <div className="stage-console">
          <div className="stage-console-left">
            <div className="stage-plaque">
              <div className="plaque-top-row">
                <span className="g-pill-yellow">{pendingItem?.articleNumber ?? featuredModel.meta.articleNumber}</span>
                {isFeaturedCompleted && (
                  <span className="plaque-done-tag">
                    <Check size={11} strokeWidth={3} />
                    <span>{t('completed')}</span>
                  </span>
                )}

              </div>

              <div className="plaque-title-row">
                <h1 className="plaque-series">{pendingItem?.series ?? featuredModel.meta.series}</h1>
                <span className="plaque-cn">{pendingItem?.localizedName ?? featuredModel.meta.cnName}</span>
              </div>

              <div className="plaque-specs">
                <span>{pendingItem?.dimensions ?? featuredModel.meta.dimensions}</span>
                {!pendingItem && <><span className="dot">·</span>
                <span>{t('partCounts', { panels: featuredModel.parts.filter((part) => part.category !== 'hardware').length, hardware: featuredModel.meta.hardwareCount })}</span></>}
              </div>


            </div>
          </div>

          <div className="stage-fader-pod">
            <ScaleSlider
              value={heroExplode}
              onChange={(v) => {
                setHeroExplodeImmediate(true);
                setHeroExplode(v);
              }}
            />
            <button
              type="button"
              className={`paper-button${isHeroExploded ? ' primary' : ''}`}
              onClick={() => {
                setHeroExplodeImmediate(false);
                if (isHeroExploded) {
                  soundEngine.playWoodSnap();
                  setHeroExplode(0);
                } else {
                  soundEngine.playItemDrop();
                  setHeroExplode(1);
                }
              }}
            >
              {isHeroExploded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>{t(isHeroExploded ? 'catalogAssemble' : 'catalogExplode')}</span>
            </button>
          </div>

          <div className="stage-action-group">
            <button
              type="button"
              className="g-btn g-btn-blue g-btn-lg"
              onClick={() => {
                soundEngine.playWoodSnap();
                onEnterWorkbench(featuredId, 'inspect');
              }}
            >
              <span>{t('enterStudio')}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
