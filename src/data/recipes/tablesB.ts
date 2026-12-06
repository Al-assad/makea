import type { ParametricVisualRecipe } from '../../types/furniture';

export const TABLES_B_RECIPES: Record<string, ParametricVisualRecipe> = {
  // UGGLERUM — a single offset wooden upright joins the rounded top and flat foot.
  'ikea-20627982': {
    legStyle: 'pedestal', roundedTop: true, topFinish: 'walnut', accentFinish: 'walnut',
    hasLowerShelf: false, hasApron: false,
  },
  // ÅLHULT — brown ash-veneer top over a pale beige frame and straight square legs.
  'ikea-30600760': {
    legStyle: 'square', roundedTop: false, topFinish: 'walnut', accentFinish: 'warm-grey',
    hasApron: true, hasLowerShelf: false,
  },
  // TONSTAD — brown-stained oak, rounded posts and a recessed grip along the drawer front.
  'ikea-30557177': {
    legStyle: 'tapered-round', roundedTop: false, topFinish: 'walnut', accentFinish: 'walnut',
    drawers: 1, doors: 0, handleStyle: 'bevel', openBack: true, shelves: 1, hasLowerShelf: true, hasApron: false,
  },
  // ÄMMARYD — an overhanging wood top contrasts with the white legs and lower shelf.
  'ikea-60609127': {
    legStyle: 'square', roundedTop: false, topFinish: 'oak', accentFinish: 'white',
    hasApron: true, hasLowerShelf: true, shelves: 1, openBack: true,
  },
  // NORDVIKEN — antique-stained wood with a long stretcher between the end frames.
  'ikea-40488560': {
    legStyle: 'square', roundedTop: false, topFinish: 'oak', accentFinish: 'oak',
    hasApron: true, hasLowerShelf: false,
  },
  // BJÖRKSNÄS — birch bedside table with a leather loop pull and an open bottom shelf.
  'ikea-50407361': {
    legStyle: 'tapered-round', roundedTop: false, topFinish: 'birch', accentFinish: 'birch',
    drawers: 1, doors: 0, handleStyle: 'bar', hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true,
  },
  // ÄSPERÖD — two smoked-glass discs within a thin black metal frame.
  'ikea-90537186': {
    legStyle: 'tapered-round', roundedTop: true, topFinish: 'charcoal', accentFinish: 'charcoal',
    hasGlass: true, hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true,
  },
  // NÄSINGE — dark-stained beech top and apron, with tapered square-section legs.
  'ikea-50587499': {
    legStyle: 'square', roundedTop: false, topFinish: 'black-brown', accentFinish: 'black-brown',
    hasApron: true, hasLowerShelf: false,
  },
  // TYSSEDAL — a silver knob on the white drawer, turned posts and a raised-edge shelf.
  'ikea-60357474': {
    legStyle: 'tapered-round', roundedTop: false, topFinish: 'white', accentFinish: 'white',
    drawers: 1, doors: 0, handleStyle: 'knob', hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true,
  },
  // TORSJÖ — a glass disc with a gold rim and open bracing beneath. Oak approximates the gold tone.
  'ikea-90590409': {
    legStyle: 'tapered-round', roundedTop: true, hasGlass: true, accentFinish: 'oak',
    hasApron: false, hasLowerShelf: false,
  },
  // ÄDELFORS — two closed rectangular loops support the dark oak-veneer top.
  'ikea-90628054': {
    legStyle: 'sled-metal', roundedTop: false, topFinish: 'walnut', accentFinish: 'walnut',
    hasApron: true, hasLowerShelf: false,
  },
  // GUTTANE — low oak top above a deep rectangular frame and four short wooden feet.
  'ikea-60587719': {
    legStyle: 'square', roundedTop: false, topFinish: 'oak', accentFinish: 'oak',
    hasApron: true, hasLowerShelf: false,
  },
  // VIHALS — all-white telescoping frame with straight corner legs.
  'ikea-10592737': {
    legStyle: 'square', roundedTop: false, topFinish: 'white', accentFinish: 'white',
    hasApron: true, hasLowerShelf: false,
  },
  // IKEA PS 2026 — dark-red folding tube frame, rectangular top and integral carrying loop.
  'ikea-60621068': {
    legStyle: 'sled-metal', roundedTop: false, topFinish: 'terracotta', accentFinish: 'terracotta',
    hasApron: false, hasLowerShelf: false,
  },
  // KOMPISHÄNG — a round pine top on a red folding tubular base.
  'ikea-30628820': {
    legStyle: 'sled-metal', roundedTop: true, topFinish: 'pine', accentFinish: 'terracotta',
    hasApron: false, hasLowerShelf: false,
  },
  // TUNSTA — low anthracite table, square metal legs and an open shelf immediately under the top.
  'ikea-50522422': {
    legStyle: 'square', roundedTop: false, topFinish: 'charcoal', accentFinish: 'charcoal',
    hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true,
  },
  // HATTÅSEN — two white rectangular trays carried by continuous bent-wire end frames.
  'ikea-60569980': {
    legStyle: 'sled-metal', roundedTop: false, topFinish: 'white', accentFinish: 'white',
    hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true, drawers: 0, doors: 0, handleStyle: 'none',
  },
};
