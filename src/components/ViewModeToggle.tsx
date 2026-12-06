import type { FC } from 'react';
import { Layers } from 'lucide-react';
import type { ViewMode, VisualStyle } from '../types/furniture';
import { useLocale } from '../i18n';
import { soundEngine } from '../utils/sound';
import '../landing.css';

export interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (next: ViewMode) => void;
}

export function viewModeToViewportProps(mode: ViewMode): { visualStyle: VisualStyle; xray: boolean } {
  return { visualStyle: 'matte-wood', xray: mode === 'xray' };
}

export const ViewModeToggle: FC<ViewModeToggleProps> = ({ value, onChange }) => {
  const { t } = useLocale();
  const isXray = value === 'xray';
  return (
    <button
      type="button"
      className="paper-button makea-view-toggle"
      aria-pressed={isXray}
      aria-label={t('view.xray')}
      title={`${t('view.xray')} (V)`}
      onClick={() => {
        soundEngine.playUiPress();
        onChange(isXray ? 'solid' : 'xray');
      }}
    >
      <Layers size={14} aria-hidden="true" />
      <span>{t('view.xray')}</span>
    </button>
  );
};
