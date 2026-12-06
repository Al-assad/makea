import type { FurnitureModelDefinition, IkeaCatalogItem } from '../types/furniture';
import { bekvamModel } from './bekvam';
import { billyModel } from './billy';
import { fjallboModel } from './fjallbo';
import { raskogModel } from './raskog';
import { createParametricFurnitureModel, fitExplodeTravel } from './parametricFactory';

/** Eagerly loaded bespoke models used on the LandingHero showcase (zero initial flicker). */
export const EAGER_BESPOKE_MODELS: FurnitureModelDefinition[] = [
  bekvamModel,
  billyModel,
  fjallboModel,
  raskogModel,
].map(fitExplodeTravel);

/**
 * Lazy-loaded bespoke IKEA 3D models (code-split into separate Rollup chunks).
 * Adding future Wave 3+ bespoke models here keeps the initial bundle slim.
 */
const rawLoaders: Record<string, () => Promise<FurnitureModelDefinition>> = {
  alex: () => import('./alex').then((m) => m.alexModel),
  baggebo: () => import('./baggebo').then((m) => m.baggeboModel),
  besta: () => import('./besta').then((m) => m.bestaModel),
  brimnes: () => import('./brimnes').then((m) => m.brimnesModel),
  dalfred: () => import('./dalfred').then((m) => m.dalfredModel),
  eket: () => import('./eket').then((m) => m.eketModel),
  fredde: () => import('./fredde').then((m) => m.freddeModel),
  frosta: () => import('./frosta').then((m) => m.frostaModel),
  gladom: () => import('./gladom').then((m) => m.gladomModel),
  hemnes: () => import('./hemnes').then((m) => m.hemnesModel),
  'ikea-00267607': () => import('./brusali').then((m) => m.brusaliModel),
  'ikea-00534333': () => import('./frosvi').then((m) => m.frosviModel),
  'ikea-00588793': () => import('./markus').then((m) => m.markusModel),
  'ikea-00595755': () => import('./basingenSingle').then((m) => m.basingenSingleModel),
  'ikea-00600709': () => import('./haddarp').then((m) => m.haddarpModel),
  'ikea-00618375': () => import('./bursjon').then((m) => m.bursjonModel),
  'ikea-09331901': () => import('./eldbergetSet').then((m) => m.eldbergetSetModel),
  'ikea-10160861': () => import('./tjusig').then((m) => m.tjusigModel),
  'ikea-10339331': () => import('./vuku').then((m) => m.vukuModel),
  'ikea-10497580': () => import('./frotorp').then((m) => m.frotorpModel),
  'ikea-10503449': () => import('./smorkull').then((m) => m.smorkullModel),
  'ikea-10530264': () => import('./stall').then((m) => m.stallModel),
  'ikea-10535544': () => import('./herrakra').then((m) => m.herrakraModel),
  'ikea-10595934': () => import('./glostadOttoman').then((m) => m.glostadOttomanModel),
  'ikea-10613909': () => import('./vesken').then((m) => m.veskenModel),
  'ikea-19621453': () => import('./ekenasetSet').then((m) => m.ekenasetSetModel),
  'ikea-20419983': () => import('./alefjall').then((m) => m.alefjallModel),
  'ikea-29612679': () => import('./fagerbacken').then((m) => m.fagerbackenModel),
  'ikea-30184050': () => import('./marius').then((m) => m.mariusModel),
  'ikea-30397315': () => import('./trones').then((m) => m.tronesModel),
  'ikea-30595754': () => import('./basingenStep').then((m) => m.basingenStepModel),
  'ikea-30609949': () => import('./gullaberg').then((m) => m.gullabergModel),
  'ikea-40158135': () => import('./alseda').then((m) => m.alsedaModel),
  'ikea-40359997': () => import('./odger').then((m) => m.odgerModel),
  'ikea-40419265': () => import('./skogsta').then((m) => m.skogstaModel),
  'ikea-40500350': () => import('./utespelare').then((m) => m.utespelareModel),
  'ikea-40538956': () => import('./hattefjall').then((m) => m.hattefjallModel),
  'ikea-50492203': () => import('./flintan').then((m) => m.flintanModel),
  'ikea-50523327': () => import('./persbol').then((m) => m.persbolModel),
  'ikea-50574430': () => import('./bolmen').then((m) => m.bolmenModel),
  'ikea-59575128': () => import('./haugaSet').then((m) => m.haugaSetModel),
  'ikea-60595743': () => import('./loshult').then((m) => m.loshultModel),
  'ikea-70350938': () => import('./teodores').then((m) => m.teodoresModel),
  'ikea-70570407': () => import('./gundeStool').then((m) => m.gundeStoolModel),
  'ikea-79642103': () => import('./vihalsSet').then((m) => m.vihalsSetModel),
  'ikea-80217798': () => import('./gunde').then((m) => m.gundeModel),
  'ikea-80334759': () => import('./mackapar').then((m) => m.mackaparModel),
  'ikea-80494540': () => import('./jarvfjallet').then((m) => m.jarvfjalletModel),
  'ikea-80576319': () => import('./knarrevik').then((m) => m.knarrevikModel),
  'ikea-80579761': () => import('./billyFoldDesk').then((m) => m.billyFoldDeskModel),
  'ikea-80585998': () => import('./haugaFoldTable').then((m) => m.haugaFoldTableModel),
  'ikea-80586144': () => import('./nipasen').then((m) => m.nipasenModel),
  'ikea-89621534': () => import('./tarnoSet').then((m) => m.tarnoSetModel),
  'ikea-89629224': () => import('./sandsbergMariusSet').then((m) => m.sandsbergMariusSetModel),
  'ikea-89640434': () => import('./bergmund').then((m) => m.bergmundModel),
  'ikea-90251452': () => import('./ikeaPs').then((m) => m.ikeaPsModel),
  'ikea-90353021': () => import('./hol').then((m) => m.holModel),
  'ikea-90365793': () => import('./norberg').then((m) => m.norbergModel),
  'ikea-90430864': () => import('./ronninge').then((m) => m.ronningeModel),
  'ikea-90503474': () => import('./gronfjall').then((m) => m.gronfjallModel),
  'ikea-90529469': () => import('./pinntorp').then((m) => m.pinntorpModel),
  'ikea-90530222': () => import('./bissa').then((m) => m.bissaModel),
  'ikea-90581914': () => import('./sotenas').then((m) => m.sotenasModel),
  'ikea-90591319': () => import('./forsiktig').then((m) => m.forsiktigModel),
  'ikea-90613905': () => import('./hornavan').then((m) => m.hornavanModel),
  'ikea-90623725': () => import('./nissafors').then((m) => m.nissaforsModel),
  'ikea-99417194': () => import('./mittbackDesk').then((m) => m.mittbackDeskModel),
  'ikea-99564774': () => import('./gundeSet').then((m) => m.gundeSetModel),
  'ikea-99573373': () => import('./sundsoSet').then((m) => m.sundsoSetModel),
  'ikea-99584404': () => import('./nammaroSet').then((m) => m.nammaroSetModel),
  'ikea-99622217': () => import('./soderhamn').then((m) => m.soderhamnModel),
  'ikea-99627842': () => import('./froskelasSet').then((m) => m.froskelasSetModel),
  'ikea-99628653': () => import('./ektorp').then((m) => m.ektorpModel),
  ingatorp: () => import('./ingatorp').then((m) => m.ingatorpModel),
  ivar: () => import('./ivar').then((m) => m.ivarModel),
  kallax: () => import('./kallax').then((m) => m.kallaxModel),
  kyrre: () => import('./kyrre').then((m) => m.kyrreModel),
  lack: () => import('./lack').then((m) => m.lackModel),
  'lack-coffee': () => import('./lackCoffee').then((m) => m.lackCoffeeModel),
  'lagkapten-adils': () => import('./lagkaptenAdils').then((m) => m.lagkaptenAdilsModel),
  lerberg: () => import('./lerberg').then((m) => m.lerbergModel),
  lisabo: () => import('./lisabo').then((m) => m.lisaboModel),
  lixhult: () => import('./lixhult').then((m) => m.lixhultModel),
  malm: () => import('./malm').then((m) => m.malmModel),
  micke: () => import('./micke').then((m) => m.mickeModel),
  mittzon: () => import('./mittzon').then((m) => m.mittzonModel),
  norden: () => import('./norden').then((m) => m.nordenModel),
  pax: () => import('./pax').then((m) => m.paxModel),
  poang: () => import('./poang').then((m) => m.poangModel),
  strandmon: () => import('./strandmon').then((m) => m.strandmonModel),
  tobias: () => import('./tobias').then((m) => m.tobiasModel),
  trofast: () => import('./trofast').then((m) => m.trofastModel),
  trotten: () => import('./trotten').then((m) => m.trottenModel),
  vittsjo: () => import('./vittsjo').then((m) => m.vittsjoModel),
  'vittsjo-nesting': () => import('./vittsjoNesting').then((m) => m.vittsjoNestingModel),
  // ── 沙发系列（16 款手工旗舰） ──
  friheten: () => import('./friheten').then((m) => m.buildFriheten()),
  klippan: () => import('./klippan').then((m) => m.buildKlippan()),
  kivik: () => import('./kivik').then((m) => m.buildKivik()),
  soderhamn: () => import('./soderhamnSofa').then((m) => m.buildSoderhamn()),
  landskrona: () => import('./landskrona').then((m) => m.buildLandskrona()),
  'ektorp-sofa': () => import('./ektorpSofa').then((m) => m.buildEktorpSofa()),
  'vimle-sofa': () => import('./vimleSofa').then((m) => m.buildVimleSofa()),
  parup: () => import('./parup').then((m) => m.buildParup()),
  linanas: () => import('./linanas').then((m) => m.buildLinanas()),
  'glostad-sofa': () => import('./glostadSofa').then((m) => m.buildGlostadSofa()),
  holmsund: () => import('./holmsund').then((m) => m.buildHolmsund()),
  nyhamn: () => import('./nyhamn').then((m) => m.buildNyhamn()),
  hammarn: () => import('./hammarn').then((m) => m.buildHammarn()),
  askeby: () => import('./askeby').then((m) => m.buildAskeby()),
  'stockholm-sofa': () => import('./stockholmSofa').then((m) => m.buildStockholmSofa()),
  jattebo: () => import('./jattebo').then((m) => m.buildJattebo()),
};

export const BESPOKE_MODEL_LOADERS: Record<string, () => Promise<FurnitureModelDefinition>> =
  Object.fromEntries(Object.entries(rawLoaders).map(([id, load]) => [id, () => load().then(fitExplodeTravel)]));

/** Ordered list of all handcrafted bespoke model IDs (eager + lazy). */
export const ALL_BESPOKE_IDS: readonly string[] = [
  'bekvam',
  'lack',
  'eket',
  'kallax',
  'billy',
  'alex',
  'poang',
  'ivar',
  'fjallbo',
  'lerberg',
  'vittsjo',
  'malm',
  'besta',
  'trofast',
  'raskog',
  'hemnes',
  'pax',
  'micke',
  'fredde',
  'gladom',
  'norden',
  'strandmon',
  'frosta',
  'kyrre',
  'dalfred',
  'lixhult',
  'brimnes',
  'baggebo',
  'lack-coffee',
  'lisabo',
  'ingatorp',
  'vittsjo-nesting',
  'lagkapten-adils',
  'trotten',
  'mittzon',
  'tobias',
  'ikea-30184050',
  'ikea-80576319',
  'ikea-90353021',
  'ikea-00588793',
  'ikea-90581914',
  'ikea-80217798',
  'ikea-20419983',
  'ikea-90251452',
  'ikea-10613909',
  'ikea-00267607',
  'ikea-40500350',
  'ikea-99417194',
  'ikea-40419265',
  'ikea-10497580',
  'ikea-10160861',
  'ikea-59575128',
  'ikea-89629224',
  'ikea-99573373',
  'ikea-89621534',
  'ikea-99584404',
  'ikea-79642103',
  'ikea-30595754',
  'ikea-90591319',
  'ikea-00618375',
  'ikea-80586144',
  'ikea-10339331',
  'ikea-30397315',
  'ikea-90365793',
  'ikea-90529469',
  'ikea-99627842',
  'ikea-40158135',
  'ikea-19621453',
  'ikea-70570407',
  'ikea-99628653',
  'ikea-99622217',
  'ikea-80494540',
  'ikea-99564774',
  'ikea-00534333',
  'ikea-30609949',
  'ikea-80579761',
  'ikea-80585998',
  'ikea-00595755',
  'ikea-50492203',
  'ikea-40538956',
  'ikea-90503474',
  'ikea-50574430',
  'ikea-10595934',
  'ikea-00600709',
  'ikea-10530264',
  'ikea-90530222',
  'ikea-80334759',
  'ikea-90623725',
  'ikea-90613905',
  'ikea-60595743',
  'ikea-40359997',
  'ikea-70350938',
  'ikea-90430864',
  'ikea-89640434',
  'ikea-10535544',
  'ikea-50523327',
  'ikea-10503449',
  'ikea-09331901',
  'ikea-29612679',
  'friheten',
  'klippan',
  'kivik',
  'soderhamn',
  'landskrona',
  'ektorp-sofa',
  'vimle-sofa',
  'parup',
  'linanas',
  'glostad-sofa',
  'holmsund',
  'nyhamn',
  'hammarn',
  'askeby',
  'stockholm-sofa',
  'jattebo',
];

/** Eager flagship models available synchronously at boot. */
export const FURNITURE_MODELS: FurnitureModelDefinition[] = [...EAGER_BESPOKE_MODELS];

/** Live cache of loaded bespoke models (seeded with eager models, populated on demand). */
export const FURNITURE_MODEL_MAP: Record<string, FurnitureModelDefinition> = Object.fromEntries(
  EAGER_BESPOKE_MODELS.map((model) => [model.meta.id, model]),
);

export const DEFAULT_FURNITURE_ID = 'bekvam';

const parametricModels = new Map<string, FurnitureModelDefinition>();
const inflightBespokeLoads = new Map<string, Promise<FurnitureModelDefinition>>();

export function isBespokeModelId(id: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id) ||
    Object.prototype.hasOwnProperty.call(BESPOKE_MODEL_LOADERS, id)
  );
}

export function isKnownFurnitureId(id: string, catalog: IkeaCatalogItem[]): boolean {
  if (isBespokeModelId(id)) return true;
  return catalog.some((entry) => entry.id === id || entry.playableModelId === id);
}

/**
 * Synchronously resolves a model: returns the bespoke model if already loaded,
 * otherwise builds & caches the parametric model immediately.
 */
export function resolveFurnitureModel(item: IkeaCatalogItem): FurnitureModelDefinition {
  const bespokeId = item.playableModelId ?? item.id;
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, bespokeId)) {
    return FURNITURE_MODEL_MAP[bespokeId];
  }
  const cached = parametricModels.get(item.id);
  if (cached) return cached;
  const model = createParametricFurnitureModel(item);
  parametricModels.set(item.id, model);
  return model;
}

/**
 * Synchronously gets a model by ID (returns loaded bespoke model or parametric model).
 */
export function getFurnitureModelById(id: string, catalog: IkeaCatalogItem[]): FurnitureModelDefinition | null {
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id)) return FURNITURE_MODEL_MAP[id];
  const item = catalog.find((entry) => entry.id === id) ?? catalog.find((entry) => entry.playableModelId === id);
  return item ? resolveFurnitureModel(item) : null;
}

/**
 * Returns the model synchronously ONLY if no lazy bespoke chunk is pending.
 * Returns `null` when a lazy bespoke chunk needs to be fetched via `loadFurnitureModelById`.
 */
export function getLoadedFurnitureModelById(id: string, catalog: IkeaCatalogItem[]): FurnitureModelDefinition | null {
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id)) return FURNITURE_MODEL_MAP[id];
  if (Object.prototype.hasOwnProperty.call(BESPOKE_MODEL_LOADERS, id)) return null;
  const item = catalog.find((entry) => entry.id === id) ?? catalog.find((entry) => entry.playableModelId === id);
  if (!item) return null;
  const bespokeId = item.playableModelId ?? item.id;
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, bespokeId)) return FURNITURE_MODEL_MAP[bespokeId];
  if (Object.prototype.hasOwnProperty.call(BESPOKE_MODEL_LOADERS, bespokeId)) return null;
  return resolveFurnitureModel(item);
}

function loadBespokeChunk(bespokeId: string): Promise<FurnitureModelDefinition> {
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, bespokeId)) {
    return Promise.resolve(FURNITURE_MODEL_MAP[bespokeId]);
  }
  const existing = inflightBespokeLoads.get(bespokeId);
  if (existing) return existing;

  const loader = BESPOKE_MODEL_LOADERS[bespokeId];
  const promise = loader()
    .then((model) => {
      FURNITURE_MODEL_MAP[bespokeId] = model;
      inflightBespokeLoads.delete(bespokeId);
      return model;
    })
    .catch((err) => {
      inflightBespokeLoads.delete(bespokeId);
      throw err;
    });
  inflightBespokeLoads.set(bespokeId, promise);
  return promise;
}

/**
 * Asynchronously loads a catalog item's model (lazy-loading bespoke chunks on demand,
 * or resolving parametric models synchronously with zero network overhead).
 */
export async function loadFurnitureModel(item: IkeaCatalogItem): Promise<FurnitureModelDefinition> {
  const bespokeId = item.playableModelId ?? item.id;
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, bespokeId)) {
    return FURNITURE_MODEL_MAP[bespokeId];
  }
  if (Object.prototype.hasOwnProperty.call(BESPOKE_MODEL_LOADERS, bespokeId)) {
    return loadBespokeChunk(bespokeId);
  }
  return resolveFurnitureModel(item);
}

/**
 * Asynchronously loads any furniture model by ID (bespoke lazy chunk or parametric).
 */
export async function loadFurnitureModelById(
  id: string,
  catalog: IkeaCatalogItem[],
): Promise<FurnitureModelDefinition | null> {
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id)) {
    return FURNITURE_MODEL_MAP[id];
  }
  if (Object.prototype.hasOwnProperty.call(BESPOKE_MODEL_LOADERS, id)) {
    return loadBespokeChunk(id);
  }
  const item = catalog.find((entry) => entry.id === id) ?? catalog.find((entry) => entry.playableModelId === id);
  if (!item) return null;
  return loadFurnitureModel(item);
}

/**
 * Lightweight metadata stubs for all bespoke models so the workbench quick-switcher
 * lists every flagship model without eagerly downloading all bespoke chunks.
 */
export function getFlagshipSwitcherModels(catalog: IkeaCatalogItem[]): FurnitureModelDefinition[] {
  const catalogByKey = new Map<string, IkeaCatalogItem>();
  for (const entry of catalog) {
    catalogByKey.set(entry.id, entry);
    if (entry.playableModelId) catalogByKey.set(entry.playableModelId, entry);
  }
  return ALL_BESPOKE_IDS.flatMap((id) => {
    if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id)) {
      return [FURNITURE_MODEL_MAP[id]];
    }
    const item = catalogByKey.get(id);
    if (!item) return [];
    const stub: FurnitureModelDefinition = {
      meta: {
        id,
        series: item.series,
        cnName: item.cnName,
        subtitle: item.categoryLabel,
        articleNumber: item.articleNumber,
        category: item.category,
        categoryLabel: item.categoryLabel,
        dimensions: item.dimensions,
        materialSummary: item.material,
        difficulty: item.difficulty,
        estimatedMinutes: item.estimatedMinutes,
        partCount: 0,
        hardwareCount: 0,
        tagline: item.summary,
        swatchHex: item.swatchHex,
        ikeaUrl: item.ikeaCnUrl,
        floorRingRadius: 0.5,
        defaultCameraPos: [1, 1, 1],
        defaultCameraTarget: [0, 0.3, 0],
        heroCameraPos: [1, 1, 1],
        heroCameraTarget: [0, 0.3, 0],
      },
      parts: [],
      steps: [],
      buildTasks: [],
      buildParts: () => new Map(),
    };
    return [stub];
  });
}
