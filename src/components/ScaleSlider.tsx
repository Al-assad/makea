import { useRef, type CSSProperties } from 'react';
import { useLocale } from '../i18n';
import { soundEngine } from '../utils/sound';

interface ScaleSliderProps {
  value: number;
  onChange: (value: number) => void;
  label?: string;
}

export function ScaleSlider({ value, onChange, label }: ScaleSliderProps) {
  const { locale, t } = useLocale();
  const bucket = useRef(Math.round(value * 10));
  const percent = Math.round(value * 100);
  const valueText = new Intl.NumberFormat(locale, { style: 'percent' }).format(percent / 100);
  return (
    <label className="caliper">
      <span>{label ?? t('explode')}</span>
      <input type="range" min={0} max={100} value={percent} aria-valuetext={valueText}
        style={{ '--caliper-value': `${percent}%` } as CSSProperties}
        onPointerDown={() => { bucket.current = Math.round(value * 10); }}
        onChange={(event) => {
          const next = Number(event.currentTarget.value) / 100;
          const notch = Math.round(next * 10);
          if (notch !== bucket.current) soundEngine.playSliderTick(next);
          bucket.current = notch;
          onChange(next);
        }} />
      <output>{percent}%</output>
    </label>
  );
}
