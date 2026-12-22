import type { BodySex } from './body-sex';
import recipes from './puppet-outfits.json';

type OutfitRecipe = (typeof recipes)[keyof typeof recipes];
const catalog: Record<string, OutfitRecipe> = recipes;

export function hasFittingRecipe(record: string): boolean {
  return Object.hasOwn(catalog, record);
}

/** Every garment record that has a fitting recipe, i.e. every garment the wardrobe can offer. */
export function fittingRecords(): string[] {
  return Object.keys(catalog);
}

export function fittingParts(record: string, sex: BodySex) {
  if (!hasFittingRecipe(record)) throw new Error('Missing puppet fitting recipe for ' + record);
  return catalog[record]![sex];
}
