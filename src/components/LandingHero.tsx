import { useState, type FC } from 'react';
import { ArrowRight, ArrowUpRight, Check, Hand, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useLocale } from '../i18n';
import type { AppMode, FurnitureModelDefinition, ViewMode } from '../types/furniture';
import { soundEngine } from '../utils/sound';
import { FurnitureViewport } from './FurnitureViewport';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ViewModeToggle, viewModeToViewportProps } from './ViewModeToggle';

export interface LandingHeroProps {
  previewModels: FurnitureModelDefinition[];
  viewMode: ViewMode;
  onChangeViewMode: (next: ViewMode) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  completedCount: number;
  totalCount: number;
  onEnterCatalog: () => void;
  onTryBilly: () => void;
  onEnterModel: (modelId: string, mode: AppMode) => void;
}

function BrandMark() {
  return <svg className="makea-brand-mark" viewBox="0 0 40 44" aria-hidden="true">
    <path fill="#F5C518" d="M18 1a4 4 0 0 1 4 0l15.3 8.8a4 4 0 0 1 2 3.5v17.4a4 4 0 0 1-2 3.5L22 43a4 4 0 0 1-4 0L2.7 34.2a4 4 0 0 1-2-3.5V13.3a4 4 0 0 1 2-3.5Z"/>
    <path fill="#25251F" d="m20 8.5 11.8 6.8-11.8 6.8-11.8-6.8Zm-12.6 9 11.3 6.6v12.6L7.4 30.2Zm25.2 0v12.7l-11.3 6.5V24.1Z"/>
  </svg>;
}

function ModelStage({ model, mode }: { model: FurnitureModelDefinition; mode: ViewMode }) {
  const { t } = useLocale();
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const part = model.parts.find(item => item.id === hoverId);
  const showcase = { autoBreathExplode: true, onCameraMoved: setMoved };
  return (
    <section className="makea-model-stage" data-view={mode} aria-label={t('stage')}>
      <FurnitureViewport model={model} variant="showcase" {...viewModeToViewportProps(mode)}
        {...showcase} onHoverPart={setHoverId} resetCameraToken={resetToken} />
      <div className="makea-model-ticket">
        <strong>{model.meta.series}</strong><span>{model.meta.dimensions}</span>
      </div>
      {part && <div className="makea-part-caption"><strong>{part.name}</strong><span>{part.material}</span></div>}
      <div className="makea-stage-foot">
        <span className="makea-drag-hint"><Hand size={15} aria-hidden="true" />{t('landing.dragHint')}</span>
        {moved && <button type="button" className="makea-reset" onClick={() => {
          soundEngine.playUiPress();
          setResetToken(n => n + 1);
          setMoved(false);
        }}><RotateCcw size={13} aria-hidden="true" />{t('resetViewShort')}</button>}
      </div>
    </section>
  );
}

export const LandingHero: FC<LandingHeroProps> = ({
  previewModels, viewMode, onChangeViewMode, soundOn, onToggleSound, completedCount, totalCount,
  onEnterCatalog, onTryBilly, onEnterModel,
}) => {
  const { t } = useLocale();
  const [activeId, setActiveId] = useState(() => previewModels[0]?.meta.id);
  const active = previewModels.find(model => model.meta.id === activeId) ?? previewModels[0];
  const SoundIcon = soundOn ? Volume2 : VolumeX;
  const press = (action: () => void) => { soundEngine.playUiPress(); action(); };
  return (
    <div className="makea-landing">
      <header className="makea-landing-bar">
        <div className="makea-brand"><BrandMark /><strong>MAKEA</strong>
          {completedCount > 0 && <span className="makea-built" title={t('completed')}
            aria-label={t('completed') + ' ' + completedCount + ' / ' + totalCount}>
            <Check size={12} aria-hidden="true" />{completedCount}
          </span>}
        </div>
        <div className="makea-landing-tools">
          <ViewModeToggle value={viewMode} onChange={onChangeViewMode} />
          <LanguageSwitcher />
          <button type="button" className="makea-sound" title={t(soundOn ? 'mute' : 'unmute')}
            aria-label={t('sound')} aria-pressed={soundOn} onClick={onToggleSound}><SoundIcon size={17} /></button>
        </div>
      </header>
      <main className="makea-landing-body">
        <section className="makea-intro">
          <div className="makea-intro-copy">
            <p className="makea-eyebrow">{t('landing.eyebrow')}</p>
            <h1>{t('landing.headline')}</h1>
            <p className="makea-lead">{t('landing.lead')}</p>
            <div className="makea-actions">
              <button type="button" className="makea-key makea-key-primary" onClick={() => press(onEnterCatalog)}>
                {t('landing.ctaCatalog')}<ArrowRight size={16} aria-hidden="true" />
              </button>
              <button type="button" className="makea-key makea-key-secondary" onClick={() => press(onTryBilly)}>
                {t('landing.ctaBilly')}
              </button>
            </div>
            <ul className="makea-facts">{(['landing.statModels','landing.statSteps','landing.statLangs'] as const)
              .map(key => <li key={key}>{t(key)}</li>)}</ul>
          </div>
          {active && <div className="makea-preview-controls">
            <div className="makea-preview-label"><span>{t('landing.previewLabel')}</span>
              <button type="button" onClick={() => press(() => onEnterModel(active.meta.id, 'build'))}
                aria-label={active.meta.series + ' · ' + t('mode.build')}>
                {t('mode.build')}<ArrowUpRight size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="makea-preview-tabs" role="group" aria-label={t('landing.previewLabel')}>
              {previewModels.map(model => <button type="button" key={model.meta.id}
                aria-pressed={model.meta.id === active.meta.id} onClick={() => {
                  soundEngine.playItemDrop();
                  setActiveId(model.meta.id);
                }}>{model.meta.series}</button>)}
            </div>
          </div>}
          <small className="makea-colophon">{t('unofficialNote')}</small>
        </section>
        {active && <ModelStage key={active.meta.id} model={active} mode={viewMode} />}
      </main>
    </div>
  );
};
