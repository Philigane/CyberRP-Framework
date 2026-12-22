import catalogue from './inventory-catalog.json';
const items: Record<string, { category?: string; [key: string]: unknown }> = catalogue.items;
const rules = [...catalogue.rules].sort((a, b) => b.prefix.length - a.prefix.length);

export function consumableKind(item: string): 'eat' | 'drink' | undefined {
  const category = items[item]?.category ?? rules.find(rule => item.startsWith(rule.prefix))?.category;
  if (category !== 'consumable') return;
  // Prefix rules cover FoodBurger etc. Named and quality variants are explicit catalogue entries.
  if (item.startsWith('Items.Food') || /Food\d*$/.test(item)) return 'eat';
  if (/^Items\.(Drink|Alcohol)/.test(item) || /(Drink|Alcohol)\d*$/.test(item)) return 'drink';
}
