import type { ParametricVisualRecipe } from '../../types/furniture';

export const DESKS_RECIPES: Record<string, ParametricVisualRecipe> = {
  // LAGKAPTEN / SPÄND — the storage leg has two mesh shelves and a cable net.
  'ikea-79563643': {
    topFinish: 'white', accentFinish: 'charcoal', legStyle: 'square',
    shelves: 2, hasLowerShelf: true, hasCableTray: true,
  },
  // BOLLSIDAN
  'ikea-00579939': { topFinish: 'white', accentFinish: 'white', legStyle: 't-frame-desk' },
  // MÅLOMRÅDE — three articulated monitor arms above the rear cable rail.
  'ikea-00585803': {
    topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 't-frame-desk',
    hasCableTray: true, hasMonitorRiser: true,
  },
  // LINNMON / KRILLE
  'ikea-79416360': { topFinish: 'oak', accentFinish: 'white', legStyle: 'casters' },
  // GLADHÖJDEN
  'ikea-60493952': { topFinish: 'white', accentFinish: 'white', legStyle: 't-frame-desk', roundedTop: true },
  // UTMANING — the electric black model includes a covered cable box.
  'ikea-49571673': {
    topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 't-frame-desk',
    hasCableTray: true, hasMonitorRiser: false,
  },
  // SEGRARE — hand crank and soft tabletop corners.
  'ikea-70588110': { topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 't-frame-desk', roundedTop: true },
  // FRÖSKELÅS — the raised middle shelf holds a speaker; cables run into a felt tray.
  'ikea-90619686': {
    topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 'square',
    hasCableTray: true, shelves: 1, hasMonitorRiser: true,
  },
  // ANFALLARE / KRILLE
  'ikea-69417708': { topFinish: 'bamboo', accentFinish: 'white', legStyle: 'casters', roundedTop: true },
  // TRAVSPORT — the oak-effect top includes a second level for the display.
  'ikea-99620949': {
    topFinish: 'oak', accentFinish: 'warm-grey', legStyle: 't-frame-desk',
    roundedTop: true, hasCableTray: true, hasMonitorRiser: true,
  },
  // LAGKAPTEN / OLOV — four individually adjustable round legs.
  'ikea-99416774': { topFinish: 'white', accentFinish: 'charcoal', legStyle: 'tapered-round' },
  // RELATERA
  'ikea-29560086': { topFinish: 'white', accentFinish: 'white', legStyle: 't-frame-desk', hasCableTray: true },
  // BRÄNNBOLL — a fold-out white desktop inside a two-door felt-fronted cabinet.
  'ikea-20586463': {
    topFinish: 'white', accentFinish: 'warm-grey', legStyle: 'plinth', openBack: false,
    doors: 2, doorStyle: 'solid', shelves: 3, hasLowerShelf: true, hasMonitorRiser: true, hasCableTray: true,
  },
  // LINNMON / ADILS
  'ikea-99416095': { topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 'tapered-round' },
  // RODULF
  'ikea-59581799': { topFinish: 'white', accentFinish: 'white', legStyle: 't-frame-desk', hasCableTray: true },
  // UTVISNING — a monitor shelf above the desk and a PC support underneath.
  'ikea-20586401': {
    topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 'square',
    hasMonitorRiser: true, hasCableTray: true, hasLowerShelf: true,
  },
  // MITTZON — white top with rear cable compartment on a black electric base.
  'ikea-89527555': { topFinish: 'white', accentFinish: 'charcoal', legStyle: 't-frame-desk', hasCableTray: true },
  // HUVUDSPELARE — open tubular side frames and a cable net under the top.
  'ikea-70540627': {
    topFinish: 'charcoal', accentFinish: 'charcoal', legStyle: 'sled-metal',
    hasCableTray: true, hasMonitorRiser: false,
  },
  // RIMFORSA — stainless steel frame, two side-by-side drawers and two open shelves.
  'ikea-60369820': {
    topFinish: 'bamboo', accentFinish: 'steel', legStyle: 'square',
    drawers: 2, handleStyle: 'bar', hasLowerShelf: true, shelves: 2, openBack: true,
  },
  // TROTTEN — beige/anthracite hand-cranked variant; cable trunking is an accessory.
  'ikea-99429597': { topFinish: 'warm-grey', accentFinish: 'charcoal', legStyle: 't-frame-desk', hasCableTray: false },
  // LAGKAPTEN / KRILLE
  'ikea-99416910': { topFinish: 'oak', accentFinish: 'white', legStyle: 'casters' },
};
