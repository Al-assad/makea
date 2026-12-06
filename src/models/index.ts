import type { FurnitureModelDefinition, IkeaCatalogItem } from '../types/furniture';
import { alexModel } from './alex';
import { bekvamModel } from './bekvam';
import { bestaModel } from './besta';
import { billyModel } from './billy';
import { eketModel } from './eket';
import { fjallboModel } from './fjallbo';
import { ivarModel } from './ivar';
import { kallaxModel } from './kallax';
import { lackModel } from './lack';
import { lerbergModel } from './lerberg';
import { malmModel } from './malm';
import { poangModel } from './poang';
import { raskogModel } from './raskog';
import { trofastModel } from './trofast';
import { vittsjoModel } from './vittsjo';
import { createParametricFurnitureModel } from './parametricFactory';

/** All individually handcrafted bespoke IKEA 3D models (15 total) */
export const FURNITURE_MODELS: FurnitureModelDefinition[] = [
  bekvamModel,
  lackModel,
  eketModel,
  kallaxModel,
  billyModel,
  alexModel,
  poangModel,
  ivarModel,
  fjallboModel,
  lerbergModel,
  vittsjoModel,
  malmModel,
  bestaModel,
  trofastModel,
  raskogModel,
];

export const FURNITURE_MODEL_MAP: Record<string, FurnitureModelDefinition> = Object.fromEntries(
  FURNITURE_MODELS.map((model) => [model.meta.id, model]),
);

export const DEFAULT_FURNITURE_ID = 'bekvam';

const parametricModels = new Map<string, FurnitureModelDefinition>();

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

export function getFurnitureModelById(id: string, catalog: IkeaCatalogItem[]): FurnitureModelDefinition | null {
  if (Object.prototype.hasOwnProperty.call(FURNITURE_MODEL_MAP, id)) return FURNITURE_MODEL_MAP[id];
  const item = catalog.find((entry) => entry.id === id) ?? catalog.find((entry) => entry.playableModelId === id);
  return item ? resolveFurnitureModel(item) : null;
}
