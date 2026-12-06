import type { ParametricVisualRecipe } from '../../types/furniture';

// Counts describe the visible fronts. Interior drawers and unequal bays are noted where relevant.
export const STORAGE_A_RECIPES: Record<string, ParametricVisualRecipe> = {
  // NORDLI — one tall pull-out bin with a finger notch.
  'ikea-99276523': { drawers: 1, doors: 0, handleStyle: 'cutout', legStyle: 'plinth' },
  // GALANT — paired recessed grips along the meeting edges.
  'ikea-30365140': { doors: 2, drawers: 0, shelves: 2, doorStyle: 'solid', handleStyle: 'cutout', legStyle: 'plinth' },
  // BYÅS — pull-out compartments flank the open adjustable shelf.
  'ikea-00352573': { doors: 0, drawers: 2, cols: 3, shelves: 1, handleStyle: 'bar', legStyle: 'plinth' },
  // EKET — the four open compartments share a solid back.
  'ikea-90333957': { cols: 2, rows: 2, doors: 0, drawers: 0, openBack: false, handleStyle: 'none' },
  // PRAKTSPORRE — ribbed-glass sliders on the left, two knobbed drawers on the right.
  'ikea-60663398': {
    doors: 2, drawers: 2, doorStyle: 'sliding', hasGlass: true, handleStyle: 'knob',
    legStyle: 'tapered-round', accentFinish: 'oak', topFinish: 'linen',
  },
  // VITBERGET — two small drawers above the doors, with open shoe shelves alongside.
  'ikea-10527879': { doors: 2, drawers: 2, shelves: 3, doorStyle: 'solid', handleStyle: 'knob', legStyle: 'plinth' },
  // ANKARUDDEN — six exterior fronts; two additional drawers are concealed.
  'ikea-00627148': { drawers: 6, doors: 0, cols: 2, rows: 3, handleStyle: 'bevel', legStyle: 'plinth' },
  // KALLAX TV — four lower cubbies and two double-width upper bays.
  'ikea-50562088': { cols: 4, rows: 2, doors: 0, drawers: 0, openBack: true, handleStyle: 'none' },
  // FRÖSJÖN — two circular trays, glass above and black steel below.
  'ikea-50574920': {
    shelves: 2, doors: 0, drawers: 0, legStyle: 'casters', roundedTop: true,
    hasGlass: true, handleStyle: 'bar', openBack: true, accentFinish: 'charcoal',
  },
  // TYSSEDAL — twin mirrored doors above a single full-width drawer.
  'ikea-90358542': { doors: 2, drawers: 1, doorStyle: 'framed-glass', hasGlass: true, handleStyle: 'knob', legStyle: 'square' },
  // EKET — push-open single door, supplied without a leg kit.
  'ikea-50332115': { doors: 1, drawers: 0, doorStyle: 'solid', handleStyle: 'none', openBack: false },
  // FÖRSÄLJARE — two sliding fronts conceal a shallow drawer and an adjustable shelf.
  'ikea-50597889': {
    doors: 2, drawers: 0, shelves: 1, doorStyle: 'sliding', handleStyle: 'cutout',
    topFinish: 'walnut', accentFinish: 'linen', legStyle: 'square',
  },
  // KILBERGET — two stacks of three drawers on a raised square base.
  'ikea-50561673': { drawers: 6, doors: 0, cols: 2, rows: 3, handleStyle: 'knob', legStyle: 'square' },
  // SKRUVBY — white grooved fronts with forged pulls under an oak-effect cap.
  'ikea-00508857': { doors: 2, drawers: 0, shelves: 2, doorStyle: 'solid', handleStyle: 'bar', topFinish: 'oak', legStyle: 'plinth' },
  // LANESUND — dark metal-framed glass doors on the outer bays, open center bay.
  'ikea-30466554': {
    doors: 2, drawers: 0, cols: 3, shelves: 1, doorStyle: 'framed-glass', hasGlass: true,
    handleStyle: 'bar', accentFinish: 'charcoal', topFinish: 'walnut', legStyle: 'plinth',
  },
  // SONGESAND — only the middle leaf is mirrored; the two outer leaves are wood.
  'ikea-40375134': { doors: 3, drawers: 0, doorStyle: 'solid', hasGlass: true, handleStyle: 'bar', legStyle: 'plinth' },
  // EKET — wall-hung walnut-effect cube with touch latch.
  'ikea-89581180': { doors: 1, drawers: 0, doorStyle: 'solid', handleStyle: 'none', openBack: false },
  // KLACKENÄS — brown oak fronts with integrated pulls in a black case.
  'ikea-70506751': {
    doors: 2, drawers: 2, doorStyle: 'solid', handleStyle: 'bevel',
    topFinish: 'charcoal', accentFinish: 'walnut', legStyle: 'plinth',
  },
  // HAUGA — six wide fronts with two small knobs each.
  'ikea-80581537': { drawers: 6, doors: 0, cols: 2, rows: 3, handleStyle: 'knob', legStyle: 'plinth' },
  // RUNMARÖ — moulded feet and upright handles integral to the dark plastic case.
  'ikea-40551311': { doors: 2, drawers: 0, doorStyle: 'solid', handleStyle: 'bar', legStyle: 'square' },
  // LACK — long shelf below the top, open for cable access.
  'ikea-10498928': { doors: 0, drawers: 0, shelves: 1, hasLowerShelf: true, openBack: true, handleStyle: 'none', legStyle: 'square' },
  // STEGESUND — three bamboo trays and a raised handle at one end.
  'ikea-70632269': { doors: 0, drawers: 0, shelves: 3, legStyle: 'casters', openBack: true, accentFinish: 'bamboo', handleStyle: 'bar' },
  // GURSKEN — a single plain beige door with a small knob.
  'ikea-50503292': { doors: 1, drawers: 0, shelves: 1, doorStyle: 'solid', handleStyle: 'knob', legStyle: 'plinth' },
};
