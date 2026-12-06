import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronLeft,
  ChevronRight,
  Disc,
  Hammer,
  Hand,
  MousePointerClick,
  RotateCcw,
  RotateCw,
  Scan,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { FurnitureViewport } from './FurnitureViewport';
import { ManualLoupe } from './ManualLoupe';
import { PartIcon, getIconForFurniture, getIconForPartId } from './PartIcons';
import { ScaleSlider } from './ScaleSlider';
import type {
  AppMode,
  GuideDirection,
  ProjectedStageOverlay,
  VisualStyle,
  BuildInteractionKind,
  BuildTask,
  FurnitureModelDefinition,
  PartSpec,
} from '../types/furniture';
import { soundEngine } from '../utils/sound';

const TIGHTEN_DURATION_MS = 620;
const CAM_LOCK_DURATION_MS = 520;

interface AssemblyWorkbenchProps {
  model: FurnitureModelDefinition;
  allModels: FurnitureModelDefinition[];
  initialMode?: AppMode;
  visualPreference: VisualStyle | null;
  onVisualPreference: (value: VisualStyle) => void;
  onModeChange: (mode: AppMode) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  isCompleted: boolean;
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
}> = ({ value, onChange, onCommit, label = '向右推入到位' }) => {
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
    const bucket = Math.floor(ratio * 8);
    if (bucket !== lastBucketRef.current) {
      lastBucketRef.current = bucket;
      soundEngine.playSlideTick(ratio);
    }
    if (ratio >= 0.94) {
      committedRef.current = true;
      draggingRef.current = false;
      onChange(1);
      onCommit();
    } else {
      onChange(ratio);
    }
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
      onKeyDown={(event) => {
        if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End', 'Enter'].includes(event.key)) return;
        event.preventDefault();
        const next = ['End', 'Enter'].includes(event.key) ? 1 : event.key === 'Home' ? 0 :
          Math.max(0, Math.min(1, value + (['ArrowRight', 'ArrowUp'].includes(event.key) ? .1 : -.1)));
        soundEngine.playSlideTick(next);
        onChange(next);
        if (next >= .94) onCommit();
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
        {value > 0.12 ? `滑入中 ${Math.round(value * 100)}%` : label}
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
  visualPreference,
  onVisualPreference,
  onModeChange,
  soundOn,
  onToggleSound,
  isCompleted,
  onCompleteBuild,
  onSelectModel,
  onBackHome,
}) => {
  const partMap = useMemo<Record<string, PartSpec>>(
    () => Object.fromEntries(model.parts.map((p) => [p.id, p])),
    [model],
  );

  const [mode, setMode] = useState<AppMode>(initialMode);
  const [xray, setXray] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [prepTab, setPrepTab] = useState<'tools' | 'parts'>('tools');
  const [checked, setChecked] = useState<Partial<Record<string, 'checked' | 'missing'>>>({});
  const [rowHighlight, setRowHighlight] = useState<string[]>([]);
  const [guidePaused, setGuidePaused] = useState(false);
  const [guideSlowMotion, setGuideSlowMotion] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<SVGGElement>(null);
  const leaderLine = useRef<SVGPathElement>(null);
  const leaderDot = useRef<SVGCircleElement>(null);
  const calloutElements = useRef(new Map<string, HTMLButtonElement>());
  const visualStyle = visualPreference ?? (mode === 'unpack' || mode === 'guide' ? 'line-manual' : 'matte-wood');
  const overlayCallbackRef = useRef<((overlay: ProjectedStageOverlay) => void) | null>(null);
  overlayCallbackRef.current = ({ loupeAnchor, callouts }) => {
    const stage = stageRef.current;
    const lens = stage?.querySelector<HTMLElement>('.manual-loupe');
    const offsetX = viewportRef.current?.offsetLeft ?? 0;
    const offsetY = viewportRef.current?.offsetTop ?? 0;
    if (leaderRef.current) {
      leaderRef.current.style.visibility = loupeAnchor?.visible && lens ? 'visible' : 'hidden';
      if (loupeAnchor?.visible && lens && stage) {
        const endX = lens.offsetLeft + lens.offsetWidth / 2;
        const endY = lens.offsetTop + lens.offsetHeight / 2;
        const x = loupeAnchor.x + offsetX;
        const y = loupeAnchor.y + offsetY;
        leaderLine.current?.setAttribute('d', `M${x} ${y}L${endX} ${endY}`);
        leaderDot.current?.setAttribute('cx', String(x));
        leaderDot.current?.setAttribute('cy', String(y));
      }
    }
    for (const [id, element] of calloutElements.current) {
      const point = callouts.find((callout) => callout.id === id);
      element.style.visibility = point?.visible ? 'visible' : 'hidden';
      if (point?.visible) element.style.transform = `translate(${point.x + offsetX}px,${point.y + offsetY}px) translate(-50%,-50%)`;
    }
  };

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Inspect state
  const [explode, setExplode] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);

  // Guide state
  const [guideDirection, setGuideDirection] = useState<GuideDirection>('assemble');
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [guideReplayToken, setGuideReplayToken] = useState(0);

  // Build state
  const [builtTaskCount, setBuiltTaskCount] = useState(0);
  const [buildRotationOffset, setBuildRotationOffset] = useState(() => {
    const first = model.buildTasks[0];
    return first ? (partMap[first.primaryPartId]?.buildRotationSteps ?? 0) : 0;
  });
  const [buildShowHints, setBuildShowHints] = useState(true);
  const [buildFeedback, setBuildFeedback] = useState<string | null>(null);
  const [buildSnapToken, setBuildSnapToken] = useState(0);
  const [buildShakeToken, setBuildShakeToken] = useState(0);

  // Unified live interaction progress (0..1) for screw / cam-lock / tap-hammer / slide-track
  const [interactionProgress, setInteractionProgress] = useState(0);
  const [tapHits, setTapHits] = useState(0);
  const [malletHitToken, setMalletHitToken] = useState(0);
  const [isHoldingAction, setIsHoldingAction] = useState(false);

  const holdRafRef = useRef<number | null>(null);
  const holdLastTsRef = useRef<number>(0);
  const holdLastClickBucketRef = useRef<number>(-1);
  const progressRef = useRef<number>(0);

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

  const resetInteractionMotion = useCallback(() => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setIsHoldingAction(false);
    progressRef.current = 0;
    setInteractionProgress(0);
    setTapHits(0);
    holdLastClickBucketRef.current = -1;
  }, []);

  // Reset per-model states cleanly when switching furniture inside workbench
  useEffect(() => {
    resetInteractionMotion();
    setExplode(0);
    setSelectedPartId(null);
    setHoveredPartId(null);
    setGuideStepIndex(0);
    setPrepTab('tools');
    setChecked({});
    setGuidePaused(false);
    setRowHighlight([]);
    setGuideDirection('assemble');
    setGuideReplayToken((n) => n + 1);
    setBuiltTaskCount(0);
    const first = model.buildTasks[0];
    setBuildRotationOffset(
      first ? (model.parts.find((p) => p.id === first.primaryPartId)?.buildRotationSteps ?? 0) : 0,
    );
    setBuildFeedback(null);
    setSwitcherOpen(false);
  }, [model.meta.id, model.buildTasks, model.parts, resetInteractionMotion]);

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

  const stopHoldAction = useCallback(() => {
    setIsHoldingAction(false);
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
  }, []);

  const commitCurrentBuildTask = useCallback(
    (alreadyPlayedSound = false) => {
      if (!activeBuildTask) return;
      const kind = resolveInteraction(activeBuildTask, partMap[activeBuildTask.primaryPartId] ?? null);
      resetInteractionMotion();

      if (!alreadyPlayedSound) {
        if (kind === 'screw') soundEngine.playRatchetTighten();
        else if (kind === 'cam-lock') soundEngine.playCamLockSnap();
        else if (kind === 'click-latch') soundEngine.playClickLatch();
        else if (kind === 'tap-hammer') soundEngine.playMalletTap(requiredTaps, requiredTaps);
        else soundEngine.playWoodSnap();
      }

      setBuildSnapToken((n) => n + 1);
      setBuildFeedback(null);

      const nextCount = builtTaskCount + 1;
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
      builtTaskCount,
      model.buildTasks,
      partMap,
      requiredTaps,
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
    setBuildFeedback(null);
    holdLastTsRef.current = performance.now();

    const tick = (now: number) => {
      const dt = now - holdLastTsRef.current;
      holdLastTsRef.current = now;
      const next = Math.min(1, progressRef.current + dt / duration);
      progressRef.current = next;
      setInteractionProgress(next);

      const buckets = isCam ? 4 : 6;
      const bucket = Math.floor(next * buckets);
      if (bucket > holdLastClickBucketRef.current) {
        holdLastClickBucketRef.current = bucket;
        if (isCam) soundEngine.playCamLockTurn(next);
        else soundEngine.playSingleRatchetClick(next);
      }

      if (next >= 1) {
        holdRafRef.current = null;
        setIsHoldingAction(false);
        if (isCam) soundEngine.playCamLockSnap();
        commitCurrentBuildTask(true);
        return;
      }
      holdRafRef.current = requestAnimationFrame(tick);
    };

    holdRafRef.current = requestAnimationFrame(tick);
  }, [activeBuildTask, activeInteraction, commitCurrentBuildTask]);

  // Animated auto-glide for keyboard / tap shortcut on 'slide-track'
  const triggerSmoothSlideCommit = useCallback(() => {
    if (!activeBuildTask || activeInteraction !== 'slide-track' || holdRafRef.current !== null) {
      return;
    }
    holdLastTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = now - holdLastTsRef.current;
      holdLastTsRef.current = now;
      const next = Math.min(1, progressRef.current + dt / 320);
      progressRef.current = next;
      setInteractionProgress(next);

      const bucket = Math.floor(next * 5);
      if (bucket > holdLastClickBucketRef.current) {
        holdLastClickBucketRef.current = bucket;
        soundEngine.playSlideTick(next);
      }

      if (next >= 1) {
        holdRafRef.current = null;
        soundEngine.playWoodSnap();
        commitCurrentBuildTask(true);
        return;
      }
      holdRafRef.current = requestAnimationFrame(tick);
    };
    holdRafRef.current = requestAnimationFrame(tick);
  }, [activeBuildTask, activeInteraction, commitCurrentBuildTask]);

  // Step-by-step wooden mallet tap for 'tap-hammer'
  const handleMalletTap = useCallback(() => {
    if (!activeBuildTask || activeInteraction !== 'tap-hammer') return;
    const nextHits = tapHits + 1;
    setMalletHitToken((n) => n + 1);
    soundEngine.playMalletTap(nextHits, requiredTaps);

    if (nextHits >= requiredTaps) {
      progressRef.current = 1;
      setInteractionProgress(1);
      setTapHits(nextHits);
      setTimeout(() => {
        commitCurrentBuildTask(true);
      }, 115);
    } else {
      const ratio = nextHits / requiredTaps;
      progressRef.current = ratio;
      setInteractionProgress(ratio);
      setTapHits(nextHits);
    }
  }, [activeBuildTask, activeInteraction, tapHits, requiredTaps, commitCurrentBuildTask]);

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

  const switchMode = useCallback(
    (nextMode: AppMode) => {
      resetInteractionMotion();
      soundEngine.playUiPress();
      setMode(nextMode);
      onModeChange(nextMode);
      setGuidePaused(false);
      setRowHighlight([]);
      setSelectedPartId(null);
      setBuildFeedback(null);
      if (nextMode === 'inspect') {
        setResetCameraToken((n) => n + 1);
      }
    },
    [resetInteractionMotion, onModeChange],
  );

  const handleGuideStepChange = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(model.steps.length - 1, nextIdx));
      setGuideStepIndex(clamped);
      setGuidePaused(false);
      setRowHighlight([]);
      setGuideReplayToken((n) => n + 1);
      soundEngine.playUiPress();
    },
    [model.steps.length],
  );

  const handleRotateBuildPart = useCallback(() => {
    if (!activeBuildTask || !activeBuildTask.needsAlignment) return;
    setBuildRotationOffset((prev) => (prev + 1) % 4);
    setBuildFeedback(null);
    soundEngine.playRotateTick();
  }, [activeBuildTask]);

  const handlePlaceBuildPart = useCallback(() => {
    if (!activeBuildTask) return;

    if (activeInteraction === 'tap-hammer') {
      handleMalletTap();
      return;
    }
    if (activeInteraction === 'slide-track') {
      triggerSmoothSlideCommit();
      return;
    }
    if (activeInteraction === 'click-latch') {
      commitCurrentBuildTask(false);
      return;
    }

    if (activeBuildTask.needsAlignment && buildRotationOffset % 4 !== 0) {
      setBuildShakeToken((n) => n + 1);
      setBuildFeedback('方向还没对准，点零件或按「旋转」转到虚影变蓝。');
      soundEngine.playMisalignedBump();
      return;
    }

    commitCurrentBuildTask(false);
  }, [
    activeBuildTask,
    activeInteraction,
    buildRotationOffset,
    commitCurrentBuildTask,
    handleMalletTap,
    triggerSmoothSlideCommit,
  ]);

  const handleClickActive3DPart = useCallback(() => {
    if (!activeBuildTask) return;
    if (activeInteraction === 'tap-hammer') {
      handleMalletTap();
    } else if (activeInteraction === 'slide-track') {
      triggerSmoothSlideCommit();
    } else if (activeInteraction === 'screw' || activeInteraction === 'cam-lock') {
      commitCurrentBuildTask(false);
    } else if (activeInteraction === 'click-latch') {
      commitCurrentBuildTask(false);
    } else if (activeBuildTask.needsAlignment) {
      handleRotateBuildPart();
    } else {
      handlePlaceBuildPart();
    }
  }, [
    activeBuildTask,
    activeInteraction,
    handleMalletTap,
    triggerSmoothSlideCommit,
    handleRotateBuildPart,
    handlePlaceBuildPart,
    commitCurrentBuildTask,
  ]);

  const handleResetBuild = useCallback(() => {
    resetInteractionMotion();
    setBuiltTaskCount(0);
    const first = model.buildTasks[0];
    setBuildRotationOffset(first ? (partMap[first.primaryPartId]?.buildRotationSteps ?? 0) : 0);
    setBuildFeedback(null);
    soundEngine.playUiPress();
  }, [model.buildTasks, partMap, resetInteractionMotion]);

  const handleWobbleTest = useCallback(() => {
    setWobbleTestToken((n) => n + 1);
    soundEngine.playWobbleCreak();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, button, [role=slider], select, summary, a')) return;
      if (mode === 'guide') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleGuideStepChange(guideStepIndex + 1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleGuideStepChange(guideStepIndex - 1);
        }
      } else if (mode === 'build' && !isBuildComplete) {
        if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
          e.preventDefault();
          handleRotateBuildPart();
        } else if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (activeInteraction === 'screw' || activeInteraction === 'cam-lock') {
            if (!e.repeat) startHoldAction();
          } else if (!e.repeat) {
            handlePlaceBuildPart();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') stopHoldAction();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    mode,
    guideStepIndex,
    isBuildComplete,
    activeInteraction,
    handleGuideStepChange,
    handleRotateBuildPart,
    handlePlaceBuildPart,
    startHoldAction,
    stopHoldAction,
  ]);

  const selectedPart = selectedPartId ? partMap[selectedPartId] : null;


  const renderStatusBadge = () => {
    if (!activeBuildTask) return null;
    switch (activeInteraction) {
      case 'screw':
        return (
          <span className="status-tag hold">
            <Hand size={13} />
            <span>按住拧紧螺丝</span>
          </span>
        );
      case 'cam-lock':
        return (
          <span className="status-tag hold">
            <Disc size={13} />
            <span>按住顺时针拧半圈 180°</span>
          </span>
        );
      case 'tap-hammer':
        return (
          <span className="status-tag rotate">
            <Hammer size={13} />
            <span>
              连敲 {requiredTaps} 下打入（{tapHits}/{requiredTaps}）
            </span>
          </span>
        );
      case 'slide-track':
        return (
          <span className="status-tag hold">
            <ArrowRight size={13} />
            <span>拖动滑块沿轨推入到底</span>
          </span>
        );
      case 'click-latch':
        return (
          <span className="status-tag ready">
            <MousePointerClick size={13} />
            <span>轻按咔嗒扣合到位</span>
          </span>
        );
      default:
        return activeBuildTask.needsAlignment ? (
          <span className={`status-tag ${isCurrentBuildAligned ? 'ready' : 'rotate'}`}>
            {isCurrentBuildAligned ? (
              <>
                <Check size={13} />
                <span>方向已对准</span>
              </>
            ) : (
              <>
                <RotateCw size={13} />
                <span>轻点零件旋转对齐</span>
              </>
            )}
          </span>
        ) : (
          <span className="status-tag ready">
            <Check size={13} />
            <span>可直接放入</span>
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
            progressRef.current = v;
            setInteractionProgress(v);
          }}
          onCommit={() => {
            soundEngine.playWoodSnap();
            commitCurrentBuildTask(true);
          }}
          label={compactMobile ? '向右滑动推入' : '向右拖动推入到底'}
        />
      );
    }

    if (activeInteraction === 'tap-hammer') {
      return (
        <button
          type="button"
          className="g-btn g-btn-yellow grow tap-hammer-btn"
          onClick={handleMalletTap}
        >
          <Hammer size={15} />
          <span>敲入到位</span>
          <span className="tap-pips" aria-hidden="true">
            {Array.from({ length: requiredTaps }).map((_, i) => (
              <span key={i} className={`tap-pip ${i < tapHits ? 'hit' : ''}`} />
            ))}
          </span>
          {!compactMobile && <span className="kbd">Space</span>}
        </button>
      );
    }

    if (activeInteraction === 'cam-lock') {
      const deg = Math.round(interactionProgress * 180);
      return (
        <button
          type="button"
          className={`g-btn g-btn-hold grow ${isHoldingAction ? 'holding' : ''}`}
          onKeyDown={(event) => {
            if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
              event.preventDefault();
              startHoldAction();
            }
          }}
          onKeyUp={(event) => {
            if (event.key === ' ' || event.key === 'Enter') stopHoldAction();
          }}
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
            <span>{isHoldingAction ? `拧转偏心轮 ${deg}°` : '按住拧偏心轮 180°'}</span>
            {!compactMobile && <span className="kbd">Space</span>}
          </span>
        </button>
      );
    }

    if (activeInteraction === 'screw') {
      return (
        <button
          type="button"
          className={`g-btn g-btn-hold grow ${isHoldingAction ? 'holding' : ''}`}
          onKeyDown={(event) => {
            if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
              event.preventDefault();
              startHoldAction();
            }
          }}
          onKeyUp={(event) => {
            if (event.key === ' ' || event.key === 'Enter') stopHoldAction();
          }}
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
                ? `拧紧中 ${Math.round(interactionProgress * 100)}%`
                : '按住拧紧'}
            </span>
            {!compactMobile && <span className="kbd">Space</span>}
          </span>
        </button>
      );
    }

    if (activeInteraction === 'click-latch') {
      return (
        <button
          type="button"
          className="g-btn g-btn-blue grow"
          onClick={() => commitCurrentBuildTask(false)}
        >
          <MousePointerClick size={15} />
          <span>咔嗒扣合</span>
          {!compactMobile && <span className="kbd">Space</span>}
        </button>
      );
    }

    return (
      <>
        {activeBuildTask.needsAlignment && (
          <button
            type="button"
            className={`g-btn ${compactMobile ? 'grow' : ''}`}
            onClick={handleRotateBuildPart}
          >
            <RotateCw size={14} />
            <span>{compactMobile ? '旋转 90°' : '旋转'}</span>
            {!compactMobile && <span className="kbd">R</span>}
          </button>
        )}
        <button
          type="button"
          className={`g-btn grow ${isCurrentBuildAligned ? 'g-btn-blue' : 'g-btn-yellow'}`}
          onClick={handlePlaceBuildPart}
        >
          <span>{isCurrentBuildAligned ? '卡入到位' : '先转正再卡入'}</span>
          {!compactMobile && <span className="kbd">Space</span>}
        </button>
      </>
    );
  };

  const prep = model.prepGuide;
  const guide = currentGuideStep;
  const buildGuide = activeBuildTask?.guideStepIndex != null
    ? model.steps[activeBuildTask.guideStepIndex] : undefined;
  const stageStep = mode === 'guide' ? guide : mode === 'build' ? buildGuide : undefined;
  const loupe = stageStep?.loupe;
  const callouts = mode === 'unpack' ? prep?.unpackCallouts ?? [] : stageStep?.callouts ?? [];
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
  const nextStep = model.steps[assemble ? guideStepIndex + 1 : model.steps.length - guideStepIndex - 2];
  const modeTabs: { id: AppMode; label: string }[] = prep
    ? [{ id: 'unpack', label: '开箱' }, { id: 'guide', label: '分步装拆' }, { id: 'build', label: '亲手拼装' }, { id: 'inspect', label: '探索' }]
    : [{ id: 'inspect', label: '探索' }, { id: 'guide', label: '分步装拆' }, { id: 'build', label: '亲手拼装' }];
  const highlight = (ids?: string[]) => setRowHighlight(ids ?? []);
  const highlightProps = (ids?: string[]) => ({
    'data-highlighted': ids?.some((id) => rowHighlight.includes(id) || id === hoveredPartId),
    onPointerEnter: () => highlight(ids), onPointerLeave: () => highlight(),
    onFocus: () => highlight(ids), onBlur: () => highlight(),
  });
  const paperModeProps = { mode, highlightedPartIds: rowHighlight, guidePaused, guideSlowMotion, overlayCallbackRef };
  const checkedCount = prep?.checklist.filter((item) => checked[item.id] === 'checked').length ?? 0;

  return (
    <div className="studio-shell paper-studio">
      <header className="paper-topbar">
        <div className="paper-identity">
          <button type="button" className="paper-button" aria-label="货架" onClick={onBackHome}><ArrowLeft size={15} /><span>货架</span></button>
          <div className="paper-switcher">
            <button className="paper-model" aria-expanded={switcherOpen} onClick={() => setSwitcherOpen(!switcherOpen)}
              onKeyDown={(event) => { if (event.key === 'Escape') setSwitcherOpen(false); }}>
              <span className="paper-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                  <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9zm0 9 8-4.5M12 12 4 7.5m8 4.5v9" />
                </svg>
              </span>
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

        <nav className="paper-modes" aria-label="工作台阶段">
          {modeTabs.map((tab) => <button key={tab.id} aria-current={mode === tab.id ? 'step' : undefined}
            onClick={() => switchMode(tab.id)}>{tab.label}
            {tab.id === 'guide' && mode === 'guide' && <small>{guideStepIndex + 1}/{model.steps.length}</small>}
          </button>)}
        </nav>

        <div className="paper-toolbar" role="toolbar" aria-label="视图与声音">
          <div className="paper-segment" aria-label="画风">
            <button aria-pressed={visualStyle === 'line-manual'} onClick={() => onVisualPreference('line-manual')}>图纸</button>
            <button aria-pressed={visualStyle === 'matte-wood'} onClick={() => onVisualPreference('matte-wood')}>实木</button>
          </div>
          <button className="paper-button icon" title="透视" aria-label="透视" aria-pressed={xray} onClick={() => setXray(!xray)}><Scan size={15} /></button>
          {(mode === 'inspect' || (mode === 'build' && isBuildComplete)) && <button className="paper-button icon" title="摇一摇试稳" aria-label="摇一摇试稳" onClick={handleWobbleTest}><Sparkles size={15} /></button>}
          <button className="paper-button icon" title="视角回正" aria-label="视角回正" onClick={() => setResetCameraToken((n) => n + 1)}><RotateCcw size={15} /></button>
          <button className="paper-button icon" title="音效" aria-label="音效" aria-pressed={soundOn} onClick={onToggleSound}>{soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
        </div>
      </header>

      <div className="paper-layout">
        <section className={`paper-stage ${loupe ? 'has-loupe' : ''}`} ref={stageRef} data-mode={mode} aria-label="家具三维舞台">
          <div className="paper-viewport" ref={viewportRef}>
            <FurnitureViewport model={model} variant="workbench" visualStyle={visualStyle} {...paperModeProps}
              xray={xray} explode={explode} selectedPartId={selectedPartId} onSelectPart={setSelectedPartId}
              onHoverPart={setHoveredPartId} guideStepIndex={guideStepIndex} guideDirection={guideDirection}
              guideReplayToken={guideReplayToken} builtPartIds={builtPartIds} activeBuildTaskIndex={activeBuildTaskIndex}
              buildRotationOffset={buildRotationOffset} buildShowHints={buildShowHints} buildTightenProgress={interactionProgress}
              buildMalletHitToken={malletHitToken} buildSnapFeedbackToken={buildSnapToken} buildErrorShakeToken={buildShakeToken}
              onClickGhostSlot={handlePlaceBuildPart} onClickActivePart={handleClickActive3DPart}
              resetCameraToken={resetCameraToken} wobbleTestToken={wobbleTestToken} />
          </div>
          {(mode === 'guide' || (mode === 'build' && !isBuildComplete)) && <div className="paper-stage-step">
            <strong>{mode === 'guide' ? guideStepIndex + 1 : builtTaskCount + 1}</strong>
            {stageStep?.hardwareBadge && <span className="paper-hardware" title={stageStep.hardwareBadge.label}>
              <PartIcon kind={getIconForPartId('', stageStep.hardwareBadge.iconKind)} size={25} />{stageStep.hardwareBadge.count}×
            </span>}
          </div>}

          {loupe && <>
            <svg className="stage-leader-svg" aria-hidden="true">
              <g ref={leaderRef} style={{ visibility: 'hidden' }} fill="none" stroke="#161614" strokeWidth={1.2}>
                <path ref={leaderLine} /><circle ref={leaderDot} r={3} fill="white" />
              </g>
            </svg>
            <ManualLoupe loupe={loupe} visualStyle={visualStyle} />
          </>}

          {callouts.map((callout) => <button key={callout.id} className="paper-callout"
            ref={(element) => { if (element) calloutElements.current.set(callout.id, element); else calloutElements.current.delete(callout.id); }}
            {...highlightProps(callout.partIds)} onClick={() => {
              if (mode === 'inspect') setSelectedPartId(callout.partIds?.[0] ?? null);
              if (callout.partIds) {
                highlight(callout.partIds);
                const targetId = callout.partIds[0];
                const row = Array.from(stageRef.current?.parentElement?.querySelectorAll<HTMLElement>('[data-manual-parts]') ?? []).find((el) =>
                  el.dataset.manualParts?.split(' ').includes(targetId));
                row?.scrollIntoView({ block: 'nearest' });
              }
            }}>
            {callout.text}{callout.sub && <small>{callout.sub}</small>}
          </button>)}

          <div className="paper-stage-bottom">
            <div className="paper-micro-controls">
              {mode === 'guide' && <>
                <button className="paper-button" onClick={() => { setGuidePaused(false); setGuideReplayToken((n) => n + 1); }}><RotateCcw size={13} />重播</button>
                <button className="paper-button" aria-pressed={guidePaused} onClick={() => setGuidePaused(!guidePaused)}>{guidePaused ? <Play size={13} /> : <Pause size={13} />}{guidePaused ? '继续' : '暂停'}</button>
                <button className="paper-button" aria-pressed={guideSlowMotion} onClick={() => setGuideSlowMotion(!guideSlowMotion)}>慢放</button>
              </>}
              {mode === 'inspect' && <>
                <ScaleSlider label="拆散" value={explode} onChange={setExplode} />
                <button className="paper-button" onClick={() => setExplode(explode ? 0 : 1)}>{explode ? '合拢' : '展开'}</button>
              </>}
              {mode === 'build' && !isBuildComplete && <button className="paper-button" aria-pressed={buildShowHints} onClick={() => setBuildShowHints(!buildShowHints)}>{buildShowHints ? '隐去虚影' : '显示虚影'}</button>}
            </div>
            <span className="paper-stage-hint">{mode === 'unpack' ? '平铺对照盒内板件' : '拖动旋转视角'}</span>
          </div>
        </section>

        <aside className="paper-dock" aria-label="装配手册">
          {(mode === 'guide' || mode === 'build') && <div className="paper-progress" role="progressbar" aria-label="装配进度" aria-valuemax={100}
            aria-valuenow={Math.round(mode === 'guide' ? (guideStepIndex + 1) / Math.max(1, model.steps.length) * 100 : builtTaskCount / Math.max(1, model.buildTasks.length) * 100)}>
            <span style={{ width: `${mode === 'guide' ? (guideStepIndex + 1) / Math.max(1, model.steps.length) * 100 : builtTaskCount / Math.max(1, model.buildTasks.length) * 100}%` }} />
          </div>}
          <div className="paper-dock-body" key={mode}>
            {mode === 'unpack' && prep && <>
              <div className="paper-segment paper-prep-tabs">
                <button aria-pressed={prepTab === 'tools'} onClick={() => setPrepTab('tools')}>工具准备</button>
                <button aria-pressed={prepTab === 'parts'} onClick={() => setPrepTab('parts')}>核对零件 <small>{prep.checklist.reduce((n, item) => n + (!item.isHardware ? item.qty : 0), 0)} 板 · {prep.checklist.reduce((n, item) => n + (item.isHardware ? item.qty : 0), 0)} 五金</small></button>
              </div>
              {prepTab === 'tools' ? <>
                <h1>准备工作</h1>
                <dl className="paper-specs"><div><dt>工作空间</dt><dd>{prep.floorSpace}</dd></div><div><dt>建议人数</dt><dd>{prep.people}</dd></div></dl>
                <div className="paper-rules">{prep.tools.map((tool) => <details key={tool.id}>
                  <summary><PartIcon kind={getIconForPartId(tool.id, tool.iconKind)} size={28} /><strong>{tool.name}</strong><small>{tool.required ? '必备' : '可选'}</small><ChevronRight size={14} /></summary>
                  <p><strong>没有怎么办？</strong> {tool.workaround}</p>
                </details>)}</div>
              </> : <>
                <div className="paper-meta"><span>已核对 {checkedCount}/{prep.checklist.length} 类</span><span>点击标记核对或缺失</span></div>
                {[false, true].map((hardware) => <section key={String(hardware)} className="paper-block">
                  <h2>{hardware ? '五金' : '板材'}</h2>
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
                        {checked[item.id] === 'missing' ? '已标缺失' : '标缺失'}
                      </button>
                    </div>
                  ))}</div>
                </section>)}
                {prep.notInBoxNote && <p className="paper-note">{prep.notInBoxNote}</p>}
              </>}
            </>}

            {mode === 'guide' && guide && <>
              <div className="paper-meta">
                <span>第 {guideStepIndex + 1} / {model.steps.length} 步 {guide.estimatedMinutesLeft != null && assemble && <small>· 约剩 {guide.estimatedMinutesLeft} 分钟</small>}</span>
                <div className="paper-segment">
                  <button aria-pressed={assemble} onClick={() => { if (!assemble) { setGuideDirection('assemble'); handleGuideStepChange(0); } }}>组装</button>
                  <button aria-pressed={!assemble} onClick={() => { if (assemble) { setGuideDirection('disassemble'); handleGuideStepChange(0); } }}>拆解</button>
                </div>
              </div>
              <h1>{guideTitle}</h1>
              {distinct(guideDescription, guideTitle) && <p className="paper-description">{guideDescription}</p>}
              {distinct(guideTip, guideTitle, guideDescription) && <p className="paper-caution"><CautionIcon size={16} /><span>{guideTip}</span></p>}
              <section className="paper-block">
                <h2>本步所需</h2>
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
              {nextStep && <button className="paper-upnext" onClick={() => handleGuideStepChange(guideStepIndex + 1)}>
                <span><small>下一步 · {guideStepIndex + 2}</small><strong>{assemble ? nextStep.title : nextStep.disassembleTitle}</strong></span><ArrowRight size={16} />
              </button>}
              <nav className="paper-steps" aria-label="跳到步骤">
                {model.steps.map((step, i) => <button key={step.index} aria-current={i === guideStepIndex ? 'step' : undefined}
                  aria-label={`第 ${i + 1} 步`} onClick={() => handleGuideStepChange(i)}>{i + 1}</button>)}
              </nav>
            </>}

            {mode === 'build' && <>
              <div className="paper-meta"><span>{isBuildComplete ? '拼装完成' : `步骤 ${builtTaskCount + 1} / ${model.buildTasks.length}`}</span>
                <button className="paper-button" onClick={handleResetBuild}><RotateCcw size={13} />重来</button></div>
              {isBuildComplete ? <>
                <span className="paper-check large"><Check size={24} /></span>
                <h1>{model.meta.series} 已拼装完成</h1><p className="paper-description">完工记录已收入货架。可以摇一摇，检查最后的连接。</p>
              </> : <>
                <h1>{activeBuildTask?.label}</h1>{renderStatusBadge()}
                {distinct(activeBuildTask?.sublabel, activeBuildTask?.label) && <p className="paper-description">{activeBuildTask?.sublabel}</p>}
                {buildFeedback && <p className="paper-caution" role="status"><CircleAlert size={16} /><span>{buildFeedback}</span></p>}
              </>}
              <section className="paper-block"><h2>装配清单</h2><div className="paper-rules">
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
              <div className="paper-meta"><span>零件详情</span><button className="paper-button icon" aria-label="关闭零件详情" onClick={() => setSelectedPartId(null)}><X size={16} /></button></div>
              <PartIcon kind={getIconForPartId(selectedPart.id, selectedPart.iconKind)} size={58} />
              <h1>{selectedPart.name}</h1><p className="paper-description">{[selectedPart.enName, selectedPart.ikeaCode].filter(Boolean).join(' · ')}</p>
              <dl className="paper-specs"><div><dt>尺寸</dt><dd>{selectedPart.dimensions}</dd></div><div><dt>材质</dt><dd>{selectedPart.material}</dd></div></dl>
              <div className="paper-two-notes">
                {selectedPart.tip && <section><h2>拼装要点</h2><p>{selectedPart.tip}</p></section>}
                {distinct(selectedPart.disassembleTip, selectedPart.tip) && <section><h2>拆解要点</h2><p>{selectedPart.disassembleTip}</p></section>}
              </div>
            </> : <>
              <div className="paper-meta"><span>{model.meta.articleNumber}</span>{isCompleted && <span className="paper-check"><Check size={12} /></span>}</div>
              <h1>{model.meta.cnName}</h1><p className="paper-description">{model.meta.tagline}</p>
              <dl className="paper-specs"><div><dt>尺寸</dt><dd>{model.meta.dimensions}</dd></div><div><dt>材质</dt><dd>{model.meta.materialSummary}</dd></div>
                <div><dt>零件</dt><dd>{model.parts.filter((part) => part.category !== 'hardware').length} 板件及主体 · {model.meta.hardwareCount} 五金</dd></div></dl>
              <section className="paper-block"><h2>零件索引</h2><div className="paper-rules">{model.parts.map((part) => (
                <button key={part.id} className="paper-part-row" {...highlightProps([part.id])}
                  onClick={() => setSelectedPartId(part.id)}>
                  <PartIcon kind={getIconForPartId(part.id, part.iconKind)} size={27} />{part.partCode && <span className="paper-letter">{part.partCode}</span>}
                  <span className="paper-row-label"><strong>{part.name}</strong><small>{part.specDetail || part.dimensions}</small></span>
                  <ChevronRight size={14} />
                </button>
              ))}</div></section>
            </>)}
          </div>

          <footer className="paper-dock-footer">
            {mode === 'unpack' && (prepTab === 'tools' ?
              <button className="paper-button primary" onClick={() => setPrepTab('parts')}>工具已备齐，核对零件 <ArrowRight size={16} /></button> :
              <><button className="paper-button" onClick={() => switchMode('build')}>直接亲手拼装</button>
                <button className="paper-button primary" onClick={() => switchMode('guide')}>清点完毕，开始分步装拆 <ArrowRight size={16} /></button></>)}
            {mode === 'guide' && <>
              <button className="paper-button" disabled={guideStepIndex === 0} onClick={() => handleGuideStepChange(guideStepIndex - 1)}><ArrowLeft size={15} />上一步</button>
              <button className="paper-button primary" onClick={() => nextStep ? handleGuideStepChange(guideStepIndex + 1) : switchMode('build')}>
                <span className="paper-check"><Check size={12} /></span>{nextStep ? '完成，下一步' : '去亲手拼装'}<ArrowRight size={16} />
              </button>
            </>}
            {mode === 'build' && (isBuildComplete ? <>
              <button className="paper-button" onClick={handleWobbleTest}>摇一摇试稳</button>
              <button className="paper-button primary" onClick={onBackHome}>回货架再选一件 <ArrowRight size={15} /></button>
            </> : renderPrimaryInteractionControl())}
            {mode === 'inspect' && <>
              {prep && <button className="paper-button" onClick={() => switchMode('unpack')}>开箱</button>}
              <button className="paper-button" onClick={() => switchMode('guide')}>分步装拆</button>
              <button className="paper-button primary" onClick={() => switchMode('build')}>亲手拼装 <ArrowRight size={15} /></button>
            </>}
          </footer>
        </aside>
      </div>
    </div>
  );
};
