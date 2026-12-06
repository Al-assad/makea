import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { soundEngine } from '../utils/sound';

const MOBILE_QUERY = '(max-width: 780px)';
const SWIPE_THRESHOLD_PX = 28;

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

export function MobileSheetHandle({
  expanded,
  onChange,
  label,
  controls,
  className,
  children,
}: {
  expanded: boolean;
  onChange: (expanded: boolean) => void;
  label?: string;
  controls: string;
  className?: string;
  children?: ReactNode;
}) {
  const gesture = useRef<{ id: number; y: number } | null>(null);
  const handledSwipe = useRef(false);
  const Chevron = expanded ? ChevronDown : ChevronUp;

  const commit = (next: boolean) => {
    if (next !== expanded) {
      soundEngine.playUiPress();
      onChange(next);
    }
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
        handledSwipe.current = false;
        gesture.current = { id: event.pointerId, y: event.clientY };
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Synthetic touch/pointer events may not support capture.
        }
      }}
      onPointerUp={(event) => {
        const start = gesture.current;
        if (start?.id !== event.pointerId) return;
        gesture.current = null;
        const delta = event.clientY - start.y;
        if (Math.abs(delta) >= SWIPE_THRESHOLD_PX) {
          handledSwipe.current = true;
          commit(delta < 0);
        }
      }}
      onPointerCancel={() => {
        gesture.current = null;
      }}
      onClick={(event) => {
        if (event.detail === 0 || !handledSwipe.current) {
          commit(!expanded);
        }
        handledSwipe.current = false;
      }}
    >
      <span className="mobile-sheet-grabber" aria-hidden="true" />
      {children}
      <span className="mobile-sheet-chevron-pill" aria-hidden="true">
        <Chevron className="mobile-sheet-chevron" size={14} />
      </span>
    </button>
  );
}
