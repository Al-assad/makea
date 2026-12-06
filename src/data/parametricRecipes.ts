import type { ParametricVisualRecipe } from '../types/furniture';
import { CHAIRS_STOOLS_RECIPES } from './recipes/chairsStools';
import { TABLES_A_RECIPES } from './recipes/tablesA';
import { TABLES_B_RECIPES } from './recipes/tablesB';
import { DESKS_RECIPES } from './recipes/desks';
import { SHELVES_RECIPES } from './recipes/shelves';
import { STORAGE_A_RECIPES } from './recipes/storageA';
import { STORAGE_B_RECIPES } from './recipes/storageB';

/** Fine-grained per-item IKEA visual recipes merged from all 7 category shards (151 models). */
export const PARAMETRIC_RECIPES: Record<string, ParametricVisualRecipe> = {
  ...CHAIRS_STOOLS_RECIPES,
  ...TABLES_A_RECIPES,
  ...TABLES_B_RECIPES,
  ...DESKS_RECIPES,
  ...SHELVES_RECIPES,
  ...STORAGE_A_RECIPES,
  ...STORAGE_B_RECIPES,
};
