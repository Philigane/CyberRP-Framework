import type { MpClient } from '@cybermp/client-types';
import type { BodySex } from './body-sex';
import { componentsOf, kindOf, type AnyComponent } from './puppet-components';
import { fittingParts, fittingRecords, hasFittingRecipe } from './puppet-wardrobe';
import { isUnknownTdbid } from './worn-records';
import { WORLD_SETTLE_MS } from './world-ready';

const slots = ['Head', 'Eyes', 'Face'] as const;

export function installHeadSync(
  mp: MpClient,
  ready: () => boolean,
  paused: () => boolean,
  bodySex: () => BodySex | undefined,
  log: (message: string) => void,
) {
  const g = mp.game;
  const cache = new Map<string, AnyComponent[]>();
  const active = new Set<string>();
  let records: Map<string, string> | undefined;
  let owner: string | undefined;
  let since: number | undefined;

  function recordOf(id: Parameters<typeof g.gameItemID.GetTDBID>[0]) {
    const key = String(g.gameItemID.GetTDBID(id));
    if (isUnknownTdbid(key)) return;
    if (hasFittingRecipe(key)) return key;
    if (key.startsWith('Items.')) return;
    // Some builds expose a hashed TDBID instead of the catalog spelling.
    if (!records) {
      records = new Map();
      for (const record of fittingRecords()) {
        const value = String(g.gameItemID.GetTDBID(g.gameItemID.FromTDBID(record)));
        if (!isUnknownTdbid(value)) records.set(value, record);
      }
    }
    return records.get(key);
  }

  function eyeSex(player: AnyComponent): BodySex | undefined {
    for (const component of componentsOf(player)) {
      if (kindOf(component) !== 'morph') continue;
      const hash = String(g.redResourceReferenceScriptToken.GetHash(component.morphResource));
      if (hash === '8931201215813019710') return 'female';
      if (hash === '4860715988973362382') return 'male';
    }
    return undefined;
  }

  function hide(key: string) {
    for (const part of cache.get(key) ?? []) {
      try { part.Toggle(false); }
      catch (error) { log('HEADSYNC hide ' + String(error)); }
    }
    active.delete(key);
  }

  function sync() {
    if (!ready()) { since = undefined; return; }
    const player = g.GetPlayerObject();
    if (!player) { since = undefined; return; }
    const id = String(player.GetEntityID().hash);
    if (id !== owner) {
      cache.clear();
      active.clear();
      owner = id;
      since = undefined;
    }
    if (paused()) {
      active.forEach(hide);
      return;
    }
    since ??= Date.now();
    if (Date.now() - since < WORLD_SETTLE_MS) return;
    const sex = bodySex() ?? eyeSex(player);
    if (!sex) return;
    const transactions = g.ScriptGameInstance.GetTransactionSystem();
    const wanted = new Map<string, { record: string; slot: string }>();
    for (const slot of slots) {
      const item = transactions.GetItemInSlot(player, 'AttachmentSlots.' + slot);
      const record = item && recordOf(item.GetItemID());
      if (record) wanted.set(sex + '/' + record, { record, slot });
    }
    for (const key of active) if (!wanted.has(key)) hide(key);
    const fresh: AnyComponent[] = [];
    for (const [key, { record, slot }] of wanted) {
      if (active.has(key)) continue;
      const existing = cache.get(key);
      if (existing) {
        for (const component of existing) component.Toggle(true);
      } else {
        const tokens = g.redResourceReferenceScriptToken;
        const parts = fittingParts(record, sex).map((part, index) => {
          const morph = part.kind === 'morph';
          const component: AnyComponent = morph
            ? new g.entMorphTargetSkinnedMeshComponent() : new g.entSkinnedMeshComponent();
          component.name = 'cyberrp_head_' + slot + '_' + index;
          component.meshAppearance = part.variant;
          component.chunkMask = BigInt(part.mask);
          component[morph ? 'morphResource' : 'mesh'] = BigInt(String(tokens.GetHash(tokens.FromString(part.resource))));
          component.skinning = Object.assign(new (g as AnyComponent).entSkinningBinding(), { bindName: part.bind });
          component.parentTransform = Object.assign(new g.entHardTransformBinding(), { bindName: 'root' });
          return component;
        });
        cache.set(key, parts);
        fresh.push(...parts);
      }
      active.add(key);
      log('HEADSYNC ' + slot + ' ' + record);
    }
    if (fresh.length) {
      const local: AnyComponent = player;
      for (const component of fresh) local.AddComponent(component);
      local.ReassembleWithComponents(fresh);
    }
  }

  const timer = setInterval(() => {
    try { sync(); }
    catch (error) { log('HEADSYNC ' + String(error)); }
  }, 500);
  mp.events.on('resourceStop', () => {
    clearInterval(timer);
    active.forEach(hide);
    cache.clear();
  });
}
