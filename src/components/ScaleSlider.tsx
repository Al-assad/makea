import React, { useRef } from 'react';
import { soundEngine } from '../utils/sound';

interface ScaleSliderProps {
  value: number; // 0..1
  onChange: (value: number) => void;
  label?: string;
}

const NOTCHES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * Tactile low-poly workshop fader slider for Exploded View.
 * Recessed wooden slot + IKEA blue progress track + sculpted physical thumb with ratchet sound.
 */
export const ScaleSlider: React.FC<ScaleSliderProps> = ({
  value,
  onChange,
  label = '拆散透视',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastBucketRef = useRef<number>(Math.round(value * 10));

  const emitChange = (ratio: number) => {
    const rounded = Math.round(ratio * 100) / 100;
    const bucket = Math.round(rounded * 10);
    if (bucket !== lastBucketRef.current) {
      lastBucketRef.current = bucket;
      soundEngine.playSliderTick(rounded);
    }
    onChange(rounded);
  };

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    emitChange(ratio);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const pct = Math.round(value * 100);

  return (
    <div className="game-fader-wrap">
      {label && <span className="game-fader-label">{label}</span>}

      <div
        ref={trackRef}
        className="game-fader-track"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            emitChange(Math.min(1, value + 0.1));
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            emitChange(Math.max(0, value - 0.1));
          }
        }}
      >
        <div className="game-fader-groove" aria-hidden="true">
          <div className="game-fader-fill" style={{ width: `${pct}%` }} />
          <div className="game-fader-notches">
            {NOTCHES.map((n) => (
              <span
                key={n}
                className={`game-fader-notch ${n / 10 <= value ? 'filled' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className="game-fader-knob" style={{ left: `${pct}%` }} aria-hidden="true">
          <span className="game-fader-grip" />
        </div>
      </div>

      <span className="game-fader-pct">{pct}%</span>
    </div>
  );
};
