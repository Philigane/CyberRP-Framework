#!/usr/bin/env node
// Node 22 ESM; deliberately uses only built-in modules.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const paths = {
  dump: new URL('tools/item-icons/.out/items.json', root),
  admin: new URL('resources/cyberrp/shared/admin-catalog.json', root),
  inventory: new URL('resources/cyberrp/shared/inventory-catalog.json', root),
};
const categoryOrder = [
  'melee', 'blades', 'handguns', 'smgs', 'rifles', 'shotguns', 'snipers', 'heavy',
  'grenades', 'consumables', 'headwear', 'eyewear', 'jackets', 'shirts', 'legwear',
  'footwear', 'outfits', 'implants', 'mods', 'crafting', 'junk', 'misc',
];
const weaponTypes = new Map([
  ...['Knife', 'ShortBlade', 'Machete', 'Katana', 'LongBlade', 'Sword', 'Chainsword', 'Axe'].map(t => [`Wea_${t}`, 'blades']),
  ...['Hammer', 'OneHandedClub', 'TwoHandedClub', 'Fists'].map(t => [`Wea_${t}`, 'melee']),
  ...['Handgun', 'Revolver'].map(t => [`Wea_${t}`, 'handguns']),
  ['Wea_SubmachineGun', 'smgs'], ['Wea_Rifle', 'rifles'], ['Wea_PrecisionRifle', 'rifles'],
  ['Wea_Shotgun', 'shotguns'], ['Wea_ShotgunDual', 'shotguns'], ['Wea_SniperRifle', 'snipers'],
  ['Wea_LightMachineGun', 'heavy'], ['Wea_HeavyMachineGun', 'heavy'],
]);
const clothing = new Map([
  ['HeadArmor', ['headwear', 'head']], ['FaceArmor', ['eyewear', 'face']],
  ['ChestArmor', ['jackets', 'outer_chest']], ['InnerChest', ['shirts', 'inner_chest']],
  ['LegArmor', ['legwear', 'legs']], ['Feet', ['footwear', 'feet']], ['Outfit', ['outfits', 'outfit']],
]);
const clothingAreas = new Map([...clothing.values()]);
const forbiddenTags = new Set(['IgnoreInventory', 'DummyPart', 'HideInUI', 'Left_Hand', 'Left_Hand_Retrofix']);
const forbiddenId = /^Items\.(debug|dummy|deprecated|replacer|npc_|cpo_|base_|w_|ma_temp_)|_(test|debug|dummy|npc|temp)(_|$)|_Left_Hand\d*(_|$)|Test$/i;
const normalize = value => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
const typeOf = item => (item.itemType ?? '').replace(/^ItemType\./, '');
const clothingCategory = item => clothing.get((item?.equipArea ?? '').replace(/^EquipmentArea\./, ''))?.[0] ?? null;

function categoryOf(item) {
  const type = typeOf(item);
  if (item.record === 'WeaponItem') {
    if (normalize(item.name) === 'Fists') return null;
    return type.startsWith('Cyb_') ? 'implants' : weaponTypes.get(type) ?? null;
  }
  if (['Grenade', 'Gadget'].includes(item.record) || type === 'Gad_Grenade') return 'grenades';
  if (item.record === 'ConsumableItem' || type.startsWith('Con_')) return 'consumables';
  if (item.record === 'Clothing') return clothingCategory(item);
  if (type === 'Cyberware' || type.startsWith('Cyb_')) return 'implants';
  if (type === 'Prt_Fragment') return null;
  if (type.startsWith('Prt_')) return 'mods';
  if (type === 'Gen_CraftingMaterial') return 'crafting';
  if (['Gen_Junk', 'Gen_Jewellery', 'Gen_Tarot'].includes(type)) return 'junk';
  if (['Gen_Misc', 'Gen_Readable'].includes(type)) return 'misc';
  return null;
}

function eligible(item) {
  const category = categoryOf(item);
  const tags = Array.isArray(item.tags) ? item.tags : [];
  return normalize(item.name) !== '' && !['ItemRecipe', 'UIGlamdocCustomizationItem'].includes(item.record)
    && !tags.some(tag => forbiddenTags.has(tag)) && !forbiddenId.test(item.id) && category !== null
    && (!tags.includes('HideInBackpackUI') || category === 'implants' || typeOf(item) === 'Gen_CraftingMaterial');
}

function expectedDefinition(category) {
  if (categoryOrder.slice(0, 8).includes(category)) return { category: 'weapon', weight: 3, stackable: false, maxStack: 1 };
  if (['grenades', 'consumables'].includes(category)) return { category: 'consumable', weight: 0.2, stackable: true, maxStack: 20 };
  if (clothingAreas.has(category)) return { category: 'clothing', weight: 1, stackable: false, maxStack: 1, area: clothingAreas.get(category) };
  if (category === 'crafting') return { category: 'misc', weight: 0.05, stackable: true, maxStack: 999 };
  if (category === 'junk') return { category: 'misc', weight: 0.5, stackable: true, maxStack: 99 };
  return null;
}

// Find a top-level JSON property's value span without reformatting any other property.
// The input is parsed first, so this scanner only needs to handle valid JSON.
function propertySpan(text, property) {
  const skip = i => { while (/\s/.test(text[i] ?? '') && i < text.length) i++; return i; };
  function end(start) {
    let quoted = false;
    let depth = 0;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '\\') i++;
        else if (ch === '"') { quoted = false; if (depth === 0) return i + 1; }
      } else if (ch === '"') quoted = true;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') { if (depth === 0) return i; if (--depth === 0) return i + 1; }
      else if (depth === 0 && (ch === ',' || /\s/.test(ch))) return i;
    }
    return text.length;
  }
  let i = skip(text.indexOf('{') + 1);
  while (text[i] !== '}') {
    const keyEnd = end(i);
    const key = JSON.parse(text.slice(i, keyEnd));
    const start = skip(skip(keyEnd) + 1);
    const finish = end(start);
    if (key === property) return [start, finish];
    i = skip(finish);
    if (text[i] === ',') i = skip(i + 1);
  }
  throw new Error(`Missing JSON property: ${property}`);
}

async function main() {
  const [dumpText, adminText, inventoryText] = await Promise.all(Object.values(paths).map(path => readFile(path, 'utf8')));
  const parse = text => JSON.parse(text.replace(/^\uFEFF/, ''));
  const dump = parse(dumpText);
  const admin = parse(adminText);
  const inventory = parse(inventoryText);
  if (!Array.isArray(dump) || !Array.isArray(admin.items) || !Array.isArray(inventory.rules)
      || !inventory.items || typeof inventory.items !== 'object' || Array.isArray(inventory.items)) {
    throw new Error('Expected an item dump array, admin.items array, and inventory.rules array / items object.');
  }
  const warnings = [];
  const records = new Map();
  for (const item of dump) {
    if (!item || typeof item.id !== 'string' || !item.id.startsWith('Items.') || item.id.length === 6) throw new Error('Dump contains an invalid Items.* id.');
    if (records.has(item.id)) throw new Error(`Duplicate dump id: ${item.id}`);
    records.set(item.id, item);
  }
  const existingIds = new Set();
  for (const item of admin.items) {
    if (!item || typeof item.id !== 'string' || !item.id || item.id.startsWith('Items.')) throw new Error('Existing admin ids must omit Items.');
    if (existingIds.has(item.id)) throw new Error(`Duplicate existing admin id: ${item.id}`);
    existingIds.add(item.id);
  }
  const candidates = new Map([...records].filter(([, item]) => eligible(item)));
  // Existing entries also count as selected bases, but are never removed as twins.
  const selectedIds = new Set([...candidates.keys(), ...[...existingIds].map(id => `Items.${id}`)]);
  const selected = [];
  for (const [fullId, record] of candidates) {
    const id = fullId.slice(6);
    if (existingIds.has(id)) continue;
    const base = fullId.replace(/_(Retrofix|Crafting)$/, '');
    if (base !== fullId && selectedIds.has(base)) continue;
    selected.push({ id, name: normalize(record.name), ...(normalize(record.nameFr) ? { nameFr: normalize(record.nameFr) } : {}), category: categoryOf(record) });
  }
  for (const old of admin.items) {
    const record = records.get(`Items.${old.id}`);
    let category = record ? categoryOf(record) : null;
    if (!category && old.category === 'weapons' && record) category = weaponTypes.get(typeOf(record)) ?? null;
    if (!category && old.category === 'clothes' && record) category = clothingCategory(record);
    if (!category) category = categoryOrder.includes(old.category) ? old.category : 'misc';
    if (category === 'misc' && ['weapons', 'clothes'].includes(old.category)) warnings.push(`${old.id}: cannot classify legacy ${old.category}; retained as misc.`);
    const name = normalize(record?.name) || normalize(old.name) || old.id;
    if (!normalize(record?.name)) warnings.push(`${old.id}: English game name unavailable; retained existing name (or id).`);
    const nameFr = normalize(record ? record.nameFr : old.nameFr);
    selected.push({ id: old.id, name, ...(nameFr ? { nameFr } : {}), category, ...(Object.hasOwn(old, 'image') ? { image: old.image } : {}) });
  }
  const isCraftable = id => /^(?:Craftable_|Proficiency_Craftable_)/.test(id);
  const nameKey = name => normalize(name).toLocaleLowerCase('en');
  const ordinaryNames = new Set(
    selected.filter(item => !isCraftable(item.id)).map(item => nameKey(item.name)),
  );
  for (let i = selected.length - 1; i >= 0; i--) {
    const item = selected[i];
    if (!existingIds.has(item.id) && isCraftable(item.id)
        && ordinaryNames.has(nameKey(item.name))) {
      selected.splice(i, 1);
    }
  }

  const names = new Map();
  for (const item of selected) {
    const key = nameKey(item.name);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(item);
  }
  for (const group of names.values()) {
    if (group.length < 2) continue;
    // Also separate attached rarity labels: AdvancedXCommon -> AdvancedX, Common.
    const tokens = group.map(item => item.id.split('_').flatMap(token => {
      const match = token.match(/^(.+?)(Uncommon|Common|Rare|Epic|Legendary)$/);
      return match ? [match[1], match[2]] : [token];
    }));
    const common = new Set(tokens[0].filter(token =>
      tokens.every(parts => parts.includes(token))));
    let suffixes = tokens.map(parts =>
      parts.filter(token => token && token !== 'Preset' && !common.has(token))
        .join(' ') || 'Default');
    // Recheck after fallback: a full id could collide with another short suffix.
    while (true) {
      const counts = new Map();
      for (const suffix of suffixes) {
        counts.set(suffix, (counts.get(suffix) ?? 0) + 1);
      }
      const next = suffixes.map((suffix, index) =>
        counts.get(suffix) > 1 ? group[index].id : suffix);
      if (next.every((suffix, index) => suffix === suffixes[index])) break;
      suffixes = next;
    }
    for (const [index, item] of group.entries()) {
      item.name += ` · ${suffixes[index]}`;
      if (item.nameFr !== undefined) item.nameFr += ` · ${suffixes[index]}`;
    }
  }
  selected.sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category)
    || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));

  const rules = [...inventory.rules].sort((a, b) => b.prefix.length - a.prefix.length);
  // Weight is intentionally excluded from comparisons. No server config is needed:
  // the defaultItemWeight value cannot affect whether an override is required.
  function resolve(id, defaultItemWeight) {
    return { category: 'misc', weight: defaultItemWeight, stackable: false, maxStack: 1,
      ...rules.find(rule => id.startsWith(rule.prefix)),
      ...(Object.hasOwn(inventory.items, id) ? inventory.items[id] : {}), id };
  }
  const additions = new Map();
  for (const item of selected) {
    const expected = expectedDefinition(item.category);
    if (!expected) continue;
    const id = `Items.${item.id}`;
    const actual = resolve(id);
    const differences = ['category', 'area', 'stackable', 'maxStack'].filter(key => actual[key] !== expected[key]);
    if (!differences.length) continue;
    if (Object.hasOwn(inventory.items, id)) {
      warnings.push(`${id}: existing inventory entry disagrees (${differences.map(key => `${key}: ${JSON.stringify(actual[key])} -> ${JSON.stringify(expected[key])}`).join(', ')}); left unchanged.`);
    } else {
      additions.set(id, expected);
      if (actual.area !== undefined && expected.area === undefined) warnings.push(`${id}: matching rule supplies area ${JSON.stringify(actual.area)}; expected override has no area and cannot remove that inherited field.`);
    }
  }
  const eol = adminText.includes('\r\n') ? '\r\n' : '\n';
  const itemsJson = selected.length ? `[${eol}${selected.map(item => `    ${JSON.stringify(item)}`).join(`,${eol}`)}${eol}  ]` : '[]';
  const [start, finish] = propertySpan(adminText, 'items');
  const nextAdmin = adminText.slice(0, start) + itemsJson + adminText.slice(finish);
  const inventoryEol = inventoryText.includes('\r\n') ? '\r\n' : '\n';
  let nextInventory = inventoryText;
  if (additions.size) {
    const [itemsStart, itemsEnd] = propertySpan(inventoryText, 'items');
    const close = itemsEnd - 1;
    let insertion = close;
    while (insertion > itemsStart + 1 && /\s/.test(inventoryText[insertion - 1])) {
      insertion--;
    }
    const lines = [...additions]
      .sort(([a], [b]) => a.localeCompare(b, 'en'))
      .map(([id, expected]) => `    ${JSON.stringify(id)}: ${JSON.stringify(expected)}`)
      .join(`,${inventoryEol}`);
    const comma = Object.keys(inventory.items).length ? ',' : '';
    const trailing = inventoryText.slice(insertion, close);
    const closingWhitespace = trailing.includes('\n')
      ? trailing : `${inventoryEol}  `;
    nextInventory = inventoryText.slice(0, insertion)
      + comma + inventoryEol + lines + closingWhitespace
      + inventoryText.slice(close);
  }
  if (nextAdmin !== adminText) await writeFile(paths.admin, nextAdmin, 'utf8');
  if (additions.size && nextInventory !== inventoryText) await writeFile(paths.inventory, nextInventory, 'utf8');

  console.log('Admin catalog counts:');
  for (const category of categoryOrder) console.log(`  ${category}: ${selected.filter(item => item.category === category).length}`);
  console.log(`Total: ${selected.length}`);
  console.log(`Inventory overrides added: ${additions.size}`);
  console.log(`Warnings (${warnings.length}):`);
  if (!warnings.length) console.log('  (none)');
  for (const warning of warnings) console.warn(`  - ${warning}`);
}

main().catch(error => {
  console.error(`build-admin-catalog: ${error.message}`);
  process.exitCode = 1;
});
