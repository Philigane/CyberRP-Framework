import { localizedText } from '../i18n/localized-schema';
import { z } from 'zod';
import { CHIP_ITEM } from '../../../shared/vehicles';

import type { ItemDef } from '@cyberrp/sdk/types';
export type { ItemCategory, ItemDef } from '@cyberrp/sdk/types';
const definition = z.object({
  id: z.string().min(1),
  category: z.enum(['weapon', 'clothing', 'consumable', 'ammo', 'money', 'misc']),
  weight: z.number().finite().nonnegative(),
  stackable: z.boolean(),
  maxStack: z.number().int().positive().max(0xffffffff),
  uniqueBy: z.string().min(1).optional(),
  area: z.string().optional(),
  description: localizedText(600).optional(),
  labels: localizedText(200).optional(),
  owner: z.string().optional(),
});
const catalogSchema = z.object({
  rules: z.array(definition.omit({ id: true, owner: true, labels: true }).extend({ prefix: z.string().min(1) })),
  items: z.record(z.string(), definition.partial()),
});
export interface Catalog { get(id: string): ItemDef }

export function createCatalog(json: unknown, cfg: { defaultItemWeight: number; moneyWeightPerUnit: number }) {
  const data = catalogSchema.parse(json);
  const rules = [...data.rules].sort((a, b) => b.prefix.length - a.prefix.length);
  const registered = new Map<string, ItemDef>();
  for (const weight of [cfg.defaultItemWeight, cfg.moneyWeightPerUnit]) {
    if (!Number.isFinite(weight) || weight < 0) throw new Error('Invalid catalog weight');
  }
  return {
    get(id: string): ItemDef {
      const custom = registered.get(id);
      if (custom) return structuredClone(custom);
      if (id === 'cash' || id === 'dirty_cash') return {
        id, category: 'money', weight: cfg.moneyWeightPerUnit, stackable: true, maxStack: 1e9,
        labels: id === 'cash' ? { fr: 'Liquide', en: 'Cash' } : { fr: 'Argent sale', en: 'Dirty cash' },
      };
      if (id === CHIP_ITEM) return {
        id, category: 'misc', weight: 0.05, stackable: false, maxStack: 1, uniqueBy: 'plate',
        labels: { fr: 'Puce · {plate}', en: 'Chip · {plate}' },
      };
      const rule = rules.find((r) => id.startsWith(r.prefix));
      return definition.parse({ category: 'misc', weight: cfg.defaultItemWeight, stackable: false, maxStack: 1,
        ...rule, ...(Object.hasOwn(data.items, id) ? data.items[id] : {}), id });
    },
    define(def: ItemDef, owner: string): void {
      if (!owner || owner.includes(':') || def.id.startsWith('Items.') ||
          !def.id.startsWith(owner + ':') || def.id.length === owner.length + 1) {
        throw new Error('Item id must use its owner prefix');
      }
      registered.set(def.id, definition.parse({ ...def, owner }));
    },
    unregisterOwner(owner: string): void {
      for (const [id, def] of registered) if (def.owner === owner) registered.delete(id);
    },
  };
}
