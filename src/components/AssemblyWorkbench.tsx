import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Shield,
  Users,
  Ruler,
  Pause,
  Play,
  ChevronRight,
  Disc,
  Eye,
  EyeOff,
  Hammer,
  Hand,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RotateCcw,
  RotateCw,
  SkipBack,
  Volume2,
  VolumeX,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { FurnitureViewport } from './FurnitureViewport';
import { ManualLoupe } from './ManualLoupe';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ViewModeToggle, viewModeToViewportProps } from './ViewModeToggle';
import { BrandMark } from './BrandMark';
import { AuthorLinkButtons } from './AuthorLinks';
import { useLocale } from '../i18n';
import type { UIKey } from '../i18n/ui';
import { PartIcon, getIconForFurniture, getIconForPartId } from './PartIcons';
import { ScaleSlider } from './ScaleSlider';
import { MobileSheetHandle, useMobileViewport } from './MobileSheetHandle';
import type {
  AppMode,
  GuideDirection,
  ProjectedStageOverlay,
  ViewMode,
  BuildCameraCommand,
  BuildInteractionKind,
  BuildTask,
  FurnitureModelDefinition,
  PartSpec,
} from '../types/furniture';
import { soundEngine } from '../utils/sound';

const TIGHTEN_DURATION_MS = 620;
const CAM_LOCK_DURATION_MS = 520;
const SLIDE_COMMIT_THRESHOLD = 0.96;
const PRIMARY_KEYS = ['Space', 'Enter', 'NumpadEnter'];
const SLIDE_FORWARD_KEYS = ['ArrowRight', 'KeyD'];
const SLIDE_BACK_KEYS = ['ArrowLeft', 'KeyA'];
const SLIDE_KEYS = [...SLIDE_FORWARD_KEYS, ...SLIDE_BACK_KEYS];
const BUILD_ACTION_LABELS: Record<BuildInteractionKind, UIKey> = {
  screw: 'kbd.holdTighten',
  'cam-lock': 'kbd.holdCam',
  'tap-hammer': 'kbd.tap',
  'slide-track': 'kbd.slide',
  snap: 'kbd.snap',
  'click-latch': 'kbd.latch',
};
const CAMERA_COMMAND_KEYS: Partial<Record<string, BuildCameraCommand['kind']>> = {
  KeyQ: 'orbit-left', ArrowLeft: 'orbit-left',
  KeyE: 'orbit-right', ArrowRight: 'orbit-right',
  KeyW: 'zoom-in', Equal: 'zoom-in', NumpadAdd: 'zoom-in', NumpadEqual: 'zoom-in',
  KeyS: 'zoom-out', Minus: 'zoom-out', NumpadSubtract: 'zoom-out',
};
const NEXT_VIEW_MODE: Record<ViewMode, ViewMode> = { solid: 'xray', xray: 'solid' };
const CONFETTI_PIECES = Array.from({ length: 24 }, (_, idx) => {
  const colors = ['#0058a3', '#ffda1a', '#fdfbf6', '#2277bf', '#f5c518', '#d9a441'];
  const spread = ((idx % 12) - 5.5) * 28 + (idx >= 12 ? 12 : -10);
  const drop = 190 + (idx % 5) * 58;
  const delay = (idx % 6) * 55;
  const rot = (idx % 2 === 0 ? 1 : -1) * (240 + (idx % 5) * 90);
  return {
    id: idx,
    color: colors[idx % colors.length],
    dx: `${spread}px`,
    dy: `${drop}px`,
    delay: `${delay}ms`,
    rot: `${rot}deg`,
    round: idx % 4 === 0,
  };
});

function isAnyKeyDown(pressed: ReadonlySet<string>, keys: readonly string[]) {
  return keys.some((key) => pressed.has(key));
}

interface AssemblyWorkbenchProps {
  model: FurnitureModelDefinition;
  allModels: FurnitureModelDefinition[];
  initialMode?: AppMode;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onModeChange: (mode: AppMode) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  isCompleted: boolean;
  completedCount?: number;
  totalCatalogCount?: number;
  onCompleteBuild: () => void;
  onSelectModel: (modelId: string) => void;
  onBackHome: () => void;
}

function resolveInteraction(
  task: BuildTask | null,
  primarySpec: PartSpec | null,
): BuildInteractionKind {
  if (!task) return 'snap';
  if (task.interaction) return task.interaction;
  if (primarySpec?.screwAxis) return 'screw';
  return 'snap';
}

/** Interactive tactile push-to-fit track for drawers & sliding back panels */
const SlideTrackControl: React.FC<{
  value: number;
  onChange: (v: number) => void;
  onCommit: () => void;
  label?: string;
}> = ({ value, onChange, onCommit, label: customLabel }) => {
  const { t } = useLocale();
  const label = customLabel ?? t('slide');
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastBucketRef = useRef(0);
  const committedRef = useRef(false);

  useEffect(() => {
    if (value === 0) {
      committedRef.current = false;
      lastBucketRef.current = 0;
    }
  }, [value]);

  const updateFromClientX = (clientX: number) => {
    if (committedRef.current) return;
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 22;
    const ratio = Math.max(0, Math.min(1, (clientX - (rect.left + pad)) / Math.max(1, rect.width - pad * 2)));
    if (ratio >= SLIDE_COMMIT_THRESHOLD) {
      committedRef.current = true;
      draggingRef.current = false;
      onCommit();
      return;
    }
    const bucket = Math.floor(ratio * 8);
    if (bucket !== lastBucketRef.current) {
      lastBucketRef.current = bucket;
      soundEngine.playSlideTick(ratio);
    }
    onChange(ratio);
  };

  return (
    <div
      ref={trackRef}
      className="slide-track-control"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      data-build-action
      aria-keyshortcuts="ArrowLeft ArrowRight A D Space Enter"
      onKeyDown={(event) => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'End' ? 1 : event.key === 'Home' ? 0 :
          Math.max(0, Math.min(1, value + (event.key === 'ArrowUp' ? .1 : -.1)));
        if (next >= SLIDE_COMMIT_THRESHOLD) onCommit();
        else {
          soundEngine.playSlideTick(next);
          onChange(next);
        }
      }}
      onPointerCancel={() => { draggingRef.current = false; }}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
    >
      <div className="slide-track-fill" style={{ width: `${Math.round(value * 100)}%` }} />
      <span className="slide-track-hint">
        {value > 0.12 ? t('sliding', { percent: Math.round(value * 100) }) : label}
      </span>
      <div
        className="slide-track-puck"
        style={{ left: `calc(22px + (100% - 44px) * ${value})` }}
      >
        <ArrowRight size={15} strokeWidth={2.6} />
      </div>
    </div>
  );
};

export const AssemblyWorkbench: React.FC<AssemblyWorkbenchProps> = ({
  model,
  allModels,
  initialMode = 'build',
  viewMode,
  onChangeViewMode,
  onModeChange,
  soundOn,
  onToggleSound,
  isCompleted,
  completedCount = 1,
  totalCatalogCount = 250,
  onCompleteBuild,
  onSelectModel,
  onBackHome,
}) => {
  const { locale, t } = useLocale();
  const partMap = useMemo<Record<string, PartSpec>>(
    () => Object.fromEntries(model.parts.map((p) => [p.id, p])),
    [model],
  );

  const normalizedInitialMode: AppMode = initialMode === 'unpack' ? 'inspect' : initialMode;
  const [mode, setMode] = useState<AppMode>(normalizedInitialMode);
  const [inspectFlat, setInspectFlat] = useState(initialMode === 'unpack');
  const [inspectPanelTab, setInspectPanelTab] = useState<'overview' | 'prep'>(initialMode === 'unpack' ? 'prep' : 'overview');
  const [cameraMoved, setCameraMoved] = useState(false);
  const [cameraDragged, setCameraDragged] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [prepTab, setPrepTab] = useState<'tools' | 'parts'>('tools');
  const [checked, setChecked] = useState<Partial<Record<string, 'checked' | 'missing'>>>({});
  const [rowHighlight, setRowHighlight] = useState<string[]>([]);
  const [guideAutoPlay, setGuideAutoPlay] = useState(false);
  const isMobileViewport = useMobileViewport();
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
  const [mobileLiveLoupeOpen, setMobileLiveLoupeOpen] = useState(true);
  const mobileSheetBodyId = useId();
  const modeNavRef = useRef<HTMLElement>(null);
  const modeThumbRef = useRef<HTMLSpanElement>(null);
  const modeButtonRefs = useRef<Partial<Record<AppMode, HTMLButtonElement | null>>>({});
  const modeRef = useRef<AppMode>(mode);
  modeRef.current = mode;
  const prevModeRef = useRef<AppMode | null>(null);
  const lastThumbRectRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);

  const syncModeThumb = useCallback((animate: boolean) => {
    const nav = modeNavRef.current;
    const thumb = modeThumbRef.current;
    const btn = modeButtonRefs.current[modeRef.current];
    if (!nav || !thumb || !btn) return;
    const x = btn.offsetLeft;
    const y = btn.offsetTop;
    const w = btn.offsetWidth;
    const h = btn.offsetHeight;
    lastThumbRectRef.current = { x, y, w, h };

    if (!animate) thumb.style.transition = 'none';
    thumb.style.width = `${w}px`;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (!animate) {
      void thumb.offsetWidth;
      thumb.style.transition = '';
    }
    nav.dataset.thumbReady = 'true';
  }, []);

  useLayoutEffect(() => {
    const modeChanged = prevModeRef.current !== null && prevModeRef.current !== mode;
    prevModeRef.current = mode;
    syncModeThumb(modeChanged);
  }, [mode, locale, syncModeThumb]);

  useEffect(() => {
    const nav = modeNavRef.current;
    if (!nav) return;
    const snapIfLayoutChanged = () => {
      const btn = modeButtonRefs.current[modeRef.current];
      if (!btn) return;
      const prev = lastThumbRectRef.current;
      if (
        prev &&
        prev.x === btn.offsetLeft &&
        prev.y === btn.offsetTop &&
        prev.w === btn.offsetWidth &&
        prev.h === btn.offsetHeight
      ) {
        return;
      }
      syncModeThumb(false);
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(snapIfLayoutChanged) : null;
    observer?.observe(nav);
    Object.values(modeButtonRefs.current).forEach((btn) => {
      if (btn) observer?.observe(btn);
    });
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) snapIfLayoutChanged();
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [syncModeThumb]);

  const dockRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<SVGGElement>(null);
  const leaderLine = useRef<SVGPathElement>(null);
  const leaderDot = useRef<SVGCircleElement>(null);
  const liveLoupeBadgeRef = useRef<HTMLSpanElement>(null);
  const calloutElements = useRef(new Map<string, HTMLButtonElement>());
  const viewportProps = viewModeToViewportProps(viewMode);
  const overlayCallbackRef = useRef<((overlay: ProjectedStageOverlay) => void) | null>(null);
  overlayCallbackRef.current = ({ loupeAnchor, callouts }) => {
    const stage = stageRef.current;
    const offsetX = viewportRef.current?.offsetLeft ?? 0;
    const offsetY = viewportRef.current?.offsetTop ?? 0;
    const leader = leaderRef.current;
    if (stage && leader) {
      const lens = stage.querySelector<HTMLElement>(mode === 'guide' ? '.manual-loupe' : '.live-loupe-canvas');
      const lensBounds = lens?.getBoundingClientRect();
      const badge = liveLoupeBadgeRef.current;
      if (badge) badge.style.visibility = lensBounds?.width ? 'visible' : 'hidden';
      leader.style.visibility = loupeAnchor?.visible && lensBounds?.width ? 'visible' : 'hidden';
      if (lensBounds?.width) {
        const stageBounds = stage.getBoundingClientRect();
        const endX = lensBounds.left - stageBounds.left - stage.clientLeft + lensBounds.width / 2;
        const endY = lensBounds.top - stageBounds.top - stage.clientTop + lensBounds.height / 2;
        if (badge) {
          const badgeHalf = (badge.offsetWidth || 84) / 2;
          const badgeX = Math.min(stage.clientWidth - badgeHalf - 8, Math.max(badgeHalf + 8, endX));
          badge.style.left = `${badgeX}px`;
          badge.style.top = `${endY + lensBounds.height / 2 + 6}px`;
        }
        if (loupeAnchor?.visible) {
          const x = loupeAnchor.x + offsetX;
          const y = loupeAnchor.y + offsetY;
          leaderLine.current?.setAttribute('d', `M${x} ${y}L${endX} ${endY}`);
          leaderDot.current?.setAttribute('cx', String(x));
          leaderDot.current?.setAttribute('cy', String(y));
        }
      }
    }
    for (const [id, element] of calloutElements.current) {
      const point = callouts.find((callout) => callout.id === id);
      element.style.visibility = point?.visible ? 'visible' : 'hidden';
      if (point?.visible && stage) {
        const clamp = (center: number, extent: number, size: number) => {
          const inset = Math.min(size / 2 + 8, extent / 2);
          return Math.min(extent - inset, Math.max(inset, center));
        };
        const x = clamp(point.x + offsetX, stage.clientWidth, element.offsetWidth);
        const y = clamp(point.y + offsetY, stage.clientHeight, element.offsetHeight);
        element.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      }
    }
  };

  useEffect(() => {
    if (initialMode === 'unpack') {
      setMode('inspect');
      setInspectFlat(true);
      setInspectPanelTab('prep');
    } else {
      setMode(initialMode);
    }
  }, [initialMode]);

  // Inspect state
  const [explode, setExplode] = useState(0);
  const [explodeImmediate, setExplodeImmediate] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);

  // Guide state
  const [guideDirection, setGuideDirection] = useState<GuideDirection>('assemble');
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [guideReplayToken, setGuideReplayToken] = useState(0);

  // Build state
  const [builtTaskCount, setBuiltTaskCount] = useState(0);
  const committedTaskCount = useRef(0);
  const [buildRotationOffset, setBuildRotationOffset] = useState(() => {
    const first = model.buildTasks[0];
    return first ? (partMap[first.primaryPartId]?.buildRotationSteps ?? 0) : 0;
  });
  const [buildShowHints, setBuildShowHints] = useState(true);
  const [buildFeedback, setBuildFeedback] = useState(false);
  const [buildSnapToken, setBuildSnapToken] = useState(0);
  const [buildShakeToken, setBuildShakeToken] = useState(0);
  const [buildCameraCommand, setBuildCameraCommand] = useState<BuildCameraCommand | null>(null);
  const cameraCommandToken = useRef(0);
  const [pressedKeys, setPressedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const heldKeysRef = useRef(new Set<string>());
  const [actionPulse, setActionPulse] = useState<{ taskId: string; control: 'primary' | 'rotate' } | null>(null);
  const keyPulseTimer = useRef<number | null>(null);

  // Unified live interaction progress (0..1) for screw / cam-lock / tap-hammer / slide-track
  const [interactionProgress, setInteractionProgress] = useState(0);
  const [tapHits, setTapHits] = useState(0);
  const [malletHitToken, setMalletHitToken] = useState(0);
  const [isHoldingAction, setIsHoldingAction] = useState(false);

  const holdRafRef = useRef<number | null>(null);
  const holdLastTsRef = useRef<number>(0);
  const holdLastClickBucketRef = useRef<number>(-1);
  const progressRef = useRef<number>(0);
  const keyboardMotionRef = useRef<'hold' | 'slide' | null>(null);
  const pendingTapCommit = useRef<number | null>(null);

  const [resetCameraToken, setResetCameraToken] = useState(0);
  const [wobbleTestToken, setWobbleTestToken] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let lastAspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
    const observer = new ResizeObserver(([entry]) => {
      const nextAspect = entry.contentRect.width / Math.max(1, entry.contentRect.height);
      if (Math.abs(nextAspect - lastAspect) < 0.12) return;
      lastAspect = nextAspect;
      setResetCameraToken((token) => token + 1);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const activeTrayRef = useRef<HTMLButtonElement | null>(null);

  const stopHoldAction = useCallback(() => {
    setIsHoldingAction(false);
    keyboardMotionRef.current = null;
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  const resetInteractionMotion = useCallback(() => {
    stopHoldAction();
    if (pendingTapCommit.current !== null) {
      window.clearTimeout(pendingTapCommit.current);
      pendingTapCommit.current = null;
    }
    progressRef.current = 0;
    setInteractionProgress(0);
    setTapHits(0);
    holdLastClickBucketRef.current = -1;
  }, [stopHoldAction]);

  // Locale changes replace model text while keeping the same furniture and progress.
  useEffect(() => {
    resetInteractionMotion();
    setExplodeImmediate(false);
    setExplode(0);
    setInspectFlat(false);
    setInspectPanelTab('overview');
    setCameraMoved(false);
    setCameraDragged(false);
    setSelectedPartId(null);
    setHoveredPartId(null);
    setGuideStepIndex(0);
    setPrepTab('tools');
    setChecked({});
    setGuideAutoPlay(false);
    setRowHighlight([]);
    setGuideDirection('assemble');
    setGuideReplayToken((n) => n + 1);
    committedTaskCount.current = 0;
    setBuiltTaskCount(0);
    const first = model.buildTasks[0];
    setBuildRotationOffset(
      first ? (model.parts.find((p) => p.id === first.primaryPartId)?.buildRotationSteps ?? 0) : 0,
    );
    setBuildFeedback(false);
    setSwitcherOpen(false);
  }, [model.meta.id]);

  useEffect(() => {
    const item = activeTrayRef.current;
    const body = item?.closest<HTMLElement>('.paper-dock-body');
    if (mode === 'build' && item && body && body.scrollHeight > body.clientHeight) {
      const content = body.getBoundingClientRect();
      const row = item.getBoundingClientRect();
      if (row.bottom > content.bottom || row.top < content.top) body.scrollTop += row.bottom - content.bottom + 8;
    }
  }, [mode, builtTaskCount]);

  const builtPartIds = useMemo(() => {
    const ids: string[] = [];
    for (let i = 0; i < builtTaskCount; i++) {
      const t = model.buildTasks[i];
      if (t) ids.push(...t.partIds);
    }
    return ids;
  }, [builtTaskCount, model.buildTasks]);

  const activeBuildTaskIndex =
    builtTaskCount < model.buildTasks.length ? builtTaskCount : null;
  const activeBuildTask =
    activeBuildTaskIndex !== null ? model.buildTasks[activeBuildTaskIndex] : null;
  const isBuildComplete = builtTaskCount >= model.buildTasks.length;

  const activePrimarySpec = activeBuildTask ? partMap[activeBuildTask.primaryPartId] : null;
  const activeInteraction = resolveInteraction(activeBuildTask, activePrimarySpec);
  const requiredTaps = activeBuildTask?.tapCount ?? 3;
  const isCurrentBuildAligned =
    !activeBuildTask ||
    !activeBuildTask.needsAlignment ||
    buildRotationOffset % 4 === 0;

  const currentGuideStep = useMemo(() => {
    const steps = model.steps;
    const actualIdx =
      guideDirection === 'assemble' ? guideStepIndex : steps.length - 1 - guideStepIndex;
    return steps[actualIdx];
  }, [guideDirection, guideStepIndex, model.steps]);

  const canShowLiveBuildLoupe = mode === 'build' && !isBuildComplete && (
    activeInteraction === 'cam-lock' || activeInteraction === 'screw' ||
    activeInteraction === 'tap-hammer' || activeInteraction === 'click-latch'
  );
  const isLiveBuildLoupeActive = canShowLiveBuildLoupe && (!isMobileViewport || mobileLiveLoupeOpen);
  const isMobileBuildComplete = isMobileViewport && mode === 'build' && isBuildComplete;
  const showMobileSheet = mobileSheetExpanded && !isMobileBuildComplete;
  const selectPart = (id: string | null) => {
    setSelectedPartId(id);
    if (isMobileViewport && mode === 'inspect') setMobileSheetExpanded(id !== null);
  };
  useEffect(() => {
    setMobileSheetExpanded(false);
    setMobileLiveLoupeOpen(true);
  }, [mode, model.meta.id, isBuildComplete]);
  const canRotateBuildPart = activeInteraction === 'snap' && !!activeBuildTask?.needsAlignment;

  useEffect(() => {
    setBuildCameraCommand(null);
  }, [builtTaskCount, model.meta.id, mode]);

  useEffect(() => {
    if (mode === 'build') stageRef.current?.focus({ preventScroll: true });
    else resetInteractionMotion();
  }, [mode, resetInteractionMotion]);

  const commitCurrentBuildTask = useCallback(
    () => {
      if (!activeBuildTask || committedTaskCount.current !== builtTaskCount) return;
      const nextCount = builtTaskCount + 1;
      // Pointer handlers, keyboard frames and the mallet timer can reach the same step.
      committedTaskCount.current = nextCount;
      resetInteractionMotion();
      soundEngine.playStepComplete(activeInteraction);
      setBuildSnapToken((n) => n + 1);
      setBuildFeedback(false);
      setBuiltTaskCount(nextCount);

      if (nextCount < model.buildTasks.length) {
        const nextPrimary = partMap[model.buildTasks[nextCount].primaryPartId];
        setBuildRotationOffset(nextPrimary?.buildRotationSteps ?? 0);
      } else {
        onCompleteBuild();
        setTimeout(() => {
          soundEngine.playCompleteChime();
          setWobbleTestToken((n) => n + 1);
        }, 210);
      }
    },
    [
      activeBuildTask,
      activeInteraction,
      builtTaskCount,
      model.buildTasks,
      partMap,
      resetInteractionMotion,
      onCompleteBuild,
    ],
  );

  // Hold-to-run animation for 'screw' (Allen key ratchet) & 'cam-lock' (180° screwdriver twist)
  const startHoldAction = useCallback(() => {
    if (!activeBuildTask || holdRafRef.current !== null) return;
    if (activeInteraction !== 'screw' && activeInteraction !== 'cam-lock') return;

    const duration =
      activeInteraction === 'cam-lock' ? CAM_LOCK_DURATION_MS : TIGHTEN_DURATION_MS;
    const isCam = activeInteraction === 'cam-lock';

    setIsHoldingAction(true);
    setBuildFeedback(false);
    holdLastTsRef.current = performance.now();

    const tick = (now: number) => {
      const dt = now - holdLastTsRef.current;
      holdLastTsRef.current = now;
      const next = Math.min(1, progressRef.current + dt / duration);
      progressRef.current = next;
      setInteractionProgress(next);

      if (next >= 1) {
        commitCurrentBuildTask();
        return;
      }

      const buckets = isCam ? 4 : 6;
      const bucket = Math.floor(next * buckets);
      if (bucket > holdLastClickBucketRef.current) {
        holdLastClickBucketRef.current = bucket;
        if (isCam) soundEngine.playCamLockTurn(next);
        else soundEngine.playSingleRatchetClick(next);
      }

      holdRafRef.current = requestAnimationFrame(tick);
    };

    holdRafRef.current = requestAnimationFrame(tick);
  }, [activeBuildTask, activeInteraction, commitCurrentBuildTask]);

  const startSlideMotion = useCallback((automatic: boolean) => {
    if (!activeBuildTask || activeInteraction !== 'slide-track') return;
    if (automatic && keyboardMotionRef.current === 'slide') stopHoldAction();
    if (holdRafRef.current !== null) return;
    keyboardMotionRef.current = automatic ? null : 'slide';
    holdLastTsRef.current = performance.now();

    const tick = (now: number) => {
      const keys = heldKeysRef.current;
      const direction = automatic ? 1 : Number(isAnyKeyDown(keys, SLIDE_FORWARD_KEYS)) - Number(isAnyKeyDown(keys, SLIDE_BACK_KEYS));
      const elapsed = Math.min(50, now - holdLastTsRef.current);
      holdLastTsRef.current = now;
      const previous = progressRef.current;
      const next = Math.max(0, Math.min(1, previous + direction * elapsed / (automatic ? 320 : 850)));
      progressRef.current = next;
      setInteractionProgress(next);
      if (next >= SLIDE_COMMIT_THRESHOLD) {
        commitCurrentBuildTask();
        return;
      }
      if (Math.floor(next * 8) !== Math.floor(previous * 8)) soundEngine.playSlideTick(next);
      holdRafRef.current = requestAnimationFrame(tick);
    };
    holdRafRef.current = requestAnimationFrame(tick);
  }, [activeBuildTask, activeInteraction, commitCurrentBuildTask, stopHoldAction]);

  // Step-by-step wooden mallet tap for 'tap-hammer'
  const handleMalletTap = useCallback(() => {
    if (!activeBuildTask || activeInteraction !== 'tap-hammer' || pendingTapCommit.current !== null) return;
    const nextHits = Math.round(progressRef.current * requiredTaps) + 1;
    setMalletHitToken((n) => n + 1);

    if (nextHits >= requiredTaps) {
      progressRef.current = 1;
      setInteractionProgress(1);
      setTapHits(nextHits);
      pendingTapCommit.current = window.setTimeout(() => {
        pendingTapCommit.current = null;
        commitCurrentBuildTask();
      }, 115);
    } else {
      soundEngine.playMalletTap(nextHits, requiredTaps);
      const ratio = nextHits / requiredTaps;
      progressRef.current = ratio;
      setInteractionProgress(ratio);
      setTapHits(nextHits);
    }
  }, [activeBuildTask, activeInteraction, requiredTaps, commitCurrentBuildTask]);

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) cancelAnimationFrame(holdRafRef.current);
      if (pendingTapCommit.current !== null) window.clearTimeout(pendingTapCommit.current);
      if (keyPulseTimer.current !== null) window.clearTimeout(keyPulseTimer.current);
    };
  }, []);

  const switchMode = useCallback(
    (nextMode: AppMode) => {
      resetInteractionMotion();
      soundEngine.playUiPress();
      setMode(nextMode);
      onModeChange(nextMode);
      setGuideAutoPlay(false);
      setRowHighlight([]);
      setSelectedPartId(null);
      setBuildFeedback(false);
      if (nextMode === 'inspect') {
        setResetCameraToken((n) => n + 1);
      }
    },
    [resetInteractionMotion, onModeChange],
  );

  const handleGuideStepChange = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(model.steps.length - 1, nextIdx));
      setGuideAutoPlay(false);
      setGuideStepIndex(clamped);
      setRowHighlight([]);
      setGuideReplayToken((n) => n + 1);
      soundEngine.playUiPress();
    },
    [model.steps.length],
  );

  const toggleGuideAutoPlay = useCallback(() => {
    if (guideAutoPlay) {
      setGuideAutoPlay(false);
      soundEngine.playUiPress();
      return;
    }
    const lastIdx = Math.max(0, model.steps.length - 1);
    setRowHighlight([]);
    if (guideStepIndex >= lastIdx) {
      setGuideStepIndex(0);
      setGuideReplayToken((n) => n + 1);
    } else if (guideStepIndex > 0) {
      setGuideStepIndex(guideStepIndex + 1);
      setGuideReplayToken((n) => n + 1);
    } else {
      setGuideReplayToken((n) => n + 1);
    }
    soundEngine.playUiPress();
    setGuideAutoPlay(true);
  }, [guideAutoPlay, guideStepIndex, model.steps.length]);

  useEffect(() => {
    if (mode !== 'guide' || !guideAutoPlay) return;
    const steps = model.steps;
    if (steps.length === 0) {
      setGuideAutoPlay(false);
      return;
    }
    const actualIdx = guideDirection === 'assemble' ? guideStepIndex : steps.length - 1 - guideStepIndex;
    const activeStep = steps[actualIdx];
    const soundTimer = window.setTimeout(() => {
      soundEngine.playStepComplete(activeStep?.usesAllenKey ? 'screw' : 'snap');
    }, 380);

    const stepTimer = window.setTimeout(() => {
      if (guideStepIndex < steps.length - 1) {
        setGuideStepIndex((prev) => prev + 1);
        setGuideReplayToken((n) => n + 1);
      } else {
        if (guideDirection === 'assemble') soundEngine.playCompleteChime();
        setGuideAutoPlay(false);
      }
    }, 2050);

    return () => {
      window.clearTimeout(soundTimer);
      window.clearTimeout(stepTimer);
    };
  }, [mode, guideAutoPlay, guideStepIndex, guideDirection, model.steps]);

  const handleRotateBuildPart = useCallback(() => {
    if (!activeBuildTask || !activeBuildTask.needsAlignment) return;
    setBuildRotationOffset((prev) => (prev + 1) % 4);
    setBuildFeedback(false);
    soundEngine.playRotateTick();
  }, [activeBuildTask]);

  const handlePlaceBuildPart = useCallback(() => {
    if (!activeBuildTask) return;

    if (activeInteraction === 'tap-hammer') {
      handleMalletTap();
      return;
    }
    if (activeInteraction === 'slide-track') {
      startSlideMotion(true);
      return;
    }
    if (activeInteraction === 'click-latch') {
      commitCurrentBuildTask();
      return;
    }

    if (activeBuildTask.needsAlignment && buildRotationOffset % 4 !== 0) {
      setBuildShakeToken((n) => n + 1);
      setBuildFeedback(true);
      soundEngine.playMisalignedBump();
      return;
    }

    commitCurrentBuildTask();
  }, [
    activeBuildTask,
    activeInteraction,
    buildRotationOffset,
    commitCurrentBuildTask,
    handleMalletTap,
    startSlideMotion,
  ]);

  const handleClickActive3DPart = useCallback(() => {
    if (!activeBuildTask) return;
    if (activeInteraction === 'tap-hammer') {
      handleMalletTap();
    } else if (activeInteraction === 'slide-track') {
      startSlideMotion(true);
    } else if (activeInteraction === 'screw' || activeInteraction === 'cam-lock') {
      commitCurrentBuildTask();
    } else if (activeInteraction === 'click-latch') {
      commitCurrentBuildTask();
    } else if (activeBuildTask.needsAlignment) {
      handleRotateBuildPart();
    } else {
      handlePlaceBuildPart();
    }
  }, [
    activeBuildTask,
    activeInteraction,
    handleMalletTap,
    startSlideMotion,
    handleRotateBuildPart,
    handlePlaceBuildPart,
    commitCurrentBuildTask,
  ]);

  const handleResetBuild = useCallback(() => {
    resetInteractionMotion();
    committedTaskCount.current = 0;
    setBuiltTaskCount(0);
    setBuildCameraCommand(null);
    const first = model.buildTasks[0];
    setBuildRotationOffset(first ? (partMap[first.primaryPartId]?.buildRotationSteps ?? 0) : 0);
    setBuildFeedback(false);
    soundEngine.playUiPress();
  }, [model.buildTasks, partMap, resetInteractionMotion]);

  const resetCamera = () => {
    setResetCameraToken((token) => token + 1);
    setCameraMoved(false);
    setCameraDragged(false);
    soundEngine.playUiPress();
  };

  const handleWobbleTest = useCallback(() => {
    setWobbleTestToken((n) => n + 1);
    soundEngine.playWobbleCreak();
  }, []);

  const toggleBuildHints = useCallback(() => {
    setBuildShowHints((show) => !show);
    soundEngine.playUiPress();
  }, []);

  const clearKeyboardInput = useCallback(() => {
    heldKeysRef.current.clear();
    setPressedKeys(new Set());
    if (keyboardMotionRef.current) stopHoldAction();
    if (keyPulseTimer.current !== null) {
      window.clearTimeout(keyPulseTimer.current);
      keyPulseTimer.current = null;
    }
    setActionPulse(null);
  }, [stopHoldAction]);

  useEffect(() => {
    clearKeyboardInput();
  }, [mode, model.meta.id, clearKeyboardInput]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.isContentEditable || target?.closest('input, textarea, select, [role="textbox"]')) return;
      if (event.code === 'KeyM' || event.key.toLowerCase() === 'm') {
        event.preventDefault();
        if (!event.repeat) onToggleSound();
        return;
      }
      if (target?.closest('[role="menu"]')) return;
      const control = target?.closest('button, [role="slider"], summary, a');
      if (mode === 'guide' && !control) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          handleGuideStepChange(guideStepIndex + (event.key === 'ArrowRight' ? 1 : -1));
          return;
        }
        if (event.code === 'Space' || event.key === ' ') {
          event.preventDefault();
          if (!event.repeat) toggleGuideAutoPlay();
          return;
        }
      }
      if (mode !== 'build') return;

      const code = event.code || (event.key === ' ' ? 'Space' : event.key);
      const primary = PRIMARY_KEYS.includes(code);
      const slide = activeInteraction === 'slide-track' && SLIDE_KEYS.includes(code);
      const rotate = code === 'KeyR' && canRotateBuildPart;
      const command = slide ? undefined : CAMERA_COMMAND_KEYS[code] ??
        (event.key === '+' || event.key === '=' ? 'zoom-in' : event.key === '-' ? 'zoom-out' : undefined);
      const canAct = !isBuildComplete && !!activeBuildTask;
      if (primary && control && !control.hasAttribute('data-build-action')) return;
      if (!(command || code === 'KeyH' || code === 'KeyV' || (canAct && (primary || slide || rotate)))) return;
      event.preventDefault();

      const keys = heldKeysRef.current;
      if (!keys.has(code)) {
        keys.add(code);
        setPressedKeys(new Set(keys));
      }
      if (command) {
        setBuildCameraCommand({ token: ++cameraCommandToken.current, kind: command });
        return;
      }
      if (event.repeat) return;
      if (code === 'KeyH') toggleBuildHints();
      else if (code === 'KeyV') {
        onChangeViewMode(NEXT_VIEW_MODE[viewMode]);
        soundEngine.playUiPress();
      } else if (slide) {
        startSlideMotion(false);
      } else if (activeBuildTask) {
        if (rotate || primary) {
          if (keyPulseTimer.current !== null) window.clearTimeout(keyPulseTimer.current);
          setActionPulse({ taskId: activeBuildTask.id, control: rotate ? 'rotate' : 'primary' });
          keyPulseTimer.current = window.setTimeout(() => {
            keyPulseTimer.current = null;
            setActionPulse(null);
          }, 110);
        }
        if (rotate) handleRotateBuildPart();
        else if (activeInteraction === 'screw' || activeInteraction === 'cam-lock') {
          if (holdRafRef.current === null) {
            keyboardMotionRef.current = 'hold';
            startHoldAction();
          }
        } else handlePlaceBuildPart();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const keys = heldKeysRef.current;
      if (!keys.delete(event.code || (event.key === ' ' ? 'Space' : event.key))) return;
      setPressedKeys(new Set(keys));
      const activeMotionKeys = keyboardMotionRef.current === 'slide' ? SLIDE_KEYS : PRIMARY_KEYS;
      if (keyboardMotionRef.current && !isAnyKeyDown(keys, activeMotionKeys)) stopHoldAction();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeyboardInput);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeyboardInput);
    };
  }, [
    mode, guideStepIndex, isBuildComplete, activeInteraction, activeBuildTask, canRotateBuildPart, viewMode, onChangeViewMode,
    handleGuideStepChange, toggleGuideAutoPlay, handleRotateBuildPart, handlePlaceBuildPart, startHoldAction, stopHoldAction, startSlideMotion,
    toggleBuildHints, clearKeyboardInput, onToggleSound,
  ]);

  const keyboardPrimaryPressed = isAnyKeyDown(pressedKeys, PRIMARY_KEYS);
  const isActionPulsing = (control: 'primary' | 'rotate') =>
    !!activeBuildTask && actionPulse?.taskId === activeBuildTask.id && actionPulse.control === control;
  const primaryPressClass = keyboardPrimaryPressed || isActionPulsing('primary') ? ' key-pressed' : '';
  const rotatePressClass = pressedKeys.has('KeyR') || isActionPulsing('rotate') ? ' key-pressed' : '';

  const selectedPart = selectedPartId ? partMap[selectedPartId] : null;


  const renderStatusBadge = () => {
    if (!activeBuildTask) return null;
    switch (activeInteraction) {
      case 'screw':
        return (
          <span className="status-tag hold">
            <Hand size={13} />
            <span>{t('tighten')}</span>
          </span>
        );
      case 'cam-lock':
        return (
          <span className="status-tag hold">
            <Disc size={13} />
            <span>{t('cam')}</span>
          </span>
        );
      case 'tap-hammer':
        return (
          <span className="status-tag rotate">
            <Hammer size={13} />
            <span>
              {t('tapStatus', { current: tapHits, total: requiredTaps })}
            </span>
          </span>
        );
      case 'slide-track':
        return (
          <span className="status-tag hold">
            <ArrowRight size={13} />
            <span>{t('slide')}</span>
          </span>
        );
      case 'click-latch':
        return (
          <span className="status-tag ready">
            <MousePointerClick size={13} />
            <span>{t('latch')}</span>
          </span>
        );
      default:
        return activeBuildTask.needsAlignment ? (
          <span className={`status-tag ${isCurrentBuildAligned ? 'ready' : 'rotate'}`}>
            {isCurrentBuildAligned ? (
              <>
                <Check size={13} />
                <span>{t('aligned')}</span>
              </>
            ) : (
              <>
                <RotateCw size={13} />
                <span>{t('align')}</span>
              </>
            )}
          </span>
        ) : (
          <span className="status-tag ready">
            <Check size={13} />
            <span>{t('ready')}</span>
          </span>
        );
    }
  };

  const renderPrimaryInteractionControl = (compactMobile = false) => {
    if (!activeBuildTask) return null;

    if (activeInteraction === 'slide-track') {
      return (
        <SlideTrackControl
          value={interactionProgress}
          onChange={(v) => {
            stopHoldAction();
            progressRef.current = v;
            setInteractionProgress(v);
          }}
          onCommit={commitCurrentBuildTask}
          label={t('slide')}
        />
      );
    }

    if (activeInteraction === 'tap-hammer') {
      return (
        <button
          type="button"
          className={`g-btn g-btn-yellow grow tap-hammer-btn${primaryPressClass}`}
          data-build-action
          aria-keyshortcuts="Space Enter"
          onClick={handleMalletTap}
        >
          <Hammer size={15} />
          <span>{t('tap')}</span>
          <span className="tap-pips" aria-hidden="true">
            {Array.from({ length: requiredTaps }).map((_, i) => (
              <span key={i} className={`tap-pip ${i < tapHits ? 'hit' : ''}`} />
            ))}
          </span>
          {!compactMobile && <span className="kbd">{t('keySpace')}</span>}
        </button>
      );
    }

    if (activeInteraction === 'cam-lock') {
      const deg = Math.round(interactionProgress * 180);
      return (
        <button
          type="button"
          className={`g-btn g-btn-hold grow${isHoldingAction ? ' holding' : ''}${primaryPressClass}`}
          data-build-action
          aria-keyshortcuts="Space Enter"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            startHoldAction();
          }}
          onPointerUp={stopHoldAction}
          onPointerCancel={stopHoldAction}
          onLostPointerCapture={stopHoldAction}
        >
          <span
            className="hold-fill"
            style={{ transform: `scaleX(${interactionProgress})` }}
            aria-hidden="true"
          />
          <span className="btn-content">
            <Disc
              size={15}
              style={{ transform: `rotate(${deg}deg)`, transition: 'transform 60ms linear' }}
            />
            <span>{isHoldingAction ? t('camProgress', { degrees: deg }) : t('cam')}</span>
            {!compactMobile && <span className="kbd">{t('keySpace')}</span>}
          </span>
        </button>
      );
    }

    if (activeInteraction === 'screw') {
      return (
        <button
          type="button"
          className={`g-btn g-btn-hold grow${isHoldingAction ? ' holding' : ''}${primaryPressClass}`}
          data-build-action
          aria-keyshortcuts="Space Enter"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            startHoldAction();
          }}
          onPointerUp={stopHoldAction}
          onPointerCancel={stopHoldAction}
          onLostPointerCapture={stopHoldAction}
        >
          <span
            className="hold-fill"
            style={{ transform: `scaleX(${interactionProgress})` }}
            aria-hidden="true"
          />
          <span className="btn-content">
            <Wrench size={14} />
            <span>
              {isHoldingAction
                ? t('tightening', { percent: Math.round(interactionProgress * 100) })
                : t('tighten')}
            </span>
            {!compactMobile && <span className="kbd">{t('keySpace')}</span>}
          </span>
        </button>
      );
    }

    if (activeInteraction === 'click-latch') {
      return (
        <button
          type="button"
          className={`g-btn g-btn-blue grow${primaryPressClass}`}
          data-build-action
          aria-keyshortcuts="Space Enter"
          onClick={() => commitCurrentBuildTask()}
        >
          <MousePointerClick size={15} />
          <span>{t('latch')}</span>
          {!compactMobile && <span className="kbd">{t('keySpace')}</span>}
        </button>
      );
    }

    return (
      <>
        {activeBuildTask.needsAlignment && (
          <button
            type="button"
            className={`g-btn${compactMobile ? ' grow' : ''}${rotatePressClass}`}
            aria-keyshortcuts="R"
            onClick={handleRotateBuildPart}
          >
            <RotateCw size={14} />
            <span>{compactMobile ? t('rotateQuarter') : t('rotate')}</span>
            {!compactMobile && <span className="kbd">R</span>}
          </button>
        )}
        <button
          type="button"
          className={`g-btn grow ${isCurrentBuildAligned ? 'g-btn-blue' : 'g-btn-yellow'}${primaryPressClass}`}
          data-build-action
          aria-keyshortcuts="Space Enter"
          onClick={handlePlaceBuildPart}
        >
          <span>{isCurrentBuildAligned ? t('snap') : t('rotateFirst')}</span>
          {!compactMobile && <span className="kbd">{t('keySpace')}</span>}
        </button>
      </>
    );
  };

  const prep = model.prepGuide;
  const viewportMode: AppMode = mode === 'inspect' && inspectFlat ? 'unpack' : mode;
  const guide = currentGuideStep;
  const buildGuide = activeBuildTask?.guideStepIndex != null
    ? model.steps[activeBuildTask.guideStepIndex] : undefined;
  const stageStep = mode === 'guide' ? guide : mode === 'build' ? buildGuide : undefined;
  const loupe = mode === 'guide' ? guide?.loupe : undefined;
  const callouts = viewportMode === 'unpack' ? prep?.unpackCallouts ?? [] : stageStep?.callouts ?? [];
  const assemble = guideDirection === 'assemble';
  const guideTitle = assemble ? guide?.title : guide?.disassembleTitle;
  const guideDescription = assemble ? guide?.description : guide?.disassembleDescription;
  const guideTip = assemble ? guide?.caution?.text ?? guide?.tip : guide?.disassembleTip;
  const CautionIcon = assemble && guide?.caution
    ? ({ protect: Shield, 'two-people': Users, wall: CircleAlert, align: Ruler }[guide.caution.icon])
    : CircleAlert;
  const distinct = (message: string | undefined, ...others: (string | undefined)[]) => {
    const normalized = (value?: string) => value?.trim().replace(/[。！.!]+$/, '');
    return !!normalized(message) && others.every((other) => normalized(other) !== normalized(message));
  };
  const isLastGuideStep = guideStepIndex >= model.steps.length - 1;
  const guideAutoLabel = t(guideAutoPlay ? 'pauseAuto' : assemble ? 'autoInstall' : 'autoDisassemble');
  const modeTabs: { id: AppMode; label: string }[] = [
    { id: 'inspect', label: t('mode.inspect') },
    { id: 'guide', label: t('mode.guide') },
    { id: 'build', label: t('mode.build') },
  ];
  const highlight = (ids?: string[]) => setRowHighlight(ids ?? []);
  const highlightProps = (ids?: string[]) => ({
    'data-highlighted': ids?.some((id) => rowHighlight.includes(id) || id === hoveredPartId),
    onPointerEnter: () => highlight(ids), onPointerLeave: () => highlight(),
    onFocus: () => highlight(ids), onBlur: () => highlight(),
  });
  const paperModeProps = { mode: viewportMode, highlightedPartIds: rowHighlight, guidePaused: false, guideSlowMotion: false, overlayCallbackRef };
  const actionKeyLabel = activeInteraction === 'slide-track' ? '→ / D' : t('keySpace');
  const actionLabel = t(BUILD_ACTION_LABELS[activeInteraction]) + (activeInteraction === 'tap-hammer' ? ` ×${requiredTaps}` : '');
  const keyHint = (keys: string, label: string, pressed: boolean) => (
    <span className={`build-kbd-chip${pressed ? ' pressed' : ''}`}>
      <kbd>{keys}</kbd><span>{label}</span>
    </span>
  );
  const checkedCount = prep?.checklist.filter((item) => checked[item.id] === 'checked').length ?? 0;

  const guidePartCount = guide?.partIds.length ?? 0;
  const panelCount = model.parts.filter((part) => part.category !== 'hardware').length;
  const sheetInfo = mode === 'guide' ? {
    meta: t('stepOf', { step: guideStepIndex + 1, total: model.steps.length }),
    title: guideTitle,
    badge: t('stepPartCount', { count: guidePartCount }),
    tone: 'step' as const,
  } : mode === 'build' ? {
    meta: isBuildComplete
      ? t('finished')
      : t('stepOf', { step: Math.min(builtTaskCount + 1, model.buildTasks.length), total: model.buildTasks.length }),
    title: isBuildComplete ? t('congratulations', { series: model.meta.series }) : activeBuildTask?.label,
    badge: isBuildComplete ? t('completed') : buildFeedback ? t('misaligned') : actionLabel,
    tone: isBuildComplete ? ('done' as const) : buildFeedback ? ('warn' as const) : ('step' as const),
  } : {
    meta: selectedPart
      ? (selectedPart.dimensions || t('partDetails'))
      : `${model.meta.dimensions} · ${t('partCounts', { panels: panelCount, hardware: model.meta.hardwareCount })}`,
    title: selectedPart?.name ?? `${model.meta.series} · ${model.meta.cnName}`,
    badge: selectedPart ? t('partDetails') : t(inspectFlat || inspectPanelTab === 'prep' ? 'prepDrawer' : 'partIndex'),
    tone: 'default' as const,
  };
  const stageControls = <>
    {mode === 'inspect' && (
      <div className="stage-center-dock inspect-dock" role="region" aria-label={t('explode')}>
        <ScaleSlider
          value={inspectFlat ? 0 : explode}
          onChange={(v) => {
            if (inspectFlat) setInspectFlat(false);
            setExplodeImmediate(true);
            setExplode(v);
          }}
        />
        <button
          type="button"
          className={`paper-button${!inspectFlat && explode > 0.05 ? ' primary' : ''}`}
          onClick={() => {
            soundEngine.playUiPress();
            setExplodeImmediate(false);
            if (inspectFlat) {
              setInspectFlat(false);
              setExplode(1);
            } else {
              setExplode(explode > 0.05 ? 0 : 1);
            }
          }}
        >
          {!inspectFlat && explode > 0.05 ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          <span>{!inspectFlat && explode > 0.05 ? t('collapse') : t('expand')}</span>
        </button>
        <button
          type="button"
          className={`paper-button${inspectFlat ? ' primary' : ''}`}
          aria-pressed={inspectFlat}
          onClick={() => {
            soundEngine.playUiPress();
            setExplodeImmediate(false);
            const nextFlat = !inspectFlat;
            setInspectFlat(nextFlat);
            if (nextFlat) setExplode(0);
          }}
        >
          <LayoutGrid size={13} />
          <span>{t('flatLay')}</span>
        </button>
      </div>
    )}

    {mode === 'guide' && (isMobileViewport ? (
      <div className="mobile-guide-console" role="region" aria-label={t('mode.guide')}>
        <div className="mobile-guide-meta-row">
          <nav className="guide-step-dots" aria-label={t('jumpStep')}>
            {model.steps.map((step, i) => (
              <button
                key={step.index}
                type="button"
                aria-current={i === guideStepIndex ? 'step' : undefined}
                aria-label={t('step', { step: i + 1 })}
                title={t('step', { step: i + 1 })}
                onClick={() => handleGuideStepChange(i)}
              />
            ))}
          </nav>
          <div className="mobile-guide-util-group">
            <button
              type="button"
              className="paper-button icon mobile-guide-util-btn"
              disabled={guideStepIndex === 0}
              aria-label={t('guideStartOver')}
              title={t('guideStartOver')}
              onClick={() => handleGuideStepChange(0)}
            >
              <SkipBack size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="paper-button icon mobile-guide-util-btn"
              aria-label={t('replay')}
              title={t('replay')}
              onClick={() => {
                setGuideAutoPlay(false);
                setGuideReplayToken((n) => n + 1);
                soundEngine.playUiPress();
              }}
            >
              <RotateCw size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`paper-button icon mobile-guide-util-btn${guideAutoPlay ? ' active' : ''}`}
              aria-label={guideAutoLabel}
              title={guideAutoLabel}
              aria-pressed={guideAutoPlay}
              onClick={toggleGuideAutoPlay}
            >
              {guideAutoPlay ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <div className="mobile-guide-primary-row">
          <button
            type="button"
            className="paper-button mobile-guide-prev"
            disabled={guideStepIndex === 0}
            aria-label={t('previous')}
            onClick={() => handleGuideStepChange(guideStepIndex - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{t('previous')}</span>
          </button>
          <button
            type="button"
            className={`paper-button mobile-guide-next ${isLastGuideStep ? 'primary guide-build-btn' : 'guide-next-btn'}`}
            onClick={() => {
              if (isLastGuideStep) switchMode('build');
              else handleGuideStepChange(guideStepIndex + 1);
            }}
          >
            <span>{t(isLastGuideStep ? 'startBuild' : 'upNext')}</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    ) : (
      <div
        className="stage-center-dock guide-theater-bar"
        role="region"
        aria-label={t('mode.guide')}
        style={{
          '--guide-steps': model.steps.length,
          '--guide-digits': String(model.steps.length).length,
        } as React.CSSProperties}
      >
        <div className="guide-dock-group guide-dock-playback">
          <button
            type="button"
            className="paper-button guide-ghost-btn guide-auto-btn"
            aria-label={guideAutoLabel}
            title={guideAutoLabel}
            aria-pressed={guideAutoPlay}
            aria-keyshortcuts="Space"
            onClick={toggleGuideAutoPlay}
          >
            {guideAutoPlay ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            {/* Both labels share one grid cell so Auto ↔ Pause never changes the dock width. */}
            <span className="guide-swap-label" aria-hidden="true">
              <span data-active={!guideAutoPlay || undefined}>{t('guideAutoShort')}</span>
              <span data-active={guideAutoPlay || undefined}>{t('pause')}</span>
            </span>
          </button>
          <button
            type="button"
            className="paper-button icon guide-ghost-btn"
            aria-label={t('replay')}
            title={t('replay')}
            onClick={() => {
              setGuideAutoPlay(false);
              setGuideReplayToken((n) => n + 1);
              soundEngine.playUiPress();
            }}
          >
            <RotateCw size={14} aria-hidden="true" />
          </button>
        </div>
        <span className="guide-dock-divider" aria-hidden="true" />
        <div className="guide-dock-group guide-dock-progress">
          <nav className="guide-step-dots" aria-label={t('jumpStep')}>
            {model.steps.map((step, i) => (
              <button
                key={step.index}
                type="button"
                aria-current={i === guideStepIndex ? 'step' : undefined}
                data-done={i < guideStepIndex || undefined}
                aria-label={t('step', { step: i + 1 })}
                title={t('step', { step: i + 1 })}
                onClick={() => handleGuideStepChange(i)}
              />
            ))}
          </nav>
          <span className="guide-step-count" aria-hidden="true">
            <strong>{guideStepIndex + 1}</strong>
            <span className="guide-step-count-sep">/</span>
            {model.steps.length}
          </span>
        </div>
        <span className="guide-dock-divider" aria-hidden="true" />
        <div className="guide-dock-group guide-dock-nav">
          <button
            type="button"
            className="paper-button icon guide-ghost-btn"
            disabled={guideStepIndex === 0}
            aria-label={t('previous')}
            title={t('previous')}
            onClick={() => handleGuideStepChange(guideStepIndex - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`paper-button guide-next-btn${isLastGuideStep ? ' is-last' : ' primary'}`}
            disabled={isLastGuideStep}
            onClick={() => handleGuideStepChange(guideStepIndex + 1)}
          >
            <span>{t(isLastGuideStep ? 'guideLastStep' : 'upNext')}</span>
            {isLastGuideStep ? <Check size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>
    ))}

  </>;
  const buildControls = isBuildComplete ? (isMobileViewport ? <>
    <button
      type="button"
      className="paper-button icon mobile-complete-restart"
      aria-label={t('restart')}
      title={t('restart')}
      onClick={handleResetBuild}
    >
      <RotateCcw size={16} aria-hidden="true" />
    </button>
    <button
      type="button"
      className="paper-button mobile-complete-wobble"
      onClick={handleWobbleTest}
    >
      {t('wobble')}
    </button>
    <button type="button" className="paper-button primary mobile-complete-home" onClick={onBackHome}>
      <span>{t('backShelf')}</span>
      <ArrowRight size={15} aria-hidden="true" />
    </button>
  </> : <>
    <button
      type="button"
      className="paper-button"
      onClick={handleWobbleTest}
    >
      {t('wobble')}
    </button>
    <button type="button" className="paper-button primary" onClick={onBackHome}>
      <span>{t('backShelf')}</span>
      <ArrowRight size={15} />
    </button>
  </>) : renderPrimaryInteractionControl(isMobileViewport);

  return (
    <div className="studio-shell paper-studio">
      <header className="paper-topbar">
        <div className="paper-identity">
          <button type="button" className="paper-button" aria-label={t('shelf')} onClick={onBackHome}><ArrowLeft size={15} /><span>{t('shelf')}</span></button>
          <div className="paper-switcher">
            <button className="paper-model" aria-expanded={switcherOpen} onClick={() => setSwitcherOpen(!switcherOpen)}
              onKeyDown={(event) => { if (event.key === 'Escape') setSwitcherOpen(false); }}>
              <BrandMark className="paper-mark" />
              <span><strong>{model.meta.series}</strong><small>{model.meta.cnName} · {model.meta.dimensions}</small></span>
              <ChevronRight size={14} />
            </button>
            {switcherOpen && <div className="paper-dropdown" onKeyDown={(event) => { if (event.key === 'Escape') setSwitcherOpen(false); }}>
              {allModels.map((candidate) => (
                <button key={candidate.meta.id} onClick={() => { setSwitcherOpen(false); onSelectModel(candidate.meta.id); }}
                  aria-current={candidate.meta.id === model.meta.id ? 'true' : undefined}>
                  <PartIcon kind={getIconForFurniture(candidate.meta.category)} size={24} />
                  <strong>{candidate.meta.series}</strong><span>{candidate.meta.cnName}</span>
                </button>
              ))}
            </div>}
          </div>
        </div>

        <nav className="paper-modes" ref={modeNavRef} aria-label={t('modes')}>
          <span className="paper-modes-thumb" ref={modeThumbRef} aria-hidden="true" />
          {modeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              ref={(el) => { modeButtonRefs.current[tab.id] = el; }}
              aria-current={mode === tab.id ? 'step' : undefined}
              onClick={() => switchMode(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="paper-toolbar" role="toolbar" aria-label={t('toolbar')}>
          <ViewModeToggle value={viewMode} onChange={onChangeViewMode} />
          <LanguageSwitcher />
          <button className="paper-button icon" title={t('sound') + ' (M)'} aria-label={t('sound')} aria-keyshortcuts="M" aria-pressed={soundOn} onClick={onToggleSound}>{soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
          <AuthorLinkButtons />
        </div>
      </header>

      <div className="paper-layout">
        <section className={`paper-stage ${loupe ? 'has-loupe' : ''}`} ref={stageRef} data-mode={mode} data-view={viewMode} tabIndex={-1} aria-label={t('stage')}>
          <div className="paper-viewport" ref={viewportRef} onPointerMove={(event) => {
            if (event.target instanceof HTMLCanvasElement && event.buttons && (event.movementX || event.movementY)) setCameraDragged(true);
          }}>
            <FurnitureViewport model={model} variant="workbench" {...viewportProps} {...paperModeProps}
              explode={inspectFlat ? 0 : explode} explodeImmediate={explodeImmediate} selectedPartId={selectedPartId} onSelectPart={selectPart}
              onHoverPart={setHoveredPartId} guideStepIndex={guideStepIndex} guideDirection={guideDirection}
              guideReplayToken={guideReplayToken} builtPartIds={builtPartIds} activeBuildTaskIndex={activeBuildTaskIndex}
              buildRotationOffset={buildRotationOffset} buildShowHints={buildShowHints} buildTightenProgress={interactionProgress}
              enableLiveBuildLoupe={isLiveBuildLoupeActive} buildCameraCommand={buildCameraCommand}
              buildMalletHitToken={malletHitToken} buildSnapFeedbackToken={buildSnapToken} buildErrorShakeToken={buildShakeToken}
              onClickGhostSlot={handlePlaceBuildPart} onClickActivePart={handleClickActive3DPart}
              resetCameraToken={resetCameraToken} onCameraMoved={(moved) => {
                setCameraMoved(moved);
                if (!moved) setCameraDragged(false);
              }} wobbleTestToken={wobbleTestToken} />
          </div>
          {(mode === 'guide' || (mode === 'build' && !isBuildComplete)) && <div className="paper-stage-step">
            <strong>{mode === 'guide' ? guideStepIndex + 1 : builtTaskCount + 1}</strong>
            {stageStep?.hardwareBadge && <span className="paper-hardware" title={stageStep.hardwareBadge.label}>
              <PartIcon kind={getIconForPartId('', stageStep.hardwareBadge.iconKind)} size={25} />{stageStep.hardwareBadge.count}×
            </span>}
          </div>}

          {(loupe || isLiveBuildLoupeActive) && <>
            <svg className="stage-leader-svg" aria-hidden="true">
              <g ref={leaderRef} style={{ visibility: 'hidden' }} fill="none" stroke="#161614" strokeWidth={1.2}>
                <path ref={leaderLine} /><circle ref={leaderDot} r={3} fill="white" />
              </g>
            </svg>
            {loupe && <ManualLoupe loupe={loupe} visualStyle={viewportProps.visualStyle} />}
            {isLiveBuildLoupeActive && (
              <span ref={liveLoupeBadgeRef} className="live-loupe-badge" style={{ visibility: 'hidden' }}>
                {t(isMobileViewport ? 'closeup' : 'liveLoupe')}
              </span>
            )}
          </>}

          {isMobileBuildComplete && (
            <>
              <div className="build-confetti-burst" aria-hidden="true">
                {CONFETTI_PIECES.map((piece) => (
                  <span
                    key={piece.id}
                    className={`confetti-piece${piece.round ? ' round' : ''}`}
                    style={{
                      '--c-color': piece.color,
                      '--c-dx': piece.dx,
                      '--c-dy': piece.dy,
                      '--c-delay': piece.delay,
                      '--c-rot': piece.rot,
                    } as React.CSSProperties}
                  />
                ))}
              </div>
              <div className="mobile-complete-banner" role="status">
                <span className="paper-check mobile-complete-seal" aria-hidden="true">
                  <Check size={16} strokeWidth={3} />
                </span>
                <div className="mobile-complete-copy">
                  <strong>{t('congratulations', { series: model.meta.series })}</strong>
                  <span>{t('collectedProgress', { current: Math.max(1, completedCount), total: totalCatalogCount })}</span>
                </div>
              </div>
            </>
          )}

          {callouts.map((callout) => <button key={callout.id} className="paper-callout"
            ref={(element) => { if (element) calloutElements.current.set(callout.id, element); else calloutElements.current.delete(callout.id); }}
            {...highlightProps(callout.partIds)} onClick={() => {
              if (mode === 'inspect') selectPart(callout.partIds?.[0] ?? null);
              if (callout.partIds) {
                highlight(callout.partIds);
                const targetId = callout.partIds[0];
                const row = Array.from(stageRef.current?.parentElement?.querySelectorAll<HTMLElement>('[data-manual-parts]') ?? []).find((el) =>
                  el.dataset.manualParts?.split(' ').includes(targetId));
                if (!isMobileViewport || showMobileSheet) row?.scrollIntoView({ block: 'nearest' });
              }
            }}>
            {callout.text}{callout.sub && <small>{callout.sub}</small>}
          </button>)}

          {!isMobileViewport && stageControls}

          {mode === 'build' && !isBuildComplete && <div className="build-kbd-strip">
            {canRotateBuildPart && keyHint('R', t('kbd.rotate'), pressedKeys.has('KeyR'))}
            {keyHint(actionKeyLabel, actionLabel, keyboardPrimaryPressed ||
              (activeInteraction === 'slide-track' && isAnyKeyDown(pressedKeys, SLIDE_KEYS)))}
          </div>}

          {isMobileViewport ? (
            <div className={`mobile-stage-top-right${loupe ? ' beside-manual-loupe' : ''}`}>
              {cameraMoved && cameraDragged && (
                <button type="button" className="paper-button camera-reset" onClick={resetCamera}>
                  <RotateCcw size={13} /> {t('resetViewShort')}
                </button>
              )}
              {canShowLiveBuildLoupe && (
                <button
                  type="button"
                  className="paper-button mobile-live-loupe-toggle"
                  aria-label={t('closeup')}
                  title={t('closeup')}
                  aria-pressed={mobileLiveLoupeOpen}
                  onClick={() => {
                    soundEngine.playUiPress();
                    setMobileLiveLoupeOpen((open) => !open);
                  }}
                >
                  <ZoomIn size={14} aria-hidden="true" />
                  <span>{t('closeup')}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="paper-stage-bottom">
              <div className="paper-micro-controls">
                {mode === 'build' && !isBuildComplete && (
                  <button
                    type="button"
                    className={`paper-button build-ghost-toggle${!buildShowHints ? ' is-hidden-ghost' : ''}${pressedKeys.has('KeyH') ? ' key-pressed' : ''}`}
                    aria-keyshortcuts="H"
                    onClick={toggleBuildHints}
                  >
                    {buildShowHints ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                    <span>{buildShowHints ? t('hideGhost') : t('showGhost')}</span>
                    <span className="kbd">H</span>
                  </button>
                )}
              </div>
              <div className="paper-stage-trailing">
                {cameraMoved && cameraDragged && <button type="button" className="paper-button camera-reset" onClick={resetCamera}>
                  <RotateCcw size={13} /> {t('resetViewShort')}
                </button>}
                <span className="paper-stage-hint">{viewportMode === 'unpack' ? t('layOut') : t('rotateHint')}</span>
              </div>
            </div>
          )}
        </section>

        {!isMobileBuildComplete && <div className="paper-sheet-slot">
          <aside ref={dockRef} className="paper-dock" data-expanded={showMobileSheet} aria-label={t('assemblyManual')}>
            {isMobileViewport && (
              <MobileSheetHandle
                expanded={showMobileSheet}
                onChange={setMobileSheetExpanded}
                controls={mobileSheetBodyId}
                label={t('assemblyManual')}
                sheetRef={dockRef}
                getSnapHeights={() => ({
                  collapsed: 68,
                  expanded: Math.min(window.innerHeight * 0.62, window.innerHeight - 152),
                })}
              >
                <span className="mobile-sheet-summary">
                  <small>{sheetInfo.meta}</small>
                  <strong>{sheetInfo.title}</strong>
                </span>
                {sheetInfo.badge && (
                  <span className="mobile-sheet-meta-label" data-tone={sheetInfo.tone}>{sheetInfo.badge}</span>
                )}
              </MobileSheetHandle>
            )}
            {(mode === 'guide' || mode === 'build') && <div className="paper-progress" role="progressbar" aria-label={t('progress')} aria-valuemax={100}
              aria-valuenow={Math.round(mode === 'guide' ? (guideStepIndex + 1) / Math.max(1, model.steps.length) * 100 : builtTaskCount / Math.max(1, model.buildTasks.length) * 100)}>
              <span style={{ width: `${mode === 'guide' ? (guideStepIndex + 1) / Math.max(1, model.steps.length) * 100 : builtTaskCount / Math.max(1, model.buildTasks.length) * 100}%` }} />
            </div>}
            <div className="paper-dock-body" id={mobileSheetBodyId} key={mode}>
              {mode === 'guide' && guide && <>
                <div className="paper-meta">
                  <span>
                    {!isMobileViewport && t('stepOf', { step: guideStepIndex + 1, total: model.steps.length })}
                    {guide.estimatedMinutesLeft != null && assemble && (
                      <small>{!isMobileViewport ? ' · ' : ''}{t('remaining', { count: guide.estimatedMinutesLeft })}</small>
                    )}
                  </span>
                  <div className="paper-segment">
                    <button aria-pressed={assemble} onClick={() => { if (!assemble) { setGuideDirection('assemble'); handleGuideStepChange(0); } }}>{t('assemble')}</button>
                    <button aria-pressed={!assemble} onClick={() => { if (assemble) { setGuideDirection('disassemble'); handleGuideStepChange(0); } }}>{t('disassemble')}</button>
                  </div>
                </div>
                {!isMobileViewport && <h1>{guideTitle}</h1>}
                {distinct(guideDescription, guideTitle) && <p className="paper-description">{guideDescription}</p>}
                {distinct(guideTip, guideTitle, guideDescription) && <p className="paper-caution"><CautionIcon size={16} /><span>{guideTip}</span></p>}
                <section className="paper-block">
                  <h2>{t('need')}</h2>
                  <div className="paper-rules">
                    {guide.needItems?.length ? guide.needItems.map((need, i) => (
                      <button className="paper-part-row" key={i} {...highlightProps(need.highlightPartIds)} data-manual-parts={need.highlightPartIds?.join(' ')}
                        onClick={() => highlight(need.highlightPartIds)}>
                        <PartIcon kind={getIconForPartId('', need.iconKind)} size={27} />
                        {need.code && <span className="paper-letter">{need.code}</span>}
                        <span className="paper-row-label"><strong>{need.name}</strong>{need.spec && <small>{need.spec}</small>}</span>
                        {need.qty && <b>{/^\d+$/.test(need.qty) ? `${need.qty}×` : need.qty}</b>}
                      </button>
                    )) : guide.hardwareSummary.split('·').map((line) => line.trim()).filter(Boolean).reduce<Array<{ label: string; qty?: string }>>((acc, token) => {
                      if (/^\d+\s*[件枚颗只把套个×xX]$/.test(token) && acc.length > 0 && !acc[acc.length - 1].qty) {
                        acc[acc.length - 1].qty = token;
                      } else {
                        const match = token.match(/^(.+?)\s*[×xX]\s*(\d+\S*)$/);
                        if (match) acc.push({ label: match[1].trim(), qty: `${match[2]}×` });
                        else acc.push({ label: token });
                      }
                      return acc;
                    }, []).map((row, i) => (
                      <div className="paper-part-row" key={i}>
                        <span className="paper-row-label"><strong>{row.label}</strong></span>
                        {row.qty && <b>{row.qty}</b>}
                      </div>
                    ))}
                  </div>
                </section>
              </>}

              {mode === 'build' && <>
                <div className="paper-meta">
                  <span>{!isMobileViewport ? (isBuildComplete ? t('finished') : t('stepOf', { step: builtTaskCount + 1, total: model.buildTasks.length })) : ''}</span>
                  <button className="paper-button" onClick={handleResetBuild}><RotateCcw size={13} />{t('restart')}</button>
                </div>
                {isBuildComplete ? <>
                  <span className="paper-check large"><Check size={24} /></span>
                  <h1>{t('congratulations', { series: model.meta.series })}</h1><p className="paper-description">{t('savedCompletion')}</p>
                </> : <>
                  {!isMobileViewport && <h1>{activeBuildTask?.label}</h1>}
                  {renderStatusBadge()}
                  {distinct(activeBuildTask?.sublabel, activeBuildTask?.label) && <p className="paper-description">{activeBuildTask?.sublabel}</p>}
                  {buildFeedback && <p className="paper-caution" role="status"><CircleAlert size={16} /><span>{t('misaligned')}</span></p>}
                </>}
                <section className="paper-block"><h2>{t('checklist')}</h2><div className="paper-rules">
                  {model.buildTasks.map((task, index) => <button key={task.id} type="button" className="paper-part-row"
                    ref={index === activeBuildTaskIndex ? activeTrayRef : undefined}
                    aria-current={index === activeBuildTaskIndex ? 'step' : undefined} {...highlightProps(task.partIds)}
                    onClick={() => highlight(task.partIds)}>
                    <PartIcon kind={getIconForPartId(task.primaryPartId, partMap[task.primaryPartId]?.iconKind)} />
                    <span className="paper-row-label">{task.label}</span>
                    {index < builtTaskCount ? <span className="paper-check"><Check size={12} /></span> : <small>{index + 1}</small>}
                  </button>)}
                </div></section>
              </>}

              {mode === 'inspect' && (selectedPart ? <>
                <div className="paper-meta"><span>{t('partDetails')}</span><button className="paper-button icon" aria-label={t('closeDetails')} onClick={() => selectPart(null)}><X size={16} /></button></div>
                <PartIcon kind={getIconForPartId(selectedPart.id, selectedPart.iconKind)} size={58} />
                {!isMobileViewport && <h1>{selectedPart.name}</h1>}
                <p className="paper-description">{[selectedPart.enName, selectedPart.ikeaCode].filter(Boolean).join(' · ')}</p>
                <dl className="paper-specs"><div><dt>{t('dimensions')}</dt><dd>{selectedPart.dimensions}</dd></div><div><dt>{t('material')}</dt><dd>{selectedPart.material}</dd></div></dl>
                <div className="paper-two-notes">
                  {selectedPart.tip && <section><h2>{t('assemblyNotes')}</h2><p>{selectedPart.tip}</p></section>}
                  {distinct(selectedPart.disassembleTip, selectedPart.tip) && <section><h2>{t('disassemblyNotes')}</h2><p>{selectedPart.disassembleTip}</p></section>}
                </div>
              </> : <>
                {prep && (
                  <div className="paper-segment paper-prep-tabs">
                    <button aria-pressed={inspectPanelTab === 'overview'} onClick={() => setInspectPanelTab('overview')}>{t('partIndex')}</button>
                    <button aria-pressed={inspectPanelTab === 'prep'} onClick={() => setInspectPanelTab('prep')}>{t('prepDrawer')}</button>
                  </div>
                )}
                {prep && inspectPanelTab === 'prep' ? (isMobileViewport ? <>
                  <div className="mobile-prep-facts">
                    <span className="mobile-prep-fact"><Ruler size={13} aria-hidden="true" /><span>{prep.floorSpace}</span></span>
                    <span className="mobile-prep-fact"><Users size={13} aria-hidden="true" /><span>{prep.people}</span></span>
                    <span className="mobile-prep-fact">{t('checked', { current: checkedCount, total: prep.checklist.length })}</span>
                  </div>
                  <div className="paper-rules">{prep.tools.map((tool) => <details key={tool.id}>
                    <summary><PartIcon kind={getIconForPartId(tool.id, tool.iconKind)} size={26} /><strong>{tool.name}</strong><small data-required={tool.required ? 'true' : 'false'}>{tool.required ? t('required') : t('optional')}</small><ChevronRight size={14} /></summary>
                    <p><strong>{t('workaround')}</strong> {tool.workaround}</p>
                  </details>)}</div>
                  <section className="paper-block">
                    <h2>{t('parts')}</h2>
                    <div className="paper-rules">{prep.checklist.map((item) => (
                      <div key={item.id} className="paper-inventory-row" data-manual-parts={item.partIds.join(' ')}>
                        <button className="paper-part-row" {...highlightProps(item.partIds)} aria-pressed={checked[item.id] === 'checked'}
                          onClick={() => setChecked((old) => ({ ...old, [item.id]: old[item.id] === 'checked' ? undefined : 'checked' }))}>
                          <PartIcon kind={getIconForPartId(item.id, item.iconKind)} size={26} />
                          {item.code && <span className="paper-letter">{item.code}</span>}
                          <span className="paper-row-label"><strong>{item.name}</strong><small>{item.spec}</small></span>
                          <b>{item.qty}×</b>
                          {checked[item.id] === 'checked' && <span className="paper-check"><Check size={12} /></span>}
                        </button>
                      </div>
                    ))}</div>
                  </section>
                  {prep.notInBoxNote && <p className="paper-note">{prep.notInBoxNote}</p>}
                </> : <>
                  <div className="paper-meta">
                    <span>{prepTab === 'tools' ? t('preparation') : t('checked', { current: checkedCount, total: prep.checklist.length })}</span>
                    <div className="paper-segment">
                      <button aria-pressed={prepTab === 'tools'} onClick={() => setPrepTab('tools')}>{t('tools')}</button>
                      <button aria-pressed={prepTab === 'parts'} onClick={() => setPrepTab('parts')}>{t('parts')}</button>
                    </div>
                  </div>
                  {prepTab === 'tools' ? <>
                    <dl className="paper-specs"><div><dt>{t('workspace')}</dt><dd>{prep.floorSpace}</dd></div><div><dt>{t('people')}</dt><dd>{prep.people}</dd></div></dl>
                    <div className="paper-rules">{prep.tools.map((tool) => <details key={tool.id}>
                      <summary><PartIcon kind={getIconForPartId(tool.id, tool.iconKind)} size={28} /><strong>{tool.name}</strong><small data-required={tool.required ? 'true' : 'false'}>{tool.required ? t('required') : t('optional')}</small><ChevronRight size={14} /></summary>
                      <p><strong>{t('workaround')}</strong> {tool.workaround}</p>
                    </details>)}</div>
                  </> : <>
                    {[false, true].map((hardware) => <section key={String(hardware)} className="paper-block">
                      <h2>{hardware ? t('hardware') : t('panels')}</h2>
                      <div className="paper-rules">{prep.checklist.filter((item) => item.isHardware === hardware).map((item) => (
                        <div key={item.id} className="paper-inventory-row" data-manual-parts={item.partIds.join(' ')}>
                          <button className="paper-part-row" {...highlightProps(item.partIds)} aria-pressed={checked[item.id] === 'checked'}
                            onClick={() => setChecked((old) => ({ ...old, [item.id]: old[item.id] === 'checked' ? undefined : 'checked' }))}>
                            <PartIcon kind={getIconForPartId(item.id, item.iconKind)} size={27} />
                            {item.code && <span className="paper-letter">{item.code}</span>}
                            <span className="paper-row-label"><strong>{item.name}</strong><small>{item.spec}</small></span>
                            <b>{item.qty}×</b>
                            {checked[item.id] === 'checked' && <span className="paper-check"><Check size={12} /></span>}
                          </button>
                          <button className="paper-missing" aria-pressed={checked[item.id] === 'missing'}
                            onClick={() => setChecked((old) => ({ ...old, [item.id]: old[item.id] === 'missing' ? undefined : 'missing' }))}>
                            {checked[item.id] === 'missing' ? t('markedMissing') : t('missing')}
                          </button>
                        </div>
                      ))}</div>
                    </section>)}
                    {prep.notInBoxNote && <p className="paper-note">{prep.notInBoxNote}</p>}
                  </>}
                </>) : <>
                  {isMobileViewport ? (
                    <div className="mobile-inspect-intro">
                      <p className="paper-description">{model.meta.tagline}</p>
                      <div className="mobile-prep-facts">
                        <span className="mobile-prep-fact">{model.meta.articleNumber}</span>
                        <span className="mobile-prep-fact">{model.meta.materialSummary}</span>
                      </div>
                    </div>
                  ) : <>
                    <div className="paper-meta"><span>{model.meta.articleNumber}</span>{isCompleted && <span className="paper-check"><Check size={12} /></span>}</div>
                    <h1>{model.meta.cnName}</h1><p className="paper-description">{model.meta.tagline}</p>
                    <dl className="paper-specs"><div><dt>{t('dimensions')}</dt><dd>{model.meta.dimensions}</dd></div><div><dt>{t('material')}</dt><dd>{model.meta.materialSummary}</dd></div>
                      <div><dt>{t('parts')}</dt><dd>{t('partCounts', { panels: model.parts.filter((part) => part.category !== 'hardware').length, hardware: model.meta.hardwareCount })}</dd></div></dl>
                  </>}
                  <section className="paper-block">
                    {!isMobileViewport && <h2>{t('partIndex')}</h2>}
                    <div className="paper-rules">{model.parts.map((part) => (
                      <button key={part.id} className="paper-part-row" {...highlightProps([part.id])}
                        onClick={() => selectPart(part.id)}>
                        <PartIcon kind={getIconForPartId(part.id, part.iconKind)} size={27} />{part.partCode && <span className="paper-letter">{part.partCode}</span>}
                        <span className="paper-row-label"><strong>{part.name}</strong><small>{part.specDetail || part.dimensions}</small></span>
                        <ChevronRight size={14} />
                      </button>
                    ))}</div>
                  </section>
                </>}
              </>)}
            </div>

            {!isMobileViewport && <footer className="paper-dock-footer">
              {mode === 'inspect' && (
                <button type="button" className="paper-button primary grow" onClick={() => switchMode('guide')}>
                  <span>{t('nextStationGuide')}</span><ArrowRight size={16} />
                </button>
              )}
              {mode === 'guide' && (
                <button type="button" className={`paper-button grow${isLastGuideStep ? ' primary' : ''}`} onClick={() => switchMode('build')}>
                  <span>{t('startBuild')}</span><ArrowRight size={16} />
                </button>
              )}
              {mode === 'build' && buildControls}
            </footer>}
          </aside>
        </div>}
        {isMobileViewport && <footer className="mobile-workbench-actions">
          {mode === 'build' ? buildControls : stageControls}
        </footer>}
      </div>
    </div>
  );
};
