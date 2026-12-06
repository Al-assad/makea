import type { ParametricVisualRecipe } from '../../types/furniture';

export const CHAIRS_STOOLS_RECIPES: Record<string, ParametricVisualRecipe> = {
  // Low stools inherit the backless stool silhouette. The bar-stool variant adds a foot ring.
  // RUDSTORP: round screw-adjusted seat over a black, outward-swept base.
  'ikea-80610101': { legStyle: 'splayed-round', roundedTop: true, topFinish: 'charcoal', accentFinish: 'charcoal' },
  // STEGESUND: bamboo rails, open ends and a slatted lower tier.
  'ikea-50632265': { chairStyle: 'bench-shoe', legStyle: 'square', hasLowerShelf: true, topFinish: 'bamboo', accentFinish: 'bamboo' },
  // RAGGBERG: pine end panels continue below the solid shoe shelf.
  'ikea-80611129': { chairStyle: 'bench-shoe', legStyle: 'square', hasLowerShelf: true, topFinish: 'pine', accentFinish: 'pine' },
  // MUSKAN: both slatted tiers and all four posts are painted white.
  'ikea-50562465': { chairStyle: 'bench-shoe', legStyle: 'square', hasLowerShelf: true, topFinish: 'white', accentFinish: 'white' },
  // STOREDAMM: slatted acacia seat, square legs and low stretchers with open space between them.
  'ikea-00576163': { chairStyle: 'bench-shoe', legStyle: 'square', hasLowerShelf: false, hasApron: true, topFinish: 'oak', accentFinish: 'oak' },
  // GULTARP: upholstered charcoal disc and slim black tubular legs.
  'ikea-30605282': { legStyle: 'tapered-round', roundedTop: true, topFinish: 'charcoal', accentFinish: 'charcoal' },
  // TRÄNNÖ: rounded-square pine seat on a white frame.
  'ikea-10610086': { legStyle: 'square', roundedTop: false, topFinish: 'pine', accentFinish: 'white' },
  // IBBARBO: beige sheet-metal stool with broad bent legs and a finger hole in the disc.
  'ikea-30570174': { legStyle: 'square', roundedTop: true, handleStyle: 'cutout', topFinish: 'warm-grey', accentFinish: 'warm-grey' },
  // JUTEBODA: triangular woven seat and thin white metal legs.
  'ikea-80557071': { legStyle: 'tapered-round', roundedTop: false, topFinish: 'bamboo', accentFinish: 'white' },
  // DOMSTEN: pine disc over bent lilac tubes. Warm grey approximates the pastel coating.
  'ikea-00560435': { legStyle: 'tapered-round', roundedTop: true, topFinish: 'pine', accentFinish: 'warm-grey' },
  // IKEA PS 2026: circular birch foot and seat, central height adjuster with a blue strap.
  'ikea-00617960': { legStyle: 'pedestal', roundedTop: true, topFinish: 'birch', accentFinish: 'ikea-blue' },

  // ISMANTORP: pale metal loop arms and an oval upholstered back.
  'ikea-00598216': { chairStyle: 'armchair-lounge', legStyle: 'tapered-round', roundedTop: true, topFinish: 'linen', accentFinish: 'warm-grey' },
  // GRÖNSTA: one-piece white scoop shell over natural wood legs.
  'ikea-90637242': { chairStyle: 'dining-solid', legStyle: 'splayed-round', roundedTop: true, topFinish: 'white', accentFinish: 'oak' },
  // HÖGVED: birch spindle back, splayed legs and low cross braces.
  'ikea-20607007': { chairStyle: 'dining-slat', legStyle: 'splayed-round', openBack: true, topFinish: 'birch', accentFinish: 'birch' },
  // LILLEHEM: box-shaped dark-grey upholstery lifted on narrow metal legs.
  'ikea-89470304': { chairStyle: 'armchair-lounge', legStyle: 'tapered-round', topFinish: 'charcoal', accentFinish: 'black-brown' },
  // LYCKAN: yellow birch-veneer cantilever chair. Bamboo is the nearest warm yellow tone.
  'ikea-40569226': { chairStyle: 'dining-solid', legStyle: 'sled-metal', openBack: true, topFinish: 'bamboo', accentFinish: 'bamboo' },
  // VITTSKÄR: high dark woven back with integrated sides and four straight legs.
  'ikea-00575168': { chairStyle: 'armchair-lounge', legStyle: 'square', topFinish: 'charcoal', accentFinish: 'charcoal' },
  // BALTSAR: smoke-tinted shell and black seat over four splayed legs.
  'ikea-30532139': { chairStyle: 'dining-solid', legStyle: 'splayed-round', roundedTop: true, topFinish: 'charcoal', accentFinish: 'black-brown' },
  // LOBERGET / MALSKÄR: white cutout shell and rolling base with a separate dark-grey seat pad.
  'ikea-79445452': { chairStyle: 'swivel-office', legStyle: 'casters', roundedTop: true, openBack: true, topFinish: 'white', accentFinish: 'charcoal' },
  // VISINGSÖ: slim green metal arms wrap around a separate, open-bottom back panel.
  'ikea-40575543': { chairStyle: 'dining-solid', legStyle: 'tapered-round', roundedTop: true, openBack: true, topFinish: 'sage', accentFinish: 'sage' },
  // STOCKHOLM 2025: dark wood loop back, open center and woven seat.
  'ikea-20590945': { chairStyle: 'dining-slat', legStyle: 'tapered-round', openBack: true, topFinish: 'walnut', accentFinish: 'black-brown' },
  // FJÄLLBERGET 604.062.76: oak-veneer arms/back, beige seat and a fixed four-star swivel pedestal.
  'ikea-60406276': { chairStyle: 'swivel-office', legStyle: 'pedestal', roundedTop: true, topFinish: 'oak', accentFinish: 'linen' },
  // MÅRENÄS: upright upholstered dining armchair with narrow dark legs.
  'ikea-69516082': { chairStyle: 'dining-solid', legStyle: 'square', topFinish: 'charcoal', accentFinish: 'black-brown' },
  // BUSLÄTT: pine seat with white legs and a single high horizontal back rail.
  'ikea-70601140': { chairStyle: 'dining-slat', legStyle: 'tapered-round', openBack: true, topFinish: 'pine', accentFinish: 'white' },
  // LÅNGFJÄLL: continuous beige upholstered shell and white rolling base.
  'ikea-89252481': { chairStyle: 'swivel-office', legStyle: 'casters', roundedTop: true, topFinish: 'linen', accentFinish: 'white' },
  // ÖRFJÄLL: separate dark-blue back and seat pads on a white rolling frame.
  'ikea-49501109': { chairStyle: 'swivel-office', legStyle: 'casters', roundedTop: true, openBack: true, topFinish: 'ikea-blue', accentFinish: 'white' },
  // VIMLE: square upholstered arms, loose cushions and short dark feet.
  'ikea-39476836': { chairStyle: 'armchair-lounge', legStyle: 'square', topFinish: 'charcoal', accentFinish: 'black-brown' },
};
