import React from 'react';
import type { FurnitureArchetype, FurnitureCategory } from '../types/furniture';

export type PartIconKind =
  | 'stool'
  | 'table'
  | 'round-table'
  | 'cube'
  | 'shelf'
  | 'bookcase'
  | 'drawer-unit'
  | 'cabinet'
  | 'cart'
  | 'armchair'
  | 'chair'
  | 'desk'
  | 'frame-left'
  | 'frame-right'
  | 'rail-label'
  | 'rail-hole'
  | 'rail-pair'
  | 'step-lower'
  | 'step-top'
  | 'panel'
  | 'leg'
  | 'back-panel'
  | 'screw'
  | 'double-bolt'
  | 'bolt'
  | 'dowel'
  | 'foot'
  | 'allen-key'
  | 'panel-wide'
  | 'panel-tall'
  | 'plinth'
  | 'cam-bolt'
  | 'cam-lock'
  | 'nail'
  | 'shelf-pin'
  | 'wall-bracket'
  | 'washer'
  | 'hammer'
  | 'screwdriver'
  | 'spirit-level';

interface PartIconProps {
  kind: PartIconKind;
  size?: number;
  className?: string;
}

/**
 * Unified technical-manual line illustrations for furniture models, categories, and parts.
 */
export const PartIcon: React.FC<PartIconProps> = ({ kind, size = 28, className }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 36 36',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (kind) {
    case 'panel-wide':
      return <svg {...common}><path d="M3 14l24-5 6 4-24 6z M3 14v5l6 4 24-6v-4 M9 19v4" /></svg>;
    case 'panel-tall':
      return <svg {...common}><path d="M12 5l12-2 4 3v24l-12 3-4-3z M16 8l12-2 M16 8v25 M12 5l4 3" /></svg>;
    case 'plinth':
      return <svg {...common}><path d="M4 15l24-5 4 4-24 5z M4 15v7l4 4 24-5v-7 M8 19v7" /></svg>;
    case 'cam-bolt':
      return <svg {...common}><path d="M14 7h8v5h-8z M16 12v13l2 4 2-4V12 M15 16l6 2m-6 2 6 2m-6 2 5 2" /></svg>;
    case 'cam-lock':
      return <svg {...common}><path d="M28 16a10 10 0 1 0-20 0 10 10 0 0 0 20 0z M15 11h6v3h3v5h-3v3h-6v-3h-3v-5h3z M10 22v5c0 5 16 5 16 0v-5" /></svg>;
    case 'nail':
      return <svg {...common}><path d="M11 8h14 M15 8l1 18 2 5 2-5 1-18" /></svg>;
    case 'shelf-pin':
      return <svg {...common}><path d="M5 14h12v-3h5v4h9v7h-9v4h-5v-3H5z M9 14v9" /></svg>;
    case 'wall-bracket':
      return <svg {...common}><path d="M7 5h7v17h15v7H7z M9 11h3 M9 18h3 M21 24v3" /></svg>;
    case 'washer':
      return <svg {...common}><path d="M29 18a11 11 0 1 0-22 0 11 11 0 0 0 22 0z M23 18a5 5 0 1 0-10 0 5 5 0 0 0 10 0z" /></svg>;
    case 'hammer':
      return <svg {...common}><path d="M7 7h22v7H7z M15 14h6v16h-6z M24 7v7" /></svg>;
    case 'screwdriver':
      return <svg {...common}><path d="M14 4h8l2 4v8l-4 3v9l-2 4-2-4v-9l-4-3V8z M16 9v6m4-6v6" /></svg>;
    case 'spirit-level':
      return <svg {...common}><path d="M3 13h30v10H3z M11 16h14v4H11z M16 16v4m4-4v4" /></svg>;
    case 'stool':
      return (
        <svg {...common}>
          <path d="M9 10.5L25 8.5L29 12L13 14Z" fill="rgba(229, 208, 179, 0.45)" />
          <line x1="16.8" y1="11.2" x2="21.2" y2="10.7" strokeWidth="1.6" />
          <line x1="11" y1="13.5" x2="7.5" y2="29" />
          <line x1="27" y1="12.5" x2="29.5" y2="27.5" />
          <line x1="23.5" y1="12.8" x2="22" y2="25.5" strokeOpacity="0.55" />
          <path d="M8.5 21L21 19.5L23.5 21.8L11 23.4Z" fill="rgba(229, 208, 179, 0.45)" />
          <line x1="9.2" y1="25.2" x2="28.3" y2="23" strokeOpacity="0.6" />
        </svg>
      );

    case 'table':
      return (
        <svg {...common}>
          <path d="M6 12.5L18 8L30 12.5L18 17Z" fill="rgba(243, 241, 235, 0.85)" />
          <path d="M6 12.5V15.5L18 20L30 15.5V12.5" />
          <line x1="18" y1="17" x2="18" y2="20" />
          <line x1="8.5" y1="16.5" x2="8.5" y2="28" />
          <line x1="27.5" y1="16.5" x2="27.5" y2="28" />
          <line x1="18" y1="20" x2="18" y2="30" />
        </svg>
      );

    case 'round-table':
      return (
        <svg {...common}>
          <ellipse cx="18" cy="12" rx="11" ry="4.2" fill="rgba(243, 241, 235, 0.85)" />
          <path d="M7 12V14.5C7 16.8 11.9 18.7 18 18.7C24.1 18.7 29 16.8 29 14.5V12" />
          <line x1="11.5" y1="17.8" x2="11.5" y2="28" />
          <line x1="24.5" y1="17.8" x2="24.5" y2="28" />
          <line x1="11.5" y1="24.5" x2="24.5" y2="24.5" strokeOpacity="0.6" />
        </svg>
      );

    case 'cabinet':
      return (
        <svg {...common}>
          <rect x="7" y="8" width="22" height="17" rx="1.2" fill="rgba(229, 208, 179, 0.35)" />
          <line x1="18" y1="8" x2="18" y2="25" />
          <circle cx="15.5" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="20.5" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
          <line x1="10" y1="25" x2="10" y2="29" />
          <line x1="26" y1="25" x2="26" y2="29" />
        </svg>
      );

    case 'cart':
      return (
        <svg {...common}>
          <path d="M10.5 7V26.5M25.5 7V26.5" />
          <rect x="10.5" y="10" width="15" height="3.6" rx="0.8" fill="rgba(197, 210, 197, 0.45)" />
          <rect x="10.5" y="16" width="15" height="3.6" rx="0.8" fill="rgba(197, 210, 197, 0.45)" />
          <rect x="10.5" y="22" width="15" height="3.6" rx="0.8" fill="rgba(197, 210, 197, 0.45)" />
          <circle cx="11.5" cy="28.2" r="1.4" />
          <circle cx="24.5" cy="28.2" r="1.4" />
        </svg>
      );

    case 'cube':
      return (
        <svg {...common}>
          <path d="M9 10H27V28H9Z" fill="rgba(197, 210, 197, 0.35)" />
          <rect x="12.5" y="13.5" width="11" height="11" fill="#FDFCF8" />
          <line x1="9" y1="10" x2="12.5" y2="13.5" strokeOpacity="0.55" />
          <line x1="27" y1="10" x2="23.5" y2="13.5" strokeOpacity="0.55" />
          <line x1="9" y1="28" x2="12.5" y2="24.5" strokeOpacity="0.55" />
          <line x1="27" y1="28" x2="23.5" y2="24.5" strokeOpacity="0.55" />
        </svg>
      );

    case 'shelf':
      return (
        <svg {...common}>
          <rect x="7" y="7" width="22" height="22" rx="1.2" fill="rgba(227, 205, 169, 0.35)" />
          <rect x="10.2" y="10.2" width="6.8" height="6.8" fill="#FDFCF8" />
          <rect x="19" y="10.2" width="6.8" height="6.8" fill="#FDFCF8" />
          <rect x="10.2" y="19" width="6.8" height="6.8" fill="#FDFCF8" />
          <rect x="19" y="19" width="6.8" height="6.8" fill="#FDFCF8" />
        </svg>
      );

    case 'bookcase':
      return (
        <svg {...common}>
          <rect x="10" y="5.5" width="16" height="25" rx="1.2" fill="rgba(243, 241, 235, 0.9)" />
          <line x1="10" y1="11.5" x2="26" y2="11.5" />
          <line x1="10" y1="17.5" x2="26" y2="17.5" />
          <line x1="10" y1="23.5" x2="26" y2="23.5" />
          <line x1="10" y1="28.2" x2="26" y2="28.2" strokeOpacity="0.45" />
        </svg>
      );

    case 'drawer-unit':
      return (
        <svg {...common}>
          <rect x="9.5" y="6.5" width="17" height="23" rx="1.2" fill="rgba(217, 213, 203, 0.48)" />
          <line x1="9.5" y1="10.5" x2="26.5" y2="10.5" />
          <line x1="9.5" y1="14.5" x2="26.5" y2="14.5" />
          <line x1="9.5" y1="19.5" x2="26.5" y2="19.5" />
          <line x1="9.5" y1="24.5" x2="26.5" y2="24.5" />
          {/* Signature ALEX curved finger-pulls */}
          <path d="M16 7.5C16.7 8.4 19.3 8.4 20 7.5" strokeWidth="1.2" />
          <path d="M16 11.5C16.7 12.4 19.3 12.4 20 11.5" strokeWidth="1.2" />
          <path d="M16 15.6C16.7 16.5 19.3 16.5 20 15.6" strokeWidth="1.2" />
          <path d="M16 20.6C16.7 21.5 19.3 21.5 20 20.6" strokeWidth="1.2" />
          <path d="M16 25.6C16.7 26.5 19.3 26.5 20 25.6" strokeWidth="1.2" />
        </svg>
      );

    case 'armchair':
      return (
        <svg {...common}>
          {/* Signature POÄNG cantilevered bentwood C-frame */}
          <path d="M9.5 28.5H26.5C27.5 28.5 28 27.6 27.6 26.5L24.2 19.2C23.5 17.8 22.3 17.2 20.6 17.2H12.5" />
          <path d="M11 8.5L14.5 21.5L25 20.2" strokeWidth="1.8" />
          <path d="M9.5 28.5C9.5 23.5 10.6 20.4 13.4 19.8" />
          <path d="M10.8 9.2L13.5 9.2" strokeWidth="2.2" />
        </svg>
      );

    case 'chair':
      return (
        <svg {...common}>
          <path d="M12 8C12 13 13 17 15 20H25" />
          <path d="M11 20H26L24 28" />
          <line x1="13" y1="20" x2="11" y2="28" />
          <path d="M11 28H24" strokeOpacity="0.45" />
        </svg>
      );

    case 'desk':
      return (
        <svg {...common}>
          <rect x="6" y="11" width="24" height="3.2" rx="0.8" fill="rgba(229, 208, 179, 0.4)" />
          <line x1="8.5" y1="14.2" x2="8.5" y2="28" />
          <rect x="20.5" y="14.2" width="7.5" height="13.8" rx="0.8" fill="rgba(229, 208, 179, 0.28)" />
          <line x1="20.5" y1="19" x2="28" y2="19" />
          <line x1="20.5" y1="23.5" x2="28" y2="23.5" />
        </svg>
      );

    case 'frame-left':
      return (
        <svg {...common}>
          <path
            d="M11 7L22 7L27 29L23.5 29L19.5 11L14.5 11L13.2 29L9.8 29Z"
            fill="rgba(229, 208, 179, 0.35)"
          />
          <line x1="13.6" y1="18.5" x2="22.8" y2="18.5" />
          <line x1="13.2" y1="23.5" x2="24.2" y2="23.5" />
          <circle cx="12.4" cy="9" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="20.6" cy="9" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="23.4" cy="18.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="11.6" cy="23.5" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'frame-right':
      return (
        <svg {...common}>
          <path
            d="M25 7L14 7L9 29L12.5 29L16.5 11L21.5 11L22.8 29L26.2 29Z"
            fill="rgba(229, 208, 179, 0.35)"
          />
          <line x1="22.4" y1="18.5" x2="13.2" y2="18.5" />
          <line x1="22.8" y1="23.5" x2="11.8" y2="23.5" />
          <circle cx="23.6" cy="9" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="15.4" cy="9" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="12.6" cy="18.5" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="24.4" cy="23.5" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'rail-label':
      return (
        <svg {...common}>
          <rect x="4.5" y="13.5" width="27" height="9" rx="1.6" fill="rgba(229, 208, 179, 0.38)" />
          <rect x="13" y="15.7" width="10" height="4.6" rx="0.8" fill="#FFFFFF" strokeWidth="1.1" />
          <line x1="15" y1="18" x2="21" y2="18" strokeWidth="1.2" />
        </svg>
      );

    case 'rail-hole':
      return (
        <svg {...common}>
          <rect x="4.5" y="13.5" width="27" height="9" rx="1.6" fill="rgba(229, 208, 179, 0.38)" />
          <circle cx="18" cy="18" r="2.2" fill="#FFFFFF" />
          <line x1="18" y1="9" x2="18" y2="12" strokeDasharray="1.5 1.8" strokeOpacity="0.65" />
          <line x1="18" y1="24" x2="18" y2="27" strokeDasharray="1.5 1.8" strokeOpacity="0.65" />
        </svg>
      );

    case 'rail-pair':
      return (
        <svg {...common}>
          <rect x="5" y="10" width="26" height="6.5" rx="1.4" fill="rgba(229, 208, 179, 0.38)" />
          <circle cx="18" cy="13.25" r="1.5" fill="#FFFFFF" />
          <rect x="5" y="19.5" width="26" height="6.5" rx="1.4" fill="rgba(229, 208, 179, 0.38)" />
          <circle cx="18" cy="22.75" r="1.5" fill="#FFFFFF" />
        </svg>
      );

    case 'step-lower':
      return (
        <svg {...common}>
          <path d="M6 19.5L13 13.5H30L23 19.5H6Z" fill="rgba(229, 208, 179, 0.45)" />
          <path d="M6 19.5V22.5H23L30 16.5V13.5" />
          <line x1="23" y1="19.5" x2="23" y2="22.5" />
        </svg>
      );

    case 'step-top':
      return (
        <svg {...common}>
          <path d="M5 20.5L12.5 12H31L23.5 20.5H5Z" fill="rgba(229, 208, 179, 0.48)" />
          <path d="M5 20.5V23.5H23.5L31 15V12" />
          <line x1="23.5" y1="20.5" x2="23.5" y2="23.5" />
          <path d="M14.5 16.2H21.2" strokeWidth="2.3" />
        </svg>
      );

    case 'panel':
      return (
        <svg {...common}>
          <path d="M7 21.5L14 11.5H29L22 21.5H7Z" fill="rgba(229, 208, 179, 0.4)" />
          <path d="M7 21.5V24.5H22L29 14.5V11.5" />
          <line x1="22" y1="21.5" x2="22" y2="24.5" />
        </svg>
      );

    case 'back-panel':
      return (
        <svg {...common}>
          <rect x="9" y="8" width="18" height="20" rx="1.2" fill="rgba(243, 241, 235, 0.8)" strokeDasharray="2.5 2" />
          <line x1="13" y1="14" x2="23" y2="14" strokeOpacity="0.45" />
          <line x1="13" y1="22" x2="23" y2="22" strokeOpacity="0.45" />
        </svg>
      );

    case 'leg':
      return (
        <svg {...common}>
          <rect x="14.5" y="7" width="7" height="22" rx="1.4" fill="rgba(243, 241, 235, 0.85)" />
          <circle cx="18" cy="10.5" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );

    case 'screw':
      return (
        <svg {...common}>
          <rect x="6.5" y="13.5" width="4.2" height="9" rx="1.2" fill="rgba(142, 153, 166, 0.35)" />
          <line x1="10.7" y1="18" x2="28.5" y2="18" strokeWidth="2.2" />
          <line x1="20" y1="15.5" x2="21.5" y2="20.5" strokeWidth="1.2" />
          <line x1="23" y1="15.5" x2="24.5" y2="20.5" strokeWidth="1.2" />
          <line x1="26" y1="15.5" x2="27.5" y2="20.5" strokeWidth="1.2" />
        </svg>
      );

    case 'double-bolt':
      return (
        <svg {...common}>
          <line x1="18" y1="7" x2="18" y2="29" strokeWidth="2.4" />
          <rect x="15.5" y="16" width="5" height="4" rx="0.8" fill="rgba(142, 153, 166, 0.5)" />
          <line x1="15.5" y1="10" x2="20.5" y2="9" strokeWidth="1.2" />
          <line x1="15.5" y1="13" x2="20.5" y2="12" strokeWidth="1.2" />
          <line x1="15.5" y1="24" x2="20.5" y2="23" strokeWidth="1.2" />
          <line x1="15.5" y1="27" x2="20.5" y2="26" strokeWidth="1.2" />
        </svg>
      );

    case 'bolt':
      return (
        <svg {...common}>
          <rect x="13.5" y="24" width="9" height="4" rx="1.2" fill="rgba(142, 153, 166, 0.35)" />
          <line x1="18" y1="24" x2="18" y2="8.5" strokeWidth="2.4" />
          <line x1="15.5" y1="14.5" x2="20.5" y2="13" strokeWidth="1.2" />
          <line x1="15.5" y1="11.5" x2="20.5" y2="10" strokeWidth="1.2" />
        </svg>
      );

    case 'dowel':
      return (
        <svg {...common}>
          <rect x="8" y="14.5" width="20" height="7" rx="3.2" fill="rgba(201, 160, 109, 0.42)" />
          <line x1="12" y1="16.8" x2="24" y2="16.8" strokeOpacity="0.5" strokeWidth="1.1" />
          <line x1="12" y1="19.2" x2="24" y2="19.2" strokeOpacity="0.5" strokeWidth="1.1" />
        </svg>
      );

    case 'foot':
      return (
        <svg {...common}>
          <ellipse cx="18" cy="21" rx="7.5" ry="3.5" fill="rgba(142, 153, 166, 0.25)" />
          <path d="M13 15H23V20.5C23 22 20.8 23 18 23C15.2 23 13 22 13 20.5V15Z" fill="#FDFCF8" />
        </svg>
      );

    case 'allen-key':
      return (
        <svg {...common}>
          <path d="M10 10H16.5C18 10 19 11 19 12.5V27" strokeWidth="2.3" />
        </svg>
      );
  }
};

const knownKinds: ReadonlySet<string> = new Set<PartIconKind>([
  'stool', 'table', 'round-table', 'cube', 'shelf', 'bookcase', 'drawer-unit', 'cabinet', 'cart', 'armchair', 'chair', 'desk', 'frame-left', 'frame-right', 'rail-label', 'rail-hole', 'rail-pair', 'step-lower', 'step-top', 'panel', 'leg', 'back-panel', 'screw', 'double-bolt', 'bolt', 'dowel', 'foot', 'allen-key', 'panel-wide', 'panel-tall', 'plinth', 'cam-bolt', 'cam-lock', 'nail', 'shelf-pin', 'wall-bracket', 'washer', 'hammer', 'screwdriver', 'spirit-level',
]);

export function getIconForPartId(partId: string, explicitKind?: string): PartIconKind {
  if (explicitKind && knownKinds.has(explicitKind)) return explicitKind as PartIconKind;
  if (partId.includes('cam-lock') || partId.includes('-cam-')) return 'cam-lock';
  if (partId.includes('shelf-pin')) return 'shelf-pin';
  if (partId === 'side-frame-left') return 'frame-left';
  if (partId === 'side-frame-right') return 'frame-right';
  if (partId === 'lower-rear-rail') return 'rail-label';
  if (partId === 'mid-front-rail') return 'rail-hole';
  if (partId === 'top-rear-rail' || partId === 'top-front-rail') return 'rail-pair';
  if (partId === 'lower-step') return 'step-lower';
  if (partId === 'top-step') return 'step-top';
  if (partId.includes('back')) return 'back-panel';
  if (partId.includes('leg')) return 'leg';
  if (partId.includes('foot') || partId.includes('pad')) return 'foot';
  if (partId.includes('dowel') || partId.includes('wedge') || partId.includes('pin')) return 'dowel';
  if (partId.includes('hanger') || partId.includes('double') || partId.includes('stud')) return 'double-bolt';
  if (partId.includes('screw')) return 'screw';
  if (partId.includes('bolt')) return 'bolt';
  return 'panel';
}

export function getIconForFurniture(
  modelIdOrCategory: string | FurnitureCategory,
  archetype?: FurnitureArchetype,
): PartIconKind {
  if (modelIdOrCategory === 'bekvam') return 'stool';
  if (modelIdOrCategory === 'lack') return 'table';
  if (modelIdOrCategory === 'eket') return 'cube';
  if (modelIdOrCategory === 'kallax') return 'shelf';
  if (modelIdOrCategory === 'billy') return 'bookcase';
  if (modelIdOrCategory === 'alex') return 'drawer-unit';
  if (modelIdOrCategory === 'poang') return 'armchair';
  if (archetype) {
    switch (archetype) {
      case 'step-stool':
        return 'stool';
      case 'four-leg-table':
        return 'table';
      case 'round-tray-table':
        return 'round-table';
      case 'cube-grid-shelf':
        return 'shelf';
      case 'tall-bookcase':
        return 'bookcase';
      case 'drawer-chest':
        return 'drawer-unit';
      case 'cabinet-door':
        return 'cabinet';
      case 'utility-cart':
        return 'cart';
      case 'office-desk':
        return 'desk';
      case 'seating-chair':
        return 'chair';
    }
  }
  if (modelIdOrCategory === 'stool') return 'stool';
  if (modelIdOrCategory === 'table') return 'table';
  if (modelIdOrCategory === 'storage') return 'cabinet';
  if (modelIdOrCategory === 'shelf') return 'shelf';
  if (modelIdOrCategory === 'chair') return 'chair';
  if (modelIdOrCategory === 'sofa') return 'armchair';
  if (modelIdOrCategory === 'desk') return 'desk';
  return 'cube';
}
