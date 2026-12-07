import { useEffect, useState, type FC } from 'react';
import { ArrowRight, Check, Hand, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { AuthorColophon, AuthorLinkButtons } from './AuthorLinks';
import { BrandMark } from './BrandMark';
import { useLocale } from '../i18n';
import type { AppMode, FurnitureModelDefinition, ViewMode } from '../types/furniture';
import { soundEngine } from '../utils/sound';
import { FurnitureViewport } from './FurnitureViewport';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ViewModeToggle, viewModeToViewportProps } from './ViewModeToggle';
import { useMobileViewport } from './MobileSheetHandle';

export interface LandingHeroProps {
  previewModels: FurnitureModelDefinition[];
  viewMode: ViewMode;
  onChangeViewMode: (next: ViewMode) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  completedCount: number;
  totalCount: number;
  onEnterCatalog: () => void;
  onTryDefault: () => void;
  onEnterModel: (modelId: string, mode: AppMode) => void;
}

function PreviewTabs({
  models,
  activeId,
  onSelect,
}: {
  models: FurnitureModelDefinition[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="makea-preview-tabs" role="group" aria-label={t('landing.previewLabel')}>
      {models.map((model) => (
        <button
          type="button"
          key={model.meta.id}
          aria-pressed={model.meta.id === activeId}
          onClick={() => {
            soundEngine.playItemDrop();
            onSelect(model.meta.id);
          }}
        >
          {model.meta.series}
        </button>
      ))}
    </div>
  );
}

function ModelStage({
  model,
  previewModels,
  onSelectModel,
  mode,
  isMobile,
  onChangeViewMode,
}: {
  model: FurnitureModelDefinition;
  previewModels: FurnitureModelDefinition[];
  onSelectModel: (id: string) => void;
  mode: ViewMode;
  isMobile: boolean;
  onChangeViewMode: (next: ViewMode) => void;
}) {
  const { t } = useLocale();
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    setHoverId(null);
    setMoved(false);
  }, [model.meta.id]);
  const part = model.parts.find((item) => item.id === hoverId);
  const showcase = { autoBreathExplode: false, onCameraMoved: setMoved };

  const handleReset = () => {
    soundEngine.playUiPress();
    setResetToken((n) => n + 1);
    setMoved(false);
  };

  return (
    <section className="makea-model-stage" data-view={mode} aria-label={t('stage')}>
      <FurnitureViewport
        model={model}
        variant="showcase"
        {...viewModeToViewportProps(mode)}
        {...showcase}
        onHoverPart={setHoverId}
        resetCameraToken={resetToken}
      />

      {isMobile && (
        <div className="makea-stage-view-corner">
          <ViewModeToggle value={mode} onChange={onChangeViewMode} />
        </div>
      )}

      <div className="makea-model-ticket">
        <div className="makea-ticket-head">
          <strong>{model.meta.series}</strong>
          {!isMobile && model.meta.cnName && (
            <span className="makea-ticket-name">{model.meta.cnName}</span>
          )}
        </div>
        <span className="makea-ticket-dim">{model.meta.dimensions}</span>
      </div>

      {part && !isMobile && (
        <div className="makea-part-caption">
          <strong>{part.name}</strong>
          <span>{part.material}</span>
        </div>
      )}

      {!isMobile ? (
        <div className="makea-stage-dock-wrap">
          <div className="makea-stage-dock">
            <PreviewTabs
              models={previewModels}
              activeId={model.meta.id}
              onSelect={onSelectModel}
            />
            <span className="makea-dock-divider" aria-hidden="true" />
            <ViewModeToggle value={mode} onChange={onChangeViewMode} />
            {moved && (
              <button
                type="button"
                className="makea-reset"
                onClick={handleReset}
                title={t('resetView')}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>{t('resetViewShort')}</span>
              </button>
            )}
          </div>
          <span className="makea-drag-hint">
            <Hand size={13} aria-hidden="true" />
            <span>{t('landing.dragHint')}</span>
          </span>
        </div>
      ) : (
        moved && (
          <div className="makea-stage-foot">
            <button type="button" className="makea-reset" onClick={handleReset}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t('resetViewShort')}</span>
            </button>
          </div>
        )
      )}
    </section>
  );
}

export const LandingHero: FC<LandingHeroProps> = ({
  previewModels,
  viewMode,
  onChangeViewMode,
  soundOn,
  onToggleSound,
  completedCount,
  totalCount,
  onEnterCatalog,
  onTryDefault,
  onEnterModel,
}) => {
  const { t } = useLocale();
  const isMobile = useMobileViewport();
  const [activeId, setActiveId] = useState(() => previewModels[0]?.meta.id);
  const active = previewModels.find((model) => model.meta.id === activeId) ?? previewModels[0];
  const SoundIcon = soundOn ? Volume2 : VolumeX;
  const press = (action: () => void) => {
    soundEngine.playUiPress();
    action();
  };
  const handleBuildActive = () =>
    press(() => (active ? onEnterModel(active.meta.id, 'build') : onTryDefault()));

  return (
    <div className="makea-landing">
      <header className="makea-landing-bar">
        <div className="makea-brand">
          <BrandMark className="makea-brand-mark" />
          <strong>MAKEA</strong>
          {completedCount > 0 && (
            <span
              className="makea-built"
              title={t('completed')}
              aria-label={`${t('completed')} ${completedCount} / ${totalCount}`}
            >
              <Check size={12} aria-hidden="true" />
              {completedCount}
            </span>
          )}
        </div>
        <div className="makea-landing-tools">
          <LanguageSwitcher />
          <button
            type="button"
            className="paper-button icon makea-sound"
            title={t(soundOn ? 'mute' : 'unmute')}
            aria-label={t('sound')}
            aria-pressed={soundOn}
            onClick={onToggleSound}
          >
            <SoundIcon size={15} />
          </button>
          <AuthorLinkButtons />
        </div>
      </header>

      {isMobile ? (
        <main className="makea-landing-body makea-landing-mobile">
          <div className="makea-mobile-head">
            <h1>{t('landing.mobileHeadline')}</h1>
          </div>

          {active && (
            <ModelStage
              model={active}
              previewModels={previewModels}
              onSelectModel={setActiveId}
              mode={viewMode}
              isMobile
              onChangeViewMode={onChangeViewMode}
            />
          )}

          {active && (
            <PreviewTabs
              models={previewModels}
              activeId={active.meta.id}
              onSelect={setActiveId}
            />
          )}

          <div className="makea-actions">
            <button
              type="button"
              className="makea-key makea-key-secondary"
              onClick={handleBuildActive}
            >
              {t('landing.ctaBuildModel', { series: active?.meta.series ?? 'POÄNG' })}
            </button>
            <button
              type="button"
              className="makea-key makea-key-primary"
              onClick={() => press(onEnterCatalog)}
            >
              <span>{t('landing.ctaCatalog')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <AuthorColophon className="makea-colophon" />
        </main>
      ) : (
        <main className="makea-landing-body">
          <section className="makea-intro">
            <div className="makea-intro-copy">
              <h1>{t('landing.headline')}</h1>
              <p className="makea-lead">{t('landing.lead')}</p>
              <div className="makea-actions">
                <button
                  type="button"
                  className="makea-key makea-key-primary"
                  onClick={() => press(onEnterCatalog)}
                >
                  <span>{t('landing.ctaCatalog')}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="makea-key makea-key-secondary"
                  onClick={handleBuildActive}
                >
                  {t('landing.ctaBuildModel', { series: active?.meta.series ?? 'POÄNG' })}
                </button>
              </div>
            </div>
            <AuthorColophon className="makea-colophon" />
          </section>

          {active && (
            <ModelStage
              model={active}
              previewModels={previewModels}
              onSelectModel={setActiveId}
              mode={viewMode}
              isMobile={false}
              onChangeViewMode={onChangeViewMode}
            />
          )}
        </main>
      )}
    </div>
  );
};
