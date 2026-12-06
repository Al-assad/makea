import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Dices,
  Hammer,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Scan,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { FurnitureViewport, type AppMode } from './FurnitureViewport';
import { PartIcon, getIconForFurniture } from './PartIcons';
import { ScaleSlider } from './ScaleSlider';
import { getFurnitureModelById, resolveFurnitureModel } from '../models';
import {
  getCachedModelThumbnail,
  requestModelThumbnail,
} from '../three/thumbnailRenderer';
import type {
  BuildInteractionKind,
  FurnitureCategory,
  FurnitureModelDefinition,
  IkeaCatalogItem,
} from '../types/furniture';
import { soundEngine } from '../utils/sound';

interface CatalogHomeProps {
  flagshipModels: FurnitureModelDefinition[];
  catalog: IkeaCatalogItem[];
  completedIds: string[];
  soundOn: boolean;
  onToggleSound: () => void;
  onEnterWorkbench: (modelId: string, mode: AppMode) => void;
}

type FilterKey = 'all' | FurnitureCategory;

const FILTER_TABS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'stool', label: '凳子' },
  { key: 'table', label: '桌几' },
  { key: 'storage', label: '储物' },
  { key: 'shelf', label: '书架' },
  { key: 'desk', label: '办公' },
  { key: 'chair', label: '椅子' },
];

const INTERACTION_LABELS: Record<BuildInteractionKind, string> = {
  snap: '对位卡入',
  screw: '六角拧紧',
  'tap-hammer': '木槌敲销',
  'slide-track': '滑轨推入',
  'cam-lock': '偏心轮锁',
  'click-latch': '咔嗒扣合',
};

const PAGE_SIZE = 36;

function getDifficultyLevel(diff: IkeaCatalogItem['difficulty'] | undefined): number {
  if (diff === '进阶') return 3;
  if (diff === '适中') return 2;
  return 1;
}

/** Lazy 3D low-poly miniature thumbnail tile rendered directly from the real Three.js model */
const CrateTile: React.FC<{
  item: IkeaCatalogItem;
  isSelected: boolean;
  isDone: boolean;
  onSelect: () => void;
}> = React.memo(({ item, isSelected, isDone, onSelect }) => {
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
      requestModelThumbnail(targetId, () => resolveFurnitureModel(item)).then((url) => {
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
          requestModelThumbnail(targetId, () => resolveFurnitureModel(item)).then((url) => {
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
          <span className="crate-done-stamp" title="已亲手拼装">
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
        <span className="crate-series">{item.series}</span>
        <span className="crate-cn">{item.cnName}</span>
      </div>
    </button>
  );
});

export const CatalogHome: React.FC<CatalogHomeProps> = ({
  flagshipModels,
  catalog,
  completedIds,
  soundOn,
  onToggleSound,
  onEnterWorkbench,
}) => {
  const [featuredId, setFeaturedId] = useState<string>(
    flagshipModels[0]?.meta.id ?? 'bekvam',
  );
  const [heroExplode, setHeroExplode] = useState<number>(0);
  const [heroXray, setHeroXray] = useState<boolean>(false);
  const [resetCamToken, setResetCamToken] = useState<number>(0);
  const [wobbleToken, setWobbleToken] = useState<number>(0);
  const [shelfOpen, setShelfOpen] = useState<boolean>(true);

  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  const shelfGridRef = useRef<HTMLDivElement | null>(null);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const featuredModel = useMemo(
    () => getFurnitureModelById(featuredId, catalog) ?? flagshipModels[0],
    [featuredId, catalog, flagshipModels],
  );

  const featuredCatalogItem = useMemo(
    () =>
      catalog.find(
        (c) =>
          c.playableModelId === featuredModel.meta.id ||
          c.id === featuredModel.meta.id,
      ),
    [catalog, featuredModel.meta.id],
  );

  const isFeaturedCompleted = completedSet.has(featuredModel.meta.id);

  // Extract unique tactile mechanics awaiting inside this box
  const featuredMechanics = useMemo(() => {
    const partMap = Object.fromEntries(featuredModel.parts.map((p) => [p.id, p]));
    const kinds = new Set<BuildInteractionKind>();
    featuredModel.buildTasks.forEach((t) => {
      const k: BuildInteractionKind =
        t.interaction ?? (partMap[t.primaryPartId]?.screwAxis ? 'screw' : 'snap');
      kinds.add(k);
    });
    return Array.from(kinds).slice(0, 4);
  }, [featuredModel]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (activeFilter !== 'all' && item.category !== activeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.series.toLowerCase().includes(q) ||
        item.cnName.toLowerCase().includes(q) ||
        item.articleNumber.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [catalog, activeFilter, searchQuery]);

  const visibleCatalog = useMemo(
    () => filteredCatalog.slice(0, visibleLimit),
    [filteredCatalog, visibleLimit],
  );

  const remainingCount = Math.max(0, filteredCatalog.length - visibleCatalog.length);

  const handleSelectFurniture = (id: string, isMystery = false) => {
    setFeaturedId(id);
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

  const diffLevel = getDifficultyLevel(featuredCatalogItem?.difficulty);

  return (
    <div className={`game-home-shell ${shelfOpen ? 'shelf-open' : 'shelf-closed'}`}>
      {/* ==================== LEFT: BOUNDED 3D MINIATURE CODEX SHELF ==================== */}
      <aside className="game-shelf" aria-label="宜家 3D 家具图鉴货架">
        <div className="shelf-header">
          <div className="shelf-brand">
            <span className="ikea-cube-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                <path
                  d="M12 3L20.2 7.5V16.5L12 21L3.8 16.5V7.5L12 3Z"
                  stroke="#ffdb15"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
                <path
                  d="M12 12V21M12 12L20.2 7.5M12 12L3.8 7.5"
                  stroke="#ffdb15"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div className="shelf-brand-text">
              <div className="shelf-title">FLATPACK</div>
              <div className="shelf-progress-line">
                <span>已拼装</span>
                <strong>
                  {completedIds.length} / {catalog.length}
                </strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="g-btn g-btn-icon"
            onClick={() => {
              setShelfOpen(false);
              soundEngine.playUiPress();
            }}
            title="收起货架，全屏欣赏"
            aria-label="收起货架"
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
              }}
              placeholder="搜包装箱名字或货号…"
              aria-label="搜索宜家家具"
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
                aria-label="清空"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="g-btn g-btn-yellow g-btn-icon mystery-btn"
            onClick={handleRandomPick}
            title="盲盒随机抽一件家具空降到展台"
            aria-label="随机抽一件"
          >
            <Dices size={17} />
          </button>
        </div>

        {/* Clean 7-Category Recessed Tabs */}
        <div className="shelf-tabs-well" role="tablist" aria-label="家具品类">
          {FILTER_TABS.map((tab) => {
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`shelf-tab ${active ? 'active' : ''}`}
                onClick={() => handleFilterChange(tab.key)}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bounded Scrollable Unified 3D Miniature Grid */}
        <div ref={shelfGridRef} className="shelf-scroll-body">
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
              <p>货架里没找到“{searchQuery}”</p>
              <button
                type="button"
                className="g-btn g-btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setActiveFilter('all');
                  soundEngine.playUiPress();
                }}
              >
                看全部 {catalog.length} 件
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
                翻出更多（还有 {remainingCount} 件）
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ==================== RIGHT: ALWAYS-ON LIVE 3D TURNTABLE DIORAMA ==================== */}
      <main className="game-stage-area" aria-label="3D 家具互动转盘">
        <div className="game-stage-canvas">
          <FurnitureViewport
            model={featuredModel}
            variant="showcase"
            visualStyle="matte-wood"
            xray={heroXray}
            explode={heroExplode}
            resetCameraToken={resetCamToken}
            wobbleTestToken={wobbleToken}
          />
        </div>

        <div className="stage-hud-top">
          <div className="stage-hud-left">
            {!shelfOpen && (
              <button
                type="button"
                className="g-btn"
                onClick={() => {
                  setShelfOpen(true);
                  soundEngine.playUiPress();
                }}
              >
                <PanelLeftOpen size={15} />
                <span>图鉴货架</span>
                <span className="g-pill-yellow">{catalog.length}</span>
              </button>
            )}
          </div>

          <div className="stage-hud-right">
            <button
              type="button"
              className={`g-btn g-btn-icon ${heroXray ? 'g-btn-blue' : ''}`}
              onClick={() => {
                setHeroXray((v) => !v);
                soundEngine.playUiPress();
              }}
              title="透视内部木销与螺孔"
              aria-label="透视"
            >
              <Scan size={16} />
            </button>

            <button
              type="button"
              className="g-btn g-btn-icon"
              onClick={() => {
                setWobbleToken((n) => n + 1);
                soundEngine.playWobbleCreak();
              }}
              title="摇一摇试稳"
              aria-label="摇一摇试稳"
            >
              <Sparkles size={16} />
            </button>

            <button
              type="button"
              className="g-btn g-btn-icon"
              onClick={() => {
                setResetCamToken((n) => n + 1);
                setHeroExplode(0);
                soundEngine.playUiPress();
              }}
              title="视角回正"
              aria-label="视角回正"
            >
              <RotateCcw size={16} />
            </button>

            <button
              type="button"
              className="g-btn g-btn-icon"
              onClick={onToggleSound}
              title={soundOn ? '关闭音效' : '开启音效'}
              aria-label={soundOn ? '关闭音效' : '开启音效'}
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
                    <span>已完工</span>
                  </span>
                )}
                <span className="plaque-diff" title={`难度：${featuredCatalogItem?.difficulty ?? '入门'}`}>
                  {[1, 2, 3].map((lvl) => (
                    <span
                      key={lvl}
                      className={`diff-pip ${lvl <= diffLevel ? 'on' : ''}`}
                    />
                  ))}
                </span>
              </div>

              <div className="plaque-title-row">
                <h1 className="plaque-series">{featuredModel.meta.series}</h1>
                <span className="plaque-cn">{featuredModel.meta.cnName}</span>
              </div>

              <div className="plaque-specs">
                <span>{featuredModel.meta.dimensions}</span>
                <span className="dot">·</span>
                <span>{featuredModel.meta.partCount} 板件</span>
                <span className="dot">·</span>
                <span>{featuredModel.meta.hardwareCount} 五金</span>
              </div>

              {featuredMechanics.length > 0 && (
                <div className="plaque-mechanics">
                  {featuredMechanics.map((k) => (
                    <span key={k} className="mechanic-chip">
                      {INTERACTION_LABELS[k]}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="stage-console-right">
            <div className="stage-fader-pod">
              <ScaleSlider value={heroExplode} onChange={setHeroExplode} label="拆散" />
            </div>

            <div className="stage-action-group">
              <button
                type="button"
                className="g-btn g-btn-blue g-btn-lg"
                onClick={() => {
                  soundEngine.playWoodSnap();
                  onEnterWorkbench(featuredModel.meta.id, 'build');
                }}
              >
                <Hammer size={16} />
                <span>开箱拼装</span>
              </button>

              <button
                type="button"
                className="g-btn g-btn-lg"
                onClick={() => {
                  soundEngine.playUiPress();
                  onEnterWorkbench(featuredModel.meta.id, 'guide');
                }}
              >
                <Wrench size={15} />
                <span>分步</span>
              </button>

              <button
                type="button"
                className="g-btn g-btn-lg"
                onClick={() => {
                  soundEngine.playUiPress();
                  onEnterWorkbench(featuredModel.meta.id, 'inspect');
                }}
              >
                <Layers size={15} />
                <span>探索</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
