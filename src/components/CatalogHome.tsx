import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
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
  loadFurnitureModel,
  loadFurnitureModelById,
} from '../models';
import {
  getCachedModelThumbnail,
  requestModelThumbnail,
} from '../three/thumbnailRenderer';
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

/** Lazy 3D low-poly miniature thumbnail tile rendered directly from the real Three.js model */
const CrateTile: React.FC<{
  item: LocalizedCatalogItem;
  isSelected: boolean;
  isDone: boolean;
  onSelect: () => void;
}> = React.memo(({ item, isSelected, isDone, onSelect }) => {
  const { t } = useLocale();
  const targetId = item.playableModelId ?? item.id;
  const tileRef = useRef<HTMLButtonElement | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | undefined>(() =>
    getCachedModelThumbnail(targetId),
  );

  useEffect(() => {
    const cached = getCachedModelThumbnail(targetId);
    if (cached) {
      setThumbUrl(cached);
      return;
    }

    const el = tileRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      let alive = true;
      requestModelThumbnail(targetId, () => loadFurnitureModel(item)).then((url) => {
        if (alive && url) setThumbUrl(url);
      });
      return () => {
        alive = false;
      };
    }

    let alive = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          requestModelThumbnail(targetId, () => loadFurnitureModel(item)).then((url) => {
            if (alive && url) setThumbUrl(url);
          });
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(el);

    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [item, targetId]);

  return (
    <button
      ref={tileRef}
      type="button"
      role="listitem"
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
  const [featuredId, setFeaturedId] = useState<string>(
    flagshipModels[0]?.meta.id ?? 'bekvam',
  );
  const [heroExplode, setHeroExplode] = useState<number>(0);
  const [resetCamToken, setResetCamToken] = useState(0);
  const [cameraMoved, setCameraMoved] = useState(false);
  const [cameraDragged, setCameraDragged] = useState(false);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [shelfOpen, setShelfOpen] = useState<boolean>(true);

  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  const shelfGridRef = useRef<HTMLDivElement | null>(null);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const [rawFeaturedModel, setRawFeaturedModel] = useState<FurnitureModelDefinition>(
    () => getLoadedFurnitureModelById(featuredId, catalog) ?? getFurnitureModelById(featuredId, catalog) ?? flagshipModels[0],
  );

  useEffect(() => {
    const immediate = getLoadedFurnitureModelById(featuredId, catalog);
    if (immediate) {
      setRawFeaturedModel(immediate);
      return;
    }
    const fallback = getFurnitureModelById(featuredId, catalog);
    if (fallback) setRawFeaturedModel(fallback);
    let alive = true;
    loadFurnitureModelById(featuredId, catalog).then((loaded) => {
      if (alive && loaded) setRawFeaturedModel(loaded);
    });
    return () => {
      alive = false;
    };
  }, [featuredId, catalog]);

  const featuredModel = useMemo(() => localizeModel(rawFeaturedModel, locale), [rawFeaturedModel, locale]);
  const localizedCatalog = useMemo(() => catalog.map((item) => localizeCatalogItem(item, locale)), [catalog, locale]);

  const hoveredPart = featuredModel.parts.find((part) => part.id === hoveredPartId);
  const viewportProps = viewModeToViewportProps(viewMode);
  const resetCamera = () => {
    setResetCamToken((token) => token + 1);
    setCameraMoved(false);
    setCameraDragged(false);
    soundEngine.playUiPress();
  };

  const isFeaturedCompleted = completedSet.has(featuredModel.meta.id);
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
    () => filteredCatalog.slice(0, visibleLimit),
    [filteredCatalog, visibleLimit],
  );

  const remainingCount = Math.max(0, filteredCatalog.length - visibleCatalog.length);

  const handleSelectFurniture = (id: string, isMystery = false) => {
    if (id !== featuredId) {
      setCameraMoved(false);
      setCameraDragged(false);
      setHoveredPartId(null);
    }
    setFeaturedId(id);
    setMobileShelfExpanded(false);
    setHeroExplode(0);
    if (isMystery) {
      soundEngine.playMysteryPop();
    } else {
      soundEngine.playItemDrop();
    }
  };

  const handleRandomPick = () => {
    const pool = filteredCatalog.length > 1 ? filteredCatalog : catalog;
    const candidates = pool.filter(
      (c) => (c.playableModelId ?? c.id) !== featuredModel.meta.id,
    );
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    if (!pick) return;
    const targetId = pick.playableModelId ?? pick.id;
    handleSelectFurniture(targetId, true);
  };

  const handleFilterChange = (next: FilterKey) => {
    setActiveFilter(next);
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


  return (
    <div data-shelf-expanded={mobileShelfExpanded} className={`game-home-shell ${shelfOpen || isMobileViewport ? 'shelf-open' : 'shelf-closed'}`}>
      {/* ==================== LEFT: BOUNDED 3D MINIATURE CODEX SHELF ==================== */}
      <aside className="game-shelf" aria-label={t('catalog')}>
        {isMobileViewport && (
          <MobileSheetHandle
            expanded={mobileShelfExpanded}
            controls={shelfBodyId}
            label={t('shelf')}
            className="mobile-shelf-handle"
            onChange={setMobileShelfExpanded}
          >
            <span className="mobile-shelf-handle-title">
              <span className="ikea-cube-badge mobile-shelf-cube" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none">
                  <path
                    d="M12 3L20.2 7.5V16.5L12 21L3.8 16.5V7.5L12 3Z"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M12 12V21M12 12L20.2 7.5M12 12L3.8 7.5"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <strong>{t('shelf')}</strong>
              <span className="mobile-shelf-count">{filteredCatalog.length}</span>
            </span>
            <span className="mobile-shelf-progress">
              {t('completed')} <b>{completedIds.length}/{catalog.length}</b>
            </span>
          </MobileSheetHandle>
        )}
        <div className="shelf-header">
          <button type="button" className="shelf-brand" aria-label={`MAKEA · ${t('landing.backHome')}`}
            onClick={() => { soundEngine.playUiPress(); onBackLanding(); }}>
            <span className="ikea-cube-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                <path
                  d="M12 3L20.2 7.5V16.5L12 21L3.8 16.5V7.5L12 3Z"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
                <path
                  d="M12 12V21M12 12L20.2 7.5M12 12L3.8 7.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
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
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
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
                <ChevronLeft size={13} />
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
                <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Bounded Scrollable Unified 3D Miniature Grid */}
        <div ref={shelfGridRef} className="shelf-scroll-body" id={shelfBodyId}>
          <div className="crate-grid" role="list">
            {visibleCatalog.map((item) => {
              const targetId = item.playableModelId ?? item.id;
              return (
                <CrateTile
                  key={item.id}
                  item={item}
                  isSelected={featuredModel.meta.id === targetId}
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

          <p className="shelf-disclaimer">{t('unofficialNote')}</p>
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
          </div>
        </div>

        {/* Bottom Game Console */}
        <div className="stage-console">
          <div className="stage-console-left">
            <div className="stage-plaque">
              <div className="plaque-top-row">
                <span className="g-pill-yellow">{featuredModel.meta.articleNumber}</span>
                {isFeaturedCompleted && (
                  <span className="plaque-done-tag">
                    <Check size={11} strokeWidth={3} />
                    <span>{t('completed')}</span>
                  </span>
                )}

              </div>

              <div className="plaque-title-row">
                <h1 className="plaque-series">{featuredModel.meta.series}</h1>
                <span className="plaque-cn">{featuredModel.meta.cnName}</span>
              </div>

              <div className="plaque-specs">
                <span>{featuredModel.meta.dimensions}</span>
                <span className="dot">·</span>
                <span>{t('partCounts', { panels: featuredModel.parts.filter((part) => part.category !== 'hardware').length, hardware: featuredModel.meta.hardwareCount })}</span>
              </div>


            </div>
          </div>

          <div className="stage-fader-pod">
            <ScaleSlider value={heroExplode} onChange={setHeroExplode} />
            <button
              type="button"
              className={`paper-button${isHeroExploded ? ' primary' : ''}`}
              onClick={() => {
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
                onEnterWorkbench(featuredModel.meta.id, 'inspect');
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
