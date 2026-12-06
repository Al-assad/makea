import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Disc,
  Eye,
  Hammer,
  Hand,
  Layers,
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
import {
  FurnitureViewport,
  type AppMode,
  type GuideDirection,
} from './FurnitureViewport';
import { PartIcon, getIconForFurniture, getIconForPartId } from './PartIcons';
import { ScaleSlider } from './ScaleSlider';
import type {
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
    if (mode === 'build' && activeTrayRef.current) {
      activeTrayRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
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
      setSelectedPartId(null);
      setBuildFeedback(null);
      if (nextMode === 'inspect') {
        setResetCameraToken((n) => n + 1);
      }
    },
    [resetInteractionMotion],
  );

  const handleGuideStepChange = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(model.steps.length - 1, nextIdx));
      setGuideStepIndex(clamped);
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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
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
  const hoveredPart = hoveredPartId ? partMap[hoveredPartId] : null;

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

  const mobileSubtitle = (() => {
    if (isBuildComplete) return '已盖章收入工坊图鉴 · 试试晃动稳固度';
    const prefix = `第 ${builtTaskCount + 1}/${model.buildTasks.length} 组 · `;
    switch (activeInteraction) {
      case 'screw':
        return `${prefix}长按拧紧螺丝`;
      case 'cam-lock':
        return `${prefix}长按拧转偏心轮 180°`;
      case 'tap-hammer':
        return `${prefix}连敲 ${requiredTaps} 下打入（${tapHits}/${requiredTaps}）`;
      case 'slide-track':
        return `${prefix}向右滑动推入导轨`;
      case 'click-latch':
        return `${prefix}轻按咔嗒扣合`;
      default:
        return activeBuildTask?.needsAlignment && !isCurrentBuildAligned
          ? `${prefix}轻点零件旋转对齐`
          : `${prefix}已对准，点击卡入`;
    }
  })();

  return (
    <div className="studio-shell">
      <FurnitureViewport
        model={model}
        variant="workbench"
        mode={mode}
        visualStyle="matte-wood"
        xray={xray}
        explode={explode}
        selectedPartId={selectedPartId}
        onSelectPart={(id) => {
          setSelectedPartId(id);
          if (id) soundEngine.playWoodSnap();
        }}
        onHoverPart={setHoveredPartId}
        guideStepIndex={guideStepIndex}
        guideDirection={guideDirection}
        guideReplayToken={guideReplayToken}
        builtPartIds={builtPartIds}
        activeBuildTaskIndex={activeBuildTaskIndex}
        buildRotationOffset={buildRotationOffset}
        buildShowHints={buildShowHints}
        buildTightenProgress={interactionProgress}
        buildMalletHitToken={malletHitToken}
        buildSnapFeedbackToken={buildSnapToken}
        buildErrorShakeToken={buildShakeToken}
        onClickGhostSlot={handlePlaceBuildPart}
        onClickActivePart={handleClickActive3DPart}
        resetCameraToken={resetCameraToken}
        wobbleTestToken={wobbleTestToken}
      />

      {/* Unified Game Top HUD */}
      <header className="top-bar">
        <div className="top-left-cluster">
          <button
            type="button"
            className="g-btn back-home-keycap"
            onClick={() => {
              soundEngine.playUiPress();
              onBackHome();
            }}
            title="返回图鉴货架"
            aria-label="返回货架"
          >
            <ArrowLeft size={16} />
            <span className="back-text">货架</span>
          </button>

          <div className="brand-plate-wrap">
            <button
              type="button"
              className="g-plate clickable"
              onClick={() => {
                setSwitcherOpen((v) => !v);
                soundEngine.playUiPress();
              }}
              aria-expanded={switcherOpen}
              title="切换其他 3D 家具"
            >
              <div className="g-plate-emblem">
                <PartIcon kind={getIconForFurniture(model.meta.id)} size={22} />
              </div>
              <div className="brand-meta">
                <div className="brand-row">
                  <span className="brand-name">{model.meta.series}</span>
                  <span className="brand-cn">{model.meta.cnName}</span>
                  {(isCompleted || isBuildComplete) && (
                    <span className="plaque-done-tag compact">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div className="brand-spec">
                  {model.meta.articleNumber} · {model.meta.dimensions}
                </div>
              </div>
            </button>

            {switcherOpen && (
              <div className="model-dropdown game-panel" role="menu">
                <div className="dropdown-head">热门经典快切</div>
                {allModels.map((m) => (
                  <button
                    key={m.meta.id}
                    type="button"
                    role="menuitem"
                    className={`dropdown-item ${m.meta.id === model.meta.id ? 'active' : ''}`}
                    onClick={() => {
                      soundEngine.playItemDrop();
                      onSelectModel(m.meta.id);
                    }}
                  >
                    <span className="dropdown-icon">
                      <PartIcon kind={getIconForFurniture(m.meta.id)} size={20} />
                    </span>
                    <span className="dropdown-info">
                      <span className="dropdown-title">
                        {m.meta.series} {m.meta.cnName}
                      </span>
                      <span className="dropdown-meta">
                        {m.meta.articleNumber} · {m.meta.dimensions}
                      </span>
                    </span>
                    {m.meta.id === model.meta.id && <Check size={14} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="stage-hud-right" role="toolbar" aria-label="工坊工具">
          <button
            type="button"
            className={`g-btn g-btn-icon ${xray ? 'g-btn-blue' : ''}`}
            onClick={() => {
              setXray((v) => !v);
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
            onClick={handleWobbleTest}
            title="摇一摇试稳"
            aria-label="摇一摇试稳"
          >
            <Sparkles size={16} />
          </button>

          <button
            type="button"
            className="g-btn g-btn-icon"
            onClick={() => {
              setResetCameraToken((n) => n + 1);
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
      </header>

      {/* Tactile Hover Part Pill */}
      <div className={`hover-chip game-panel ${hoveredPart ? 'visible' : ''}`}>
        {hoveredPart && (
          <PartIcon kind={getIconForPartId(hoveredPart.id, hoveredPart.iconKind)} size={20} />
        )}
        <span className="hover-name">{hoveredPart?.name ?? ''}</span>
        {hoveredPart?.ikeaCode && <span className="g-pill-yellow sm">{hoveredPart.ikeaCode}</span>}
      </div>

      {/* Inspect Mode: Sculpted Part Inspection Card */}
      {mode === 'inspect' && selectedPart && (
        <aside className="manual-sheet compact-mobile-sheet game-panel" aria-label="零件详情">
          <div className="sheet-section">
            <div className="sheet-top-row">
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="part-diagram-box">
                  <PartIcon
                    kind={getIconForPartId(selectedPart.id, selectedPart.iconKind)}
                    size={32}
                  />
                </div>
                <div>
                  <div className="sheet-title">{selectedPart.name}</div>
                  <div className="sheet-sub">
                    {selectedPart.enName}
                    {selectedPart.ikeaCode ? ` · ${selectedPart.ikeaCode}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="g-btn g-btn-icon g-btn-sm"
                onClick={() => {
                  setSelectedPartId(null);
                  soundEngine.playUiPress();
                }}
                aria-label="关闭"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="sheet-section">
            <div className="game-stat-tiles">
              <div className="game-stat-tile">
                <div className="spec-label">尺寸</div>
                <div className="spec-value">{selectedPart.dimensions}</div>
              </div>
              <div className="game-stat-tile">
                <div className="spec-label">材质</div>
                <div className="spec-value">{selectedPart.material}</div>
              </div>
            </div>
          </div>

          <div className="sheet-section" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="note-callout warn">
              <div className="note-title">拼装巧思</div>
              <div>{selectedPart.tip}</div>
            </div>
            <div className="note-callout accent">
              <div className="note-title">搬家拆解</div>
              <div>{selectedPart.disassembleTip}</div>
            </div>
          </div>
        </aside>
      )}

      {/* Guide Mode Sheet */}
      {mode === 'guide' && currentGuideStep && (
        <aside className="manual-sheet compact-mobile-sheet game-panel" aria-label="分步说明书">
          <div className="sheet-section" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="segmented-bar" role="tablist" aria-label="拆装方向">
              <button
                type="button"
                role="tab"
                aria-selected={guideDirection === 'assemble'}
                className={`seg-btn ${guideDirection === 'assemble' ? 'active' : ''}`}
                onClick={() => {
                  setGuideDirection('assemble');
                  setGuideStepIndex(0);
                  setGuideReplayToken((n) => n + 1);
                  soundEngine.playUiPress();
                }}
              >
                正序组装
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guideDirection === 'disassemble'}
                className={`seg-btn ${guideDirection === 'disassemble' ? 'active' : ''}`}
                onClick={() => {
                  setGuideDirection('disassemble');
                  setGuideStepIndex(0);
                  setGuideReplayToken((n) => n + 1);
                  soundEngine.playUiPress();
                }}
              >
                搬家拆解
              </button>
            </div>

            <div className="sheet-top-row">
              <div>
                <div className="sheet-eyebrow">
                  STEP {String(guideStepIndex + 1).padStart(2, '0')} /{' '}
                  {String(model.steps.length).padStart(2, '0')}
                </div>
                <div className="sheet-title">
                  {guideDirection === 'assemble'
                    ? currentGuideStep.title
                    : currentGuideStep.disassembleTitle}
                </div>
              </div>
              <div className="part-diagram-box">
                <PartIcon
                  kind={getIconForPartId(
                    currentGuideStep.partIds[0],
                    partMap[currentGuideStep.partIds[0]]?.iconKind,
                  )}
                  size={30}
                />
              </div>
            </div>

            <p className="step-body">
              {guideDirection === 'assemble'
                ? currentGuideStep.description
                : currentGuideStep.disassembleDescription}
            </p>

            <div className="hardware-strip">
              <PartIcon
                kind={
                  currentGuideStep.usesAllenKey
                    ? 'allen-key'
                    : getIconForPartId(
                        currentGuideStep.partIds[0],
                        partMap[currentGuideStep.partIds[0]]?.iconKind,
                      )
                }
                size={20}
              />
              <span>{currentGuideStep.hardwareSummary}</span>
            </div>

            <div className="note-callout warn">
              <div className="note-title">小提醒</div>
              <div>{currentGuideStep.tip}</div>
            </div>
          </div>

          <div className="sheet-section">
            <div className="action-row">
              <button
                type="button"
                className="g-btn g-btn-icon"
                disabled={guideStepIndex === 0}
                onClick={() => handleGuideStepChange(guideStepIndex - 1)}
                aria-label="上一步"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="g-btn"
                onClick={() => {
                  setGuideReplayToken((n) => n + 1);
                  soundEngine.playUiPress();
                }}
              >
                <RotateCcw size={13} />
                <span>重播</span>
              </button>
              <button
                type="button"
                className="g-btn g-btn-blue grow"
                disabled={guideStepIndex === model.steps.length - 1}
                onClick={() => handleGuideStepChange(guideStepIndex + 1)}
              >
                <span>下一步</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Build Mode: Mobile Compact Top Banner */}
      {mode === 'build' && (
        <div className="mobile-top-banner game-panel">
          <div className="game-progress-track">
            <div
              className="game-progress-fill"
              style={{ width: `${(builtTaskCount / Math.max(1, model.buildTasks.length)) * 100}%` }}
            />
          </div>
          <div className="mobile-banner-row">
            <div className="mobile-banner-left">
              <div className="mobile-banner-icon">
                <PartIcon
                  kind={
                    isBuildComplete || !activeBuildTask
                      ? getIconForFurniture(model.meta.id)
                      : getIconForPartId(
                          activeBuildTask.primaryPartId,
                          activePrimarySpec?.iconKind,
                        )
                  }
                  size={22}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="mobile-banner-title">
                  {isBuildComplete ? `${model.meta.series} 拼装完工` : activeBuildTask?.label}
                </div>
                <div className="mobile-banner-sub">{mobileSubtitle}</div>
              </div>
            </div>
            <button type="button" className="g-btn g-btn-sm" onClick={handleResetBuild}>
              重来
            </button>
          </div>
          {buildFeedback && <div className="mobile-banner-feedback">{buildFeedback}</div>}
        </div>
      )}

      {/* Build Mode: Desktop Game Mission Card */}
      {mode === 'build' && (
        <aside className="manual-sheet desktop-only-build game-panel" aria-label="亲手拼装">
          <div className="game-progress-track">
            <div
              className="game-progress-fill"
              style={{ width: `${(builtTaskCount / Math.max(1, model.buildTasks.length)) * 100}%` }}
            />
          </div>

          <div className="sheet-section">
            <div className="sheet-top-row">
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div className="part-diagram-box">
                  <PartIcon
                    kind={
                      isBuildComplete || !activeBuildTask
                        ? getIconForFurniture(model.meta.id)
                        : getIconForPartId(
                            activeBuildTask.primaryPartId,
                            activePrimarySpec?.iconKind,
                          )
                    }
                    size={32}
                  />
                </div>
                <div>
                  <div className="sheet-eyebrow">
                    {isBuildComplete
                      ? 'DONE · 已收入图鉴'
                      : `PART ${String(builtTaskCount + 1).padStart(2, '0')} / ${String(
                          model.buildTasks.length,
                        ).padStart(2, '0')}`}
                  </div>
                  <div className="sheet-title">
                    {isBuildComplete ? `${model.meta.series} 拼装完工` : activeBuildTask?.label}
                  </div>
                </div>
              </div>
              <button type="button" className="g-btn g-btn-sm" onClick={handleResetBuild}>
                重来
              </button>
            </div>
          </div>

          {!isBuildComplete && activeBuildTask && activePrimarySpec ? (
            <>
              <div className="sheet-section" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <div className="status-row">
                  {renderStatusBadge()}

                  <button
                    type="button"
                    className="text-action"
                    onClick={() => {
                      setBuildShowHints((v) => !v);
                      soundEngine.playUiPress();
                    }}
                  >
                    <Eye size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    {buildShowHints ? '隐去虚影' : '显示虚影'}
                  </button>
                </div>

                <p className="step-body">{activePrimarySpec.tip}</p>

                {buildFeedback && (
                  <div className="note-callout warn">
                    <div>{buildFeedback}</div>
                  </div>
                )}
              </div>

              <div className="sheet-section">
                <div className="action-row">{renderPrimaryInteractionControl(false)}</div>
              </div>
            </>
          ) : (
            <div className="sheet-section" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="note-callout success">
                <div className="note-title">严丝合缝，已盖章收藏</div>
                <div>
                  {model.meta.partCount} 件板材与 {model.meta.hardwareCount} 枚五金已全部锁牢。摇一摇试稳，或回货架再开一箱！
                </div>
              </div>
              <div className="action-row">
                <button type="button" className="g-btn g-btn-green grow" onClick={handleWobbleTest}>
                  <Sparkles size={14} />
                  <span>摇一摇试稳</span>
                </button>
                <button
                  type="button"
                  className="g-btn g-btn-yellow"
                  onClick={() => {
                    soundEngine.playUiPress();
                    onBackHome();
                  }}
                >
                  再挑一件
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Bottom Game Dock */}
      <div className="bottom-dock">
        {mode === 'inspect' && (
          <div className="sub-dock game-panel">
            <ScaleSlider value={explode} onChange={setExplode} label="拆散" />
            <button
              type="button"
              className={`g-btn g-btn-sm ${explode > 0.5 ? 'g-btn-blue' : ''}`}
              onClick={() => {
                setExplode((v) => (v > 0.5 ? 0 : 0.85));
                soundEngine.playUiPress();
              }}
            >
              {explode > 0.5 ? '合拢' : '全展开'}
            </button>
          </div>
        )}

        {mode === 'guide' && (
          <div className="sub-dock game-panel">
            <div className="step-dots" role="navigation" aria-label="步骤切换">
              {model.steps.map((s, idx) => {
                const isDone = idx < guideStepIndex;
                const isActive = idx === guideStepIndex;
                return (
                  <button
                    key={s.index}
                    type="button"
                    className={`step-dot ${isActive ? 'active' : isDone ? 'done' : ''}`}
                    onClick={() => handleGuideStepChange(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {mode === 'build' && (
          <div className="build-tray game-panel" aria-label="零件托盘">
            {model.buildTasks.map((task, idx) => {
              const isDone = idx < builtTaskCount;
              const isActive = idx === builtTaskCount;
              const isLocked = idx > builtTaskCount;
              const pSpec = partMap[task.primaryPartId];
              return (
                <button
                  key={task.id}
                  ref={isActive ? activeTrayRef : undefined}
                  type="button"
                  disabled={isDone || isLocked}
                  className={`tray-card ${
                    isActive ? 'active' : isDone ? 'done' : 'locked'
                  }`}
                  onClick={() => {
                    if (!isActive) return;
                    if (activeInteraction === 'tap-hammer') handleMalletTap();
                    else if (activeInteraction === 'slide-track') triggerSmoothSlideCommit();
                    else if (activeInteraction === 'screw' || activeInteraction === 'cam-lock') {
                      commitCurrentBuildTask(false);
                    } else handlePlaceBuildPart();
                  }}
                >
                  <div className="tray-icon-wrap">
                    {isDone ? (
                      <Check size={15} strokeWidth={2.6} />
                    ) : (
                      <PartIcon
                        kind={getIconForPartId(task.primaryPartId, pSpec?.iconKind)}
                        size={24}
                      />
                    )}
                  </div>
                  <div>
                    <div className="tray-title">{task.label}</div>
                    <div className="tray-meta">{task.sublabel}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {mode === 'build' && (
          <div className="mobile-thumb-bar">
            {!isBuildComplete && activeBuildTask ? (
              renderPrimaryInteractionControl(true)
            ) : (
              <>
                <button type="button" className="g-btn g-btn-green grow" onClick={handleWobbleTest}>
                  <Sparkles size={15} />
                  <span>摇一摇试稳</span>
                </button>
                <button type="button" className="g-btn g-btn-yellow" onClick={onBackHome}>
                  再挑一件
                </button>
              </>
            )}
          </div>
        )}

        <nav className="mode-switcher" aria-label="模式切换">
          <button
            type="button"
            className={`mode-btn ${mode === 'inspect' ? 'active' : ''}`}
            onClick={() => switchMode('inspect')}
          >
            <Layers size={14} />
            <span>探索</span>
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === 'guide' ? 'active' : ''}`}
            onClick={() => switchMode('guide')}
          >
            <Wrench size={14} />
            <span>分步装拆</span>
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === 'build' ? 'active' : ''}`}
            onClick={() => switchMode('build')}
          >
            <Hammer size={14} />
            <span>亲手拼装</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
