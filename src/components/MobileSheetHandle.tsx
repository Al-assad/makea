import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { soundEngine } from '../utils/sound';

const MOBILE_QUERY = '(max-width: 780px)';
const SWIPE_DISTANCE_PX = 28;
const SWIPE_VELOCITY_PX_PER_MS = 0.28;

export function useMobileViewport() {
  const [mobile, setMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_QUERY).matches : false,
  );
  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return mobile;
}

interface DragState {
  pointerId: number;
  startY: number;
  lastY: number;
  lastTime: number;
  velocityY: number;
  startHeight: number;
  collapsedHeight: number;
  expandedHeight: number;
  moved: boolean;
}

export function MobileSheetHandle({
  expanded,
  onChange,
  label,
  controls,
  className,
  sheetRef,
  getSnapHeights,
  children,
}: {
  expanded: boolean;
  onChange: (expanded: boolean) => void;
  label?: string;
  controls: string;
  className?: string;
  sheetRef?: RefObject<HTMLElement | null>;
  getSnapHeights?: () => { collapsed: number; expanded: number };
  children?: ReactNode;
}) {
  const drag = useRef<DragState | null>(null);
  const handledPointer = useRef(false);

  const commit = (next: boolean) => {
    if (next !== expanded) {
      soundEngine.playUiPress();
      onChange(next);
    }
  };

  const resetSheetInline = () => {
    const el = sheetRef?.current;
    if (!el) return;
    delete el.dataset.dragging;
    el.style.height = '';
  };

  return (
    <button
      type="button"
      className={className ? `mobile-sheet-handle ${className}` : 'mobile-sheet-handle'}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        handledPointer.current = false;
        const el = sheetRef?.current;
        const measured = el ? el.getBoundingClientRect().height : 0;
        const snaps = getSnapHeights?.() ?? {
          collapsed: expanded ? 70 : measured || 70,
          expanded: expanded ? measured || window.innerHeight * 0.62 : window.innerHeight * 0.62,
        };
        drag.current = {
          pointerId: event.pointerId,
          startY: event.clientY,
          lastY: event.clientY,
          lastTime: event.timeStamp || performance.now(),
          velocityY: 0,
          startHeight: measured || (expanded ? snaps.expanded : snaps.collapsed),
          collapsedHeight: snaps.collapsed,
          expandedHeight: snaps.expanded,
          moved: false,
        };
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Synthetic pointer events may not support pointer capture.
        }
      }}
      onPointerMove={(event) => {
        const st = drag.current;
        if (!st || st.pointerId !== event.pointerId) return;
        const dy = event.clientY - st.startY;
        const now = event.timeStamp || performance.now();
        const dt = Math.max(1, now - st.lastTime);
        st.velocityY = (event.clientY - st.lastY) / dt;
        st.lastY = event.clientY;
        st.lastTime = now;

        if (!st.moved && Math.abs(dy) >= 4) {
          st.moved = true;
        }
        const el = sheetRef?.current;
        if (st.moved && el) {
          el.dataset.dragging = 'true';
          const rawHeight = st.startHeight - dy;
          let clamped = rawHeight;
          if (rawHeight < st.collapsedHeight) {
            clamped = st.collapsedHeight - (st.collapsedHeight - rawHeight) * 0.22;
          } else if (rawHeight > st.expandedHeight) {
            clamped = st.expandedHeight + (rawHeight - st.expandedHeight) * 0.18;
          }
          el.style.height = `${Math.max(44, clamped)}px`;
        }
      }}
      onPointerUp={(event) => {
        const st = drag.current;
        if (!st || st.pointerId !== event.pointerId) return;
        drag.current = null;
        const totalDy = event.clientY - st.startY;
        const finalHeight = st.startHeight - totalDy;
        resetSheetInline();

        if (Math.abs(totalDy) >= SWIPE_DISTANCE_PX || st.moved) {
          handledPointer.current = true;
          let nextExpanded = expanded;
          if (st.velocityY <= -SWIPE_VELOCITY_PX_PER_MS) {
            nextExpanded = true;
          } else if (st.velocityY >= SWIPE_VELOCITY_PX_PER_MS) {
            nextExpanded = false;
          } else if (Math.abs(totalDy) >= SWIPE_DISTANCE_PX) {
            nextExpanded = totalDy < 0;
          } else {
            const midpoint = (st.collapsedHeight + st.expandedHeight) / 2;
            nextExpanded = finalHeight >= midpoint;
          }
          commit(nextExpanded);
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
        resetSheetInline();
      }}
      onClick={(event) => {
        if (event.detail === 0 || !handledPointer.current) {
          commit(!expanded);
        }
        handledPointer.current = false;
      }}
    >
      <span className="mobile-sheet-grabber" aria-hidden="true" />
      {children}
    </button>
  );
}
