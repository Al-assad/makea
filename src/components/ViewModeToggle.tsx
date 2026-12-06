import type { FC } from 'react';
import { Box, Layers, PenTool } from 'lucide-react';
import type { ViewMode, VisualStyle } from '../types/furniture';
import { useLocale } from '../i18n';
import { soundEngine } from '../utils/sound';
import '../landing.css';

export interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (next: ViewMode) => void;
}

export function viewModeToViewportProps(mode: ViewMode): { visualStyle: VisualStyle; xray: boolean } {
  return { visualStyle: mode === 'sketch' ? 'line-manual' : 'matte-wood', xray: mode === 'xray' };
}

const options = [
  { mode: 'solid', label: 'view.solid', Icon: Box },
  { mode: 'sketch', label: 'view.sketch', Icon: PenTool },
  { mode: 'xray', label: 'view.xray', Icon: Layers },
] as const;

export const ViewModeToggle: FC<ViewModeToggleProps> = ({ value, onChange }) => {
  const { t } = useLocale();
  return (
    <div className="makea-view-toggle" role="group" aria-label={t('style')}>
      {options.map(({ mode, label, Icon }) => (
        <button key={mode} type="button" aria-pressed={value === mode} onClick={() => {
          soundEngine.playUiPress();
          onChange(mode);
        }}>
          <Icon size={13} aria-hidden="true" />
          {t(label)}
        </button>
      ))}
    </div>
  );
};
