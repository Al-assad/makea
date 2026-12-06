import type { ParametricVisualRecipe } from '../../types/furniture';

export const TABLES_A_RECIPES: Record<string, ParametricVisualRecipe> = {
  // TÅNEBRO — four tube legs meet beneath the centre of the pink tray and flare at the floor.
  'ikea-40638183': {
    roundedTop: true, legStyle: 'splayed-round', hasApron: false, hasLowerShelf: false,
    topFinish: 'terracotta', accentFinish: 'terracotta',
  },
  // VOXLÖV — rounded oblong bamboo top and two outward-leaning pairs of braced legs.
  'ikea-60449266': {
    roundedTop: true, legStyle: 'splayed-round', hasApron: true, hasLowerShelf: false,
    topFinish: 'bamboo', accentFinish: 'bamboo',
  },
  // LUMMEMÅLA — an open cubby above a single knob-front drawer, on four short legs.
  'ikea-00663259': {
    roundedTop: false, legStyle: 'square', topFinish: 'birch', accentFinish: 'birch',
    openBack: false, shelves: 1, hasLowerShelf: true, drawers: 1, doors: 0, handleStyle: 'knob',
  },
  // TRÖDEN — the white ceramic slab sits flush on a honey-coloured rectangular frame.
  'ikea-50622756': {
    roundedTop: false, legStyle: 'square', topFinish: 'white', accentFinish: 'oak',
    hasApron: true, hasLowerShelf: false,
  },
  // MUSKEN — one opaque hinged door and an external pull; the crossed base is open.
  'ikea-50378679': {
    roundedTop: false, legStyle: 'square', topFinish: 'white', accentFinish: 'white',
    doorStyle: 'solid', doors: 1, drawers: 0, handleStyle: 'bar', openBack: false, hasLowerShelf: false,
  },
  // KLINGSBO — clear circular glass above an openwork metal shelf on curved black legs.
  'ikea-20161558': {
    roundedTop: true, legStyle: 'splayed-round', hasGlass: true, accentFinish: 'charcoal',
    hasLowerShelf: true, shelves: 1, hasApron: false, openBack: true,
  },
  // GILLERSBERG — a white tray above a bamboo shelf, with screened sides and a solid back.
  'ikea-40617920': {
    roundedTop: false, legStyle: 'square', topFinish: 'white', accentFinish: 'bamboo',
    hasApron: false, shelves: 1, hasLowerShelf: true, openBack: false, doors: 0, drawers: 0, handleStyle: 'none',
  },
  // OLSERÖD — a rounded birch-effect top and a textile pocket on a cantilevered tube base.
  'ikea-80482052': {
    roundedTop: true, legStyle: 'sled-metal', topFinish: 'birch', accentFinish: 'charcoal',
    hasApron: false, hasLowerShelf: false,
  },
  // STENARED — pale quartz over a bamboo apron and outward-leaning legs.
  'ikea-60467887': {
    roundedTop: false, legStyle: 'splayed-round', topFinish: 'white', accentFinish: 'bamboo',
    hasApron: true, hasLowerShelf: false,
  },
  // VIKHAMMER — flush upper drawer, open niche underneath, white rectangular runners.
  'ikea-80388974': {
    roundedTop: false, legStyle: 'sled-metal', topFinish: 'white', accentFinish: 'white',
    doors: 0, drawers: 1, handleStyle: 'none', shelves: 1, hasLowerShelf: true, openBack: false,
  },
  // HOLMERUD — offset slab ends support two open oak-effect shelves of different lengths.
  'ikea-00541423': {
    roundedTop: false, legStyle: 'plinth', topFinish: 'oak', accentFinish: 'oak',
    openBack: true, shelves: 2, hasLowerShelf: true, hasApron: false, drawers: 0, doors: 0,
  },
  // KARSKÄR — rectangular rubberwood extension leaves, inset posts and a low stretcher.
  'ikea-60617981': {
    roundedTop: false, legStyle: 'square', topFinish: 'birch', accentFinish: 'birch',
    hasApron: true, hasLowerShelf: false,
  },
  // ROSENTORP — natural ash veneer above a white apron and a four-footed centre pedestal.
  'ikea-40652843': {
    roundedTop: true, legStyle: 'pedestal', topFinish: 'oak', accentFinish: 'white',
    hasApron: true, hasLowerShelf: false,
  },
  // GRÅFJÄLLET — open shelf above an enclosed metal cabinet with a vertical door pull.
  'ikea-40570220': {
    roundedTop: true, legStyle: 'square', topFinish: 'charcoal', accentFinish: 'charcoal',
    doors: 1, doorStyle: 'solid', drawers: 0, handleStyle: 'bar', shelves: 1, hasLowerShelf: true, openBack: false,
  },
  // GRIMSARBO — exposed pine face, red edge and a red centre post with a cruciform foot.
  'ikea-30606168': {
    roundedTop: true, legStyle: 'pedestal', topFinish: 'pine', accentFinish: 'terracotta',
    hasApron: false, hasLowerShelf: false,
  },
  // SKANSNÄS — a brown beech-veneer extension top on four individual tapered legs.
  'ikea-50563238': {
    roundedTop: true, legStyle: 'tapered-round', topFinish: 'walnut', accentFinish: 'walnut',
    hasApron: true, hasLowerShelf: false,
  },
  // TOLKNING — two round woven levels; the lower lidded basket has no drawer or door.
  'ikea-00512661': {
    roundedTop: true, legStyle: 'tapered-round', topFinish: 'bamboo', accentFinish: 'bamboo',
    hasApron: false, hasLowerShelf: true, shelves: 1, openBack: true, drawers: 0, doors: 0, handleStyle: 'none',
  },
};
