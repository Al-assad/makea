import type { ParametricVisualRecipe } from '../../types/furniture';

export const SHELVES_RECIPES: Record<string, ParametricVisualRecipe> = {
  // JONAXEL has four pull-out wire baskets under a single cap.
  'ikea-59305099': { openBack: true, drawers: 4, shelves: 0, handleStyle: 'none', legStyle: 'square', topFinish: 'white' },

  // Wall-mounted EKET has two push-open doors over one full-width adjustable shelf.
  'ikea-79435231': { cols: 1, rows: 2, shelves: 1, doors: 2, doorStyle: 'solid', handleStyle: 'none', openBack: false },

  // BRIMNES: open book storage above two drawers with white bar pulls.
  'ikea-10351686': { shelves: 3, drawers: 2, handleStyle: 'bar', openBack: false, legStyle: 'plinth' },

  // KALLAX counts describe the structural grid. Inserts occupy individual cells.
  'ikea-39572932': { cols: 2, rows: 2, doors: 2, shelves: 2, doorStyle: 'solid', handleStyle: 'knob', openBack: true },
  'ikea-99278305': { cols: 4, rows: 2, doors: 2, drawers: 4, doorStyle: 'solid', handleStyle: 'knob', openBack: true },
  'ikea-99384056': { cols: 2, rows: 2, doors: 2, doorStyle: 'solid', handleStyle: 'knob', openBack: true },

  // LAIVA's top and bottom bays have short backing panels; the middle bays are open.
  'ikea-20178592': { shelves: 3, hasLowerShelf: true, openBack: true, legStyle: 'square' },
  'ikea-80413501': { shelves: 5, openBack: false, legStyle: 'square', topFinish: 'white', accentFinish: 'pine' }, // HEMNES
  'ikea-30597649': { shelves: 3, openBack: false, legStyle: 'tapered-round', hasApron: true }, // FÄRJKARL
  'ikea-40508855': { shelves: 3, openBack: false, legStyle: 'plinth', topFinish: 'oak', roundedTop: true }, // SKRUVBY
  'ikea-50528462': { shelves: 4, openBack: false, legStyle: 'plinth', topFinish: 'oak' }, // TONSTAD
  'ikea-90528506': { shelves: 5, openBack: false, legStyle: 'plinth' }, // DALRIPA: two fixed, three adjustable.
  'ikea-10619685': { shelves: 4, openBack: true, legStyle: 'square', hasLowerShelf: true }, // FRÖSKELÅS, cross-braced frame
  'ikea-40466544': { cols: 2, rows: 4, shelves: 3, openBack: false, legStyle: 'plinth' }, // LANESUND: three shelf boards per bay.
  'ikea-80487832': { shelves: 4, openBack: false, legStyle: 'square', accentFinish: 'black-brown' }, // IDANÄS
  'ikea-90522038': { shelves: 2, openBack: false, legStyle: 'plinth' }, // Low, narrow BILLY

  // SÅGMÄSTARE has four trays including the top and bottom, on turned metal feet.
  'ikea-90570251': { shelves: 2, openBack: true, legStyle: 'tapered-round', hasLowerShelf: true, roundedTop: true },
  'ikea-79536174': { shelves: 4, openBack: true, legStyle: 'casters', topFinish: 'white' }, // MITTZON: four display-shelf attachments.
  'ikea-40586259': { shelves: 0, openBack: true, legStyle: 'casters', hasLowerShelf: true, topFinish: 'white' }, // BRÄNNBOLL: top and lower deck.

  'ikea-59528368': { cols: 2, shelves: 5, doors: 4, doorStyle: 'framed-glass', hasGlass: true, openBack: false, handleStyle: 'knob', legStyle: 'plinth' }, // BILLY / OXBERG
  'ikea-10661797': { shelves: 2, doors: 1, doorStyle: 'framed-glass', hasGlass: true, openBack: false, handleStyle: 'knob', legStyle: 'square', roundedTop: true }, // FABRIKÖR
  'ikea-30450138': { shelves: 2, doors: 2, doorStyle: 'framed-glass', hasGlass: true, openBack: false, handleStyle: 'bar', legStyle: 'square' }, // RUDSTA
  'ikea-50342082': { shelves: 5, doors: 2, doorStyle: 'framed-glass', hasGlass: true, openBack: false, handleStyle: 'bar', legStyle: 'square' }, // REGISSÖR
  'ikea-40529264': { shelves: 3, doors: 2, doorStyle: 'framed-glass', hasGlass: true, openBack: false, handleStyle: 'knob', legStyle: 'plinth', accentFinish: 'white' }, // HAVSTA
};
