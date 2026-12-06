import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLocale } from '../i18n';
import { LOCALE_META, SUPPORTED_LOCALES } from '../i18n/types';

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div className="lang-switcher" ref={root} onBlur={(event) => {
      if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button ref={trigger} className="paper-button lang-trigger" type="button"
        aria-label={t('language') + ' · ' + LOCALE_META[locale].nativeName}
        aria-haspopup="menu" aria-controls={open ? id : undefined} aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); }
          if (event.key === 'Escape' && open) close();
        }}>
        <Globe size={14} /><span lang={LOCALE_META[locale].htmlLang}>{LOCALE_META[locale].shortLabel}</span><ChevronDown size={11} />
      </button>
      {open && <div className="lang-menu" id={id} ref={menu} role="menu" aria-label={t('language')}
        onKeyDown={(event) => {
          if (event.key === 'Escape') { event.preventDefault(); close(); return; }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
            (index + buttons.length + (event.key === 'ArrowDown' ? 1 : -1)) % buttons.length;
          buttons[next]?.focus();
        }}>
        {SUPPORTED_LOCALES.map((code) => <button key={code} type="button" role="menuitemradio"
          tabIndex={-1} aria-checked={locale === code} lang={LOCALE_META[code].htmlLang}
          onClick={() => { if (locale !== code) setLocale(code); close(); }}>
          {LOCALE_META[code].nativeName}{locale === code && <Check size={14} aria-hidden="true" />}
        </button>)}
      </div>}
    </div>
  );
}
