import type { ParametricVisualRecipe } from '../../types/furniture';

export const STORAGE_B_RECIPES: Record<string, ParametricVisualRecipe> = {
  // EKET wall combination: two double-door units and two stacked open cubes at the right.
  'ikea-99572180': {
    cols: 5, rows: 2, doors: 4, drawers: 0, doorStyle: 'solid', handleStyle: 'none',
    topFinish: 'walnut', openBack: false,
  },
  // BAGGEBO: a drawer above the open shelves, and a single door under the right cubby.
  'ikea-00553618': {
    cols: 2, doors: 1, drawers: 1, doorStyle: 'solid', handleStyle: 'knob',
    legStyle: 'square', topFinish: 'white',
  },
  // LILLBERGET has a continuous finger lip along the top of each drawer front.
  'ikea-90562835': {
    cols: 2, rows: 3, drawers: 6, doors: 0, handleStyle: 'bevel', legStyle: 'plinth',
  },
  // TROTTEN: open display bay above the lockable double-door compartment.
  'ikea-90474773': {
    doors: 2, drawers: 0, doorStyle: 'solid', handleStyle: 'bar', legStyle: 'square',
    topFinish: 'white', accentFinish: 'white',
  },
  // FJÄLLBO's three see-through fronts are expanded steel mesh; louver gives an open metal face.
  'ikea-30339293': {
    doors: 3, drawers: 0, shelves: 1, doorStyle: 'louver', handleStyle: 'knob',
    hasGlass: false, openBack: true, legStyle: 'square', topFinish: 'pine', accentFinish: 'charcoal',
  },
  // JUTTERSBO: three round trays, a raised carrying handle and locking wheels.
  'ikea-00623720': {
    shelves: 3, doors: 0, drawers: 0, openBack: true, legStyle: 'casters',
    roundedTop: true, topFinish: 'sage', accentFinish: 'sage', handleStyle: 'bar',
  },
  // IDANÄS: two bifold assemblies. Count the four separately visible leaves and knobs.
  'ikea-40458836': {
    doors: 4, drawers: 0, doorStyle: 'solid', handleStyle: 'knob', legStyle: 'square',
    topFinish: 'white',
  },
  // EKET wall units have a suspension rail, no base and no projecting handle.
  'ikea-99590377': {
    doors: 1, drawers: 0, shelves: 1, doorStyle: 'solid', handleStyle: 'none', topFinish: 'white',
  },
  // HAVSTA's two drawers and adjustable shelf sit behind its overlapping panel doors.
  'ikea-20529236': {
    doors: 2, drawers: 2, shelves: 1, doorStyle: 'sliding', handleStyle: 'knob',
    legStyle: 'plinth', topFinish: 'white',
  },
  // BAGARUDDEN: four wide drawers beside four narrower ones, each with a short finger notch.
  'ikea-90601040': {
    cols: 2, rows: 4, drawers: 8, doors: 0, handleStyle: 'cutout', legStyle: 'plinth',
  },
  // IVAR white steel version: vented doors and a small central lock, no external pulls.
  'ikea-80385503': {
    doors: 2, drawers: 0, shelves: 1, doorStyle: 'solid', handleStyle: 'none',
    legStyle: 'plinth', topFinish: 'white',
  },
  // SPIKSMED TV bench: three open cable bays above three sliding fronts.
  'ikea-10565507': {
    cols: 3, doors: 3, drawers: 0, doorStyle: 'sliding', handleStyle: 'cutout',
    legStyle: 'plinth', topFinish: 'warm-grey',
  },
  // RÅDMANSÖ: one wide sliding door; the exposed half has an adjustable shelf and four drawers.
  'ikea-70593828': {
    doors: 1, drawers: 4, shelves: 1, doorStyle: 'sliding', handleStyle: 'knob',
    legStyle: 'square', topFinish: 'walnut', accentFinish: 'black-brown',
  },
  // EKET lilac wall cube: one clear pane with two clip hinges and a small metal knob.
  'ikea-89602130': {
    doors: 1, drawers: 0, shelves: 0, doorStyle: 'framed-glass', hasGlass: true,
    handleStyle: 'knob', openBack: false,
  },
  // LANESUND: two shallow inner drawers are visible through four metal-framed glass doors.
  'ikea-70466547': {
    doors: 4, drawers: 2, shelves: 2, doorStyle: 'framed-glass', hasGlass: true,
    handleStyle: 'bar', legStyle: 'plinth', topFinish: 'walnut', accentFinish: 'charcoal',
  },
  // KLEPPSTAD: paired white doors with small matching knobs just below the top edge.
  'ikea-90508914': {
    doors: 2, drawers: 0, doorStyle: 'solid', handleStyle: 'knob', legStyle: 'plinth',
    topFinish: 'white', accentFinish: 'white',
  },
  // LENNART's mesh baskets pull out by the front rim. Wheels are fitted to the rear frame.
  'ikea-10326178': {
    cols: 1, rows: 3, drawers: 3, doors: 0, handleStyle: 'none', openBack: true,
    legStyle: 'casters', topFinish: 'white', accentFinish: 'white',
  },
  // TONSTAD: matching solid oak knobs on the two flush oak-veneer doors.
  'ikea-60489238': {
    doors: 2, drawers: 0, doorStyle: 'solid', handleStyle: 'knob', legStyle: 'plinth',
    topFinish: 'oak', accentFinish: 'oak',
  },
  // BOASTAD: two smoked glass leaves at the left, then two pairs of folding oak leaves.
  // A single doorStyle applies to the whole cabinet; the four oak leaves dominate the front.
  'ikea-80507057': {
    doors: 6, drawers: 0, doorStyle: 'solid', hasGlass: true, handleStyle: 'knob',
    legStyle: 'square', topFinish: 'charcoal', accentFinish: 'oak', hasCableTray: true,
  },
  // SUNDVIK: two fielded doors above a single full-width drawer.
  'ikea-20368832': {
    doors: 2, drawers: 1, shelves: 1, doorStyle: 'solid', handleStyle: 'knob',
    legStyle: 'square', topFinish: 'white',
  },
  // EKET: two equal push-open drawers in a suspended walnut-effect cube.
  'ikea-69581176': {
    cols: 1, rows: 2, drawers: 2, doors: 0, handleStyle: 'none', topFinish: 'walnut',
  },
  // SPIKSMED sideboard: two drawers, an open mail slot and two overlapping doors below.
  'ikea-40565520': {
    cols: 2, doors: 2, drawers: 2, doorStyle: 'sliding', handleStyle: 'cutout',
    legStyle: 'plinth', topFinish: 'warm-grey',
  },
};
