export const categories = ['sport', 'street', 'offroad', 'bikes', 'utility', 'service'];
const clean = value => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
const shortId = id => id.replace(/^Vehicle\./, '');
const typeOf = record => clean(record.type).replace(/^Vehicle\./, '').toLowerCase();
const forbidden = /(?:^|[_.\\/])(?:av\d*|train\d*|tank|panzer|trailer|mech|drone|test\d*|debug|dummy|quest|broken|destroyed|decoration|deco|[ms]?q\d+|sq\d+)(?:[_.\\/]|$)/i;

export function isDrivable(record) {
  return ['car', 'bike', 'motorcycle'].includes(typeOf(record))
    && Boolean(clean(record.entityTemplate))
    && !/^(?:Vehicle\.)?(?:cs_|e3\d+_|ma_|mws_|sts_|ow_|[a-z]{3}_\d+_|vm_\d+_)/i.test(record.id)
    && !forbidden.test(record.id) && !forbidden.test(record.entityTemplate)
    && !(record.tags ?? []).some(tag => forbidden.test(tag));
}

/** Phantom Liberty content: its models load only on games with the expansion installed. */
export const isExpansion = record => /^ep1[\\/]/i.test(clean(record.entityTemplate));

export function categoryOf(record) {
  const traits = [record.id, record.vehicleClass, record.entityTemplate, record.affiliation, record.manufacturer, ...(record.tags ?? [])].join(' ').toLowerCase();
  if (/police|ncpd|medical|ambulance|trauma|security|militech|maxtac/.test(traits)) return 'service';
  if (['bike', 'motorcycle'].includes(typeOf(record))) return 'bikes';
  if (/utility|truck|van(?:_|\b)|kaukaz|mahir_supron|mahir_suport|villefort_columbus/.test(traits)) return 'utility';
  if (/offroad|off_road|nomad|wasteland/.test(traits)) return 'offroad';
  if (/sport|hypercar|supercar/.test(traits)) return 'sport';
  return 'street';
}

export function buildVehicles(records, current, exclusions) {
  const retained = new Set(current.map(v => v.id));
  const excluded = new Set(exclusions.map(shortId));
  const selected = current.map(v => ({ ...v }));
  const seen = new Set();
  for (const record of records) {
    if (!/^Vehicle\.[\w.-]+$/.test(record.id)) throw new Error(`Invalid vehicle id: ${record.id}`);
    const id = shortId(record.id);
    if (seen.has(id)) throw new Error(`Duplicate vehicle id: ${id}`);
    seen.add(id);
    if (retained.has(id) || excluded.has(id) || !isDrivable(record)) continue;
    const nameFr = clean(record.displayNameFr);
    selected.push({ id, name: clean(record.displayNameEn) || id.replace(/_/g, ' '),
      ...(nameFr ? { nameFr } : {}), appearance: clean(record.appearance), category: categoryOf(record), ...(isExpansion(record) ? { dlc: true } : {}),
      ...(record.icon ? { image: record.icon } : {}) });
  }
  const groups = new Map();
  for (const vehicle of selected) {
    const key = vehicle.name.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(vehicle);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const tokens = group.map(v => v.id.split('_'));
    const common = new Set(tokens[0].filter(t => tokens.every(parts => parts.includes(t))));
    const suffixes = tokens.map(parts => parts.filter(t => t && !common.has(t)).join(' ') || 'default');
    for (const [i, vehicle] of group.entries()) {
      if (retained.has(vehicle.id)) continue;
      const suffix = suffixes.filter(s => s === suffixes[i]).length > 1 ? vehicle.id : suffixes[i];
      vehicle.name += ` (${suffix})`;
      if (vehicle.nameFr) vehicle.nameFr += ` (${suffix})`;
    }
  }
  return selected.sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category)
    || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));
}
