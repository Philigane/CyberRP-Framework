import type { gamedataCharacter_Record, gameObject } from '@cybermp/client-types/game';
import { createVisualCatalog, visualParts } from './puppet-catalog';
import { previewPrivacy } from './preview-privacy';
import bodies from './puppet-bodies.json';
import { mp } from './mp';
import { readBodySex } from './body';
import type { BodySex } from './body-sex';
import {
  componentsOf,
  copyOf,
  entityOf,
  hashOf,
  kindOf,
  morphTargetsOf,
  nameOf,
  pathOf,
  type AnyComponent,
} from './puppet-components';
import { createGameWorldReady } from './world-ready';
import { createWardrobeCamera } from './wardrobe-camera';

const clinic = { x: -1546.726, y: 1227.393, z: 11.52, yaw: 0 };
type SceneLocation = typeof clinic;
const sameLocation = (a: SceneLocation, b: SceneLocation) =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.yaw === b.yaw;
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
export function regions(sex: BodySex): Record<string, string[]> {
  return bodies[sex].regions;
}

function teleport(
  position: { x: number; y: number; z: number },
  yaw: number,
  subject = mp.game.GetPlayerObject(),
) {
  const target = Object.assign(new mp.game.Vector4(), {
    x: position.x,
    y: position.y,
    z: position.z,
    w: 1,
  });
  const angles = Object.assign(new mp.game.EulerAngles(), {
    roll: 0,
    pitch: 0,
    yaw,
  });
  mp.game.ScriptGameInstance.GetTeleportationFacility().Teleport(
    subject,
    target,
    angles,
  );
}

type Part = (typeof bodies.male.components)[number];
type OutfitGarment = { record: string; parts: readonly Part[] };

function meshKey(component: AnyComponent, kind: 'morph' | 'mesh') {
  const hash = hashOf(kind === 'morph' ? component.morphResource : component.mesh);
  if (!hash || hash === '0') return undefined;
  return [kind, hash, String(component.meshAppearance), String(component.chunkMask)].join(':');
}
// The standalone body mesh has eight chunks. Player equipment can hide
// chunks (including the feet) and that mask is not suitable for the preview.
const bodyMesh = (path: string) =>
  /t0_000_p[wm]a_base__full\.(mesh|morphtarget)$/i.test(path);
const armMesh = (path: string) =>
  /[\\]arms_hq[\\]a0_000_p[wm]a_base_hq__[lr]\.mesh$/i.test(path);

const eyeSlots = ['eyes_color', 'eyelash_color'] as const;
type EyeSlot = (typeof eyeSlots)[number];
export const isEyeSlot = (name: string): name is EyeSlot =>
  name === 'eyes_color' || name === 'eyelash_color';
const eyeMesh = (path: string) =>
  /he[b]?_000_p[wm]a__.*\.morphtarget$/i.test(path);
function eyePart(sex: BodySex, slot: EyeSlot, index: number): Part | undefined {
  const id = createVisualCatalog(sex).resolve(slot, index, new Map())?.[0];
  if (id === undefined) return;
  const [kind, resource, variant, mask, bind] = visualParts[id]!;
  if (kind && resource && variant && mask && bind) {
    // The male mesh has three chunks, the female four. Chunk 0 is
    // eyelashes on both. The vanilla lash mask also includes female chunk 3.
    const eyeMask = sex === 'male' ? '6' : '14';
    return {
      kind,
      name: 'cyberrp_' + slot,
      resource,
      variant,
      mask: slot === 'eyelash_color' ? '1' : eyeMask,
      bind,
    };
  }
}

// The CCO censored layer only has a "default" mesh appearance on disk.
// Use player-rig underwear with real material variants for the preview.
function previewUnderwear(part: Part, sex: BodySex): Part {
  if (
    !/i0_000_p[wm]a_base_full_censored\.mesh$/i.test(part.resource) ||
    part.variant === 'default'
  )
    return part;
  const folder =
    sex === 'male' ? 'l1_049_shorts__boxers' : 'l1_047_shorts__panties';
  const file =
    sex === 'male'
      ? 'l1_049_pma_shorts__boxers.mesh'
      : 'l1_047_pwa_shorts__panties.mesh';
  const maleColors: Record<string, string> = {
    black: 'black',
    blue: 'aqua',
    grey: 'black_white',
    pink: 'red',
  };
  const variant = sex === 'male' ? maleColors[part.variant] : part.variant;
  if (!variant) return part;
  return {
    ...part,
    variant,
    resource: [
      'base',
      'characters',
      'garment',
      'player_equipment',
      'legs',
      folder,
      file,
    ].join(String.fromCharCode(92)),
  };
}

function fromPart(part: Part) {
  // This neutral NPC has no player garment system. Skin meshes are attached
  // as ordinary skinned components and keep their native rig and materials.
  const ctor =
    part.kind === 'morph'
      ? mp.game.entMorphTargetSkinnedMeshComponent
      : mp.game.entSkinnedMeshComponent;
  const component: AnyComponent = new ctor();
  component.name = part.name;
  component.meshAppearance = part.variant;
  component.chunkMask = bodyMesh(part.resource) ? 255n : BigInt(part.mask);
  component.skinning = Object.assign(
    new (mp.game as any).entSkinningBinding(),
    { bindName: part.bind },
  );
  const hash = mp.game.redResourceReferenceScriptToken.GetHash(
    mp.game.redResourceReferenceScriptToken.FromString(part.resource),
  );
  component[part.kind === 'morph' ? 'morphResource' : 'mesh'] = BigInt(
    String(hash),
  );
  return component;
}

type MorphSelection = Map<string, Map<string, number>>;

function setMorphRegion(
  ped: AnyComponent,
  selection: MorphSelection,
  region: string,
  target: string,
) {
  const previous = new Map(selection.get(region));
  for (const weight of morphTargetsOf(ped)) {
    if (weight.region === region && weight.weight !== 0)
      previous.set(weight.target, weight.weight);
  }
  const cleared: string[] = [];
  try {
    // These sliders select a single target. Overlapping targets distort the
    // face, especially when the previous target came from the initial clone.
    for (const old of previous.keys()) {
      if (old === target) continue;
      if (!ped.ApplyMorphTarget(old, region, 0))
        throw new Error('morph reset rejected: ' + old);
      cleared.push(old);
    }
    if (target !== 'None' && !ped.ApplyMorphTarget(target, region, 1)) {
      throw new Error('morph rejected: ' + target);
    }
    selection.set(region, new Map(target === 'None' ? [] : [[target, 1]]));
  } catch (error) {
    for (const old of cleared)
      ped.ApplyMorphTarget(old, region, previous.get(old)!);
    throw error;
  }
}

export function createClinicPuppet(
  log: (message: string, error?: unknown) => void,
  cover: (on: boolean) => void,
) {
  // Stock REDmod icon-generation records inherit the complete Crowd_NPC_Base
  // configuration. A newly allocated Character record only had two fields set.
  const models: Record<BodySex, { record: string; suffix: string }> = {
    male: { record: 'Character.Puppet_IconGeneration_Male', suffix: 'ma' },
    female: { record: 'Character.Puppet_IconGeneration_Female', suffix: 'wa' },
  };
  function verifyModel(sex: BodySex) {
    const model = models[sex];
    const record = mp.game.TweakDB.getRecord<gamedataCharacter_Record>(
      model.record,
    );
    const template = [
      'base',
      'characters',
      'entities',
      'player',
      'icons_generation',
      'puppet_' + model.suffix + '.ent',
    ].join(String.fromCharCode(92));
    const expected = BigInt(mp.game.hashes.toResref(template));
    const actual =
      record &&
      BigInt(
        String(
          mp.game.redResourceReferenceScriptToken.GetHash(
            record.EntityTemplatePath(),
          ),
        ),
      );
    if (actual !== expected)
      throw new Error('Unexpected template for ' + model.record);
    return {
      record: BigInt(mp.game.hashes.toTweakdbid(model.record)),
      appearance: BigInt(
        mp.game.hashes.toCname('puppet_' + model.suffix + '_default'),
      ),
    };
  }
  let handle: number | undefined;
  const stagedHandles = new Set<number>();
  const lights = new Set<number>();
  const lightBase =
    'base' +
    String.fromCharCode(92) +
    ['gameplay', 'devices', 'lights', 'indestructible'].join(
      String.fromCharCode(92),
    );
  const lightProfiles = [
    [
      { side: -1.1, file: 'photomode_arealight.ent', power: 70000 },
      { side: 1.2, file: 'photomode_arealight.ent', power: 45500 },
    ],
    [{ side: -0.85, file: 'lch_spotlight_b_wall_bright.ent', power: 1600 }],
    [
      { side: -0.85, file: 'lch_spotlight_b_wall_yellow.ent', power: 5000 },
      { side: 0.85, file: 'lch_spotlight_b_wall_yellow.ent', power: 3200 },
    ],
  ];
  let lightStyle: number | undefined;
  let lightRevision = 0;
  let revision = 0;
  let scene = clinic;
  let puppetLocation: SceneLocation | undefined;
  const world = createGameWorldReady();
  function clearLights() {
    lightRevision++;
    for (const id of lights) mp.local.despawnObject(id);
    lights.clear();
  }
  async function illuminate(
    layout: { side: number; file: string; power: number },
    generation: number,
  ) {
    const photo = layout.file === 'photomode_arealight.ent';
    const path = photo
      ? ['base', 'entities', 'lights', layout.file].join(
          String.fromCharCode(92),
        )
      : lightBase + String.fromCharCode(92) + layout.file;
    const depth = photo && layout.side > 0 ? -0.8 : photo ? 1.2 : 1.1;
    const lamp = mp.local.spawnObject(
      BigInt(mp.game.hashes.toResref(path)),
      0,
      scene.x + layout.side,
      scene.y + depth,
      scene.z + (photo ? 1.7 : 1.55),
      0,
      0,
      (Math.atan2(layout.side, -depth) * 180) / Math.PI - (photo ? 0 : 90),
      false,
    );
    if (!lamp) throw new Error('clinic light spawn refused');
    lights.add(lamp);
    for (let i = 0; i < 50 && generation === lightRevision; i++) {
      const entity = entityOf(lamp);
      const component = entity?.FindComponentByName(
        photo ? 'PhotomodeLight4588' : 'Light',
      );
      if (photo && component) {
        component.SetRadius(5);
        component.SetTemperature(-1);
        component.SetColor(
          Object.assign(new mp.game.Color(), {
            Red: 255,
            Green: 245,
            Blue: 225,
            Alpha: 255,
          }),
        );
        component.SetIntensity(layout.power);
        component.Toggle(true);
        return;
      }
      if (component) {
        entity?.FindComponentByName('wall_lamp_c')?.Toggle(false);
        entity?.FindComponentByName('Collider8739')?.Toggle(false);
        if (layout.file === 'lch_spotlight_b_wall_bright.ent') {
          component.SetColor(
            Object.assign(new mp.game.Color(), {
              Red: 255,
              Green: 255,
              Blue: 255,
              Alpha: 255,
            }),
            0,
          );
        }
        component.SetIntensity(layout.power, 0);
        component.ToggleLight(true);
        const setting = component.GetCurrentSettings();
        log(
          'CyberRP clinic: ' +
            layout.file +
            ' RGB ' +
            setting.color.Red +
            '/' +
            setting.color.Green +
            '/' +
            setting.color.Blue +
            ', intensity ' +
            setting.intensity,
        );
        return;
      }
      await wait(100);
    }
    if (generation === lightRevision)
      throw new Error('clinic light not streamed');
  }
  function lighting(value: number) {
    if (
      !ped ||
      !Number.isInteger(value) ||
      !lightProfiles[value] ||
      (value === lightStyle && lights.size > 0)
    )
      return;
    clearLights();
    lightStyle = value;
    log('CyberRP clinic: applying light preset ' + value);
    for (const lamp of lightProfiles[value]) {
      void illuminate(lamp, lightRevision).catch((error) =>
        log('CyberRP clinic lighting', error),
      );
    }
  }

  let origin: { x: number; y: number; z: number; yaw: number } | undefined;
  let materials = new Map<string, Set<string>>();
  let ped: AnyComponent | null = null;
  let activeEyes = new Map<EyeSlot, AnyComponent>();
  let activeMorphs: MorphSelection = new Map();
  let fittedRecords: string[] = [];
  const camera = createWardrobeCamera(
    mp,
    log,
    () => {
      if (!ped) throw new Error('creation puppet unavailable');
      return ped as ReturnType<typeof mp.game.GetPlayer>;
    },
    (player, yaw) => {
      const controller = (
        player as unknown as AnyComponent
      ).GetAIControllerComponent();
      if (!controller) throw new Error('clinic puppet has no AI controller');
      const command = new mp.game.AITeleportCommand();
      command.position = player.GetWorldPosition();
      command.rotation = yaw;
      command.doNavTest = false;
      if (!controller.SendCommand(command))
        log('CyberRP clinic: puppet turn refused');
    },
  );

  function clear() {
    revision++;
    cover(false);
    camera.deactivate();
    clearLights();
    lightStyle = undefined;
    for (const id of stagedHandles) mp.local.despawnPed(id);
    stagedHandles.clear();
    ped = null;
    activeEyes.clear();
    activeMorphs.clear();
    fittedRecords = [];
    if (handle !== undefined) mp.local.despawnPed(handle);
    handle = undefined;
    scene = clinic;
    puppetLocation = undefined;
  }

  return {
    async open(
      sex: BodySex,
      choices: ReadonlyMap<string, number> = new Map(),
      morphs: ReadonlyMap<string, string> = new Map(),
      location: SceneLocation = clinic,
      garments: readonly OutfitGarment[] = [],
    ) {
      const generation = ++revision;
      const first = handle === undefined;
      const relocating = !sameLocation(puppetLocation ?? scene, location);
      const covered = first || relocating;
      if (covered) cover(true);
      try {
        if (!origin) {
          const state = await world.wait();
          if (generation !== revision) return;
          if (!state.player) throw new Error('player not ready for clinic');
        }
        log('CyberRP clinic: world ready, checking puppet record for ' + sex);
        const model = verifyModel(sex);
        const player = mp.game.GetPlayer();
        const source = player as unknown as AnyComponent;
        const sourceSex = readBodySex();
        if (!sourceSex) throw new Error('V body is not ready');
        const sameBody = sourceSex === sex;
        const weights = morphTargetsOf(source);
        const catalog = createVisualCatalog(sex);
        const privacy = previewPrivacy(sex, choices, (path) =>
          hashOf(mp.game.redResourceReferenceScriptToken.FromString(path)),
        );
        const hiddenOnPreview = (component: AnyComponent, path: string, ref: unknown) =>
          sex === 'male' &&
          privacy.excludes(path, hashOf(ref), String(component.skinning?.bindName ?? ''));
        const replacementIds = new Set<number>();
        const replacedPaths = new Set<string>();
        const orderedChoices = [...privacy.view].sort(
          ([a], [b]) =>
            Number(catalog.isVariantRoot(a)) - Number(catalog.isVariantRoot(b)),
        );
        for (const [name, index] of orderedChoices) {
          // The parent already resolves its active child using the selected
          // variant. Applying an inactive or duplicate child as a top-level
          // recipe would replace unrelated geometry.
          if (isEyeSlot(name) || catalog.variantParent(name)) continue;
          const ids = catalog.resolve(name, index, privacy.view);
          if (!ids) continue;
          if (catalog.isVariantRoot(name)) {
            log(
              'CyberRP clinic: ' +
                name +
                ' #' +
                (index + 1) +
                ' resolves to ' +
                ids.map((id) => visualParts[id]![2]).join(', '),
            );
          }
          const family = catalog.family(name);
          for (const path of family) replacedPaths.add(path);
          for (const id of replacementIds) {
            if (family.has(visualParts[id]![1]!)) replacementIds.delete(id);
          }
          for (const id of ids) replacementIds.add(id);
        }
        materials = new Map();
        const remember = (path: string, variant: string) => {
          const variants = materials.get(path) ?? new Set<string>();
          variants.add(variant);
          materials.set(path, variants);
        };
        log('CyberRP clinic: capturing components and morphs');
        const liveComponents = sameBody ? componentsOf(source) : [];
        const eyeMaterials = new Map<string, Set<string>>();
        for (const c of liveComponents) {
          if (kindOf(c) !== 'morph') continue;
          const path = pathOf(c.morphResource);
          if (!eyeMesh(path) || c.isEnabled === false) continue;
          const variants = eyeMaterials.get(path) ?? new Set<string>();
          variants.add(String(c.meshAppearance));
          eyeMaterials.set(path, variants);
        }
        const copies = sameBody
          ? liveComponents.flatMap((component) => {
              const kind = kindOf(component);
              if (kind === 'other') return [];
              const ref = kind === 'morph' ? component.morphResource : component.mesh;
              const path = pathOf(ref);
              if (hiddenOnPreview(component, path, ref)) return [];
              const baseSkin = bodyMesh(path) || armMesh(path);
              const normalized = path
                .toLowerCase()
                .split(String.fromCharCode(92))
                .join('/');
              const equipment =
                normalized.includes('/garment/') ||
                normalized.includes('/player/pma/e3/');
              if (equipment && !baseSkin) return [];
              if (
                eyeMesh(path) ||
                replacedPaths.has(path) ||
                (!baseSkin && component.isEnabled === false)
              )
                return [];
              if (/fpp/i.test(nameOf(component)) || /fpp/i.test(path))
                return [];
              remember(path, String(component.meshAppearance));
              const copy = baseSkin
                ? fromPart({
                    kind,
                    name: nameOf(component),
                    resource: path,
                    variant: String(component.meshAppearance),
                    mask: String(component.chunkMask),
                    bind: component.skinning?.bindName || 'root',
                  })
                : copyOf(component, kind === 'garment' ? 'skinned' : kind);
              return copy ? [copy] : [];
            })
          : bodies[sex].components
              .filter(
                (part) =>
                  !eyeMesh(part.resource) &&
                  !replacedPaths.has(part.resource) &&
                  !privacy.excludes(part.resource),
              )
              .map((part) => {
                remember(part.resource, part.variant);
                return fromPart(part);
              });
        for (const id of replacementIds) {
          const [kind, resource, variant, mask, bind] = visualParts[id]!;
          remember(resource!, variant!);
          if (privacy.excludes(resource!, null, bind)) continue;
          const part = {
            kind: kind!,
            name: 'preview',
            resource: resource!,
            variant: variant!,
            mask: mask!,
            bind: bind!,
          };
          copies.push(fromPart(previewUnderwear(part, sex)));
        }
        const eyeIndices = new Map<number, EyeSlot>();
        for (const slot of eyeSlots) {
          const index =
            choices.get(slot) ??
            catalog.match(slot, eyeMaterials, choices) ??
            0;
          const part = eyePart(sex, slot, index) ?? eyePart(sex, slot, 0);
          if (!part) throw new Error('No eye asset for ' + slot);
          eyeIndices.set(copies.length, slot);
          remember(part.resource, part.variant);
          copies.push(fromPart(part));
        }
        if (sameBody) {
          for (const part of bodies[sex].components) {
            if (!(bodyMesh(part.resource) || armMesh(part.resource))) continue;
            if (materials.has(part.resource)) continue;
            const variant = [...materials.entries()]
              .find(([path]) => bodyMesh(path))?.[1]
              .values()
              .next().value;
            const skinTone =
              typeof variant === 'string'
                ? variant.match(/^\d{2}_[a-z]{2}_[a-z]+/i)?.[0]
                : undefined;
            const fallback = {
              ...part,
              variant: skinTone
                ? bodyMesh(part.resource)
                  ? skinTone + '_censored'
                  : skinTone
                : part.variant,
            };
            remember(fallback.resource, fallback.variant);
            copies.push(fromPart(fallback));
            log('CyberRP clinic: restored missing body mesh ' + fallback.name);
          }
        }
        if (!copies.length) throw new Error('no visual components to copy');
        const fittings = garments.map(({ record, parts }) => ({
          record,
          components: parts
            .filter((part) => !privacy.excludes(part.resource, null, part.bind))
            .map((part) => ({
              kind: part.kind === 'morph' ? 'morph' as const : 'mesh' as const,
              copy: fromPart(part),
            })),
        }));
        for (const garment of fittings) {
          for (const { copy } of garment.components) copies.push(copy);
        }
        if (!origin) {
          const p = player.GetWorldPosition();
          origin = { x: p.x, y: p.y, z: p.z, yaw: player.GetWorldYaw() };
        }
        if (first || relocating) {
          log('CyberRP clinic: entering preview scene');
          scene = location;
          if (relocating) {
            camera.deactivate();
            clearLights();
          }
          teleport({ ...location, x: location.x + 3 }, location.yaw);
          await wait(500);
          await world.wait();
          if (generation !== revision) return;
        }
        log('CyberRP clinic: spawning verified local puppet');
        const nextHandle = mp.local.spawnPed(
          model.record,
          model.appearance,
          location.x,
          location.y,
          location.z,
          camera.subjectHeading() ?? location.yaw,
          false,
        );
        log('CyberRP clinic: local spawn returned ' + nextHandle);
        if (!nextHandle) throw new Error('clinic puppet spawn refused');
        stagedHandles.add(nextHandle);
        try {
          let staged: AnyComponent | null = null;
          for (let poll = 0; poll < 120 && !staged; poll++) {
            await wait(first ? 100 : 40);
            if (generation !== revision) return;
            staged = entityOf(nextHandle);
          }
          if (!staged) throw new Error('clinic puppet not streamed');
          log('CyberRP clinic: local puppet streamed, assembling components');
          const manager = new (mp.game as any).entMorphTargetManagerComponent();
          manager.name = 'MorphTargetManager';
          const owned = new Set<string>();
          const eyes = new Map<EyeSlot, AnyComponent>();
          for (const [i, copy] of copies.entries()) {
            const slot = eyeIndices.get(i);
            const name = slot ? 'cyberrp_' + slot : 'cyberrp_preview_' + i;
            copy.name = name;
            owned.add(nameOf(copy));
            copy.isEnabled = false;
            staged.AddComponent(copy);
            if (slot) eyes.set(slot, copy);
          }
          staged.AddComponent(manager);
          staged.ReassembleWithComponents([...copies, manager]);
          log('CyberRP clinic: assembly returned');
          await wait(first ? 500 : 250);
          // New geometry and the morph manager may become usable on a later
          // tick. Keep the old puppet visible while the engine catches up.
          for (
            let attempt = 0;
            attempt < 5 && weights.length && !morphTargetsOf(staged).length;
            attempt++
          ) {
            if (generation !== revision) return;
            await wait(50);
          }
          if (generation !== revision || !staged) return;
          for (const c of componentsOf(staged)) {
            if (kindOf(c) !== 'other' || /ProxyMesh/i.test(nameOf(c)))
              c.Toggle(false);
          }
          let pending = sameBody
            ? weights
            : weights.flatMap((w) => {
                const index =
                  regions(sourceSex)[w.region]?.indexOf(w.target) ?? -1;
                const target = regions(sex)[w.region]?.[index];
                return target && target !== 'None' ? [{ ...w, target }] : [];
              });
          const expected = [...pending];
          for (const w of morphTargetsOf(staged)) {
            if (
              w.weight &&
              !expected.some(
                (e) => e.region === w.region && e.target === w.target,
              )
            )
              pending.push({ ...w, weight: 0 });
          }
          for (let retry = 0; pending.length && retry < 12; retry++) {
            pending = pending.filter(
              (w) => !staged!.ApplyMorphTarget(w.target, w.region, w.weight),
            );
            if (pending.length) await wait(150);
            if (generation !== revision) return;
          }
          if (pending.some((w) => w.weight !== 0))
            throw new Error('initial morph weights rejected');
          const actual = morphTargetsOf(staged);
          const mismatch = expected.filter(
            (e) =>
              Math.abs(
                e.weight -
                  (actual.find(
                    (a) => a.region === e.region && a.target === e.target,
                  )?.weight ?? 0),
              ) > 0.001,
          );
          log(
            'CyberRP clinic: morph weights read back, differences=' +
              mismatch.length +
              (mismatch.length
                ? ' (' +
                  mismatch.map((w) => w.region + '/' + w.target).join(', ') +
                  ')'
                : ''),
          );
          const selection: MorphSelection = new Map();
          for (const weight of expected) {
            if (!weight.weight) continue;
            const targets =
              selection.get(weight.region) ?? new Map<string, number>();
            targets.set(weight.target, weight.weight);
            selection.set(weight.region, targets);
          }
          for (const [region, target] of morphs)
            setMorphRegion(staged, selection, region, target);
          // Retrieve the installed components by resource and chunk mask. CName
          // lookups do not reliably expose added components in this runtime.
          const installed = componentsOf(staged);
          const installedMeshes = new Map<string, AnyComponent>();
          const installedNames = new Map<string, AnyComponent>();
          for (const component of installed) {
            const name = nameOf(component);
            const kind = kindOf(component);
            if (sex === 'male' && kind !== 'other') {
              // Reassembly can expose native parts with no resolvable CName.
              const ref = kind === 'morph' ? component.morphResource : component.mesh;
              if (hiddenOnPreview(component, pathOf(ref), ref)) {
                component.Toggle(false);
                continue;
              }
            }
            if (name !== '?') installedNames.set(name, component);
            if (kind === 'other') continue;
            const key = meshKey(component, kind === 'morph' ? 'morph' : 'mesh');
            if (key) installedMeshes.set(key, component);
            if (owned.has(name)) component.Toggle(true);
          }
          const worn = fittings.flatMap(({ record, components }) => {
            let visible = 0;
            for (const { kind, copy } of components) {
              const key = meshKey(copy, kind);
              const component = installedMeshes.get(key ?? '') ?? installedNames.get(nameOf(copy));
              if (component) {
                component.Toggle(true);
                visible++;
              } else {
                // The newly created handle can still toggle its own mesh when
                // the installed component is not exposed by GetComponents.
                try {
                  copy.Toggle(true);
                } catch (error) {
                  log('CyberRP clinic: fitting toggle failed for ' + record, error);
                }
              }
            }
            log('CyberRP clinic: fitted ' + record + ', matched=' + visible + '/' + components.length);
            return visible === components.length ? [record] : [];
          });
          const previous = handle;
          for (const [slot, original] of eyes) {
            const hash = hashOf(original.morphResource);
            const component = installed.find(
              (c) =>
                kindOf(c) === 'morph' &&
                String(c.chunkMask) === String(original.chunkMask) &&
                hashOf(c.morphResource) === hash,
            );
            if (component) eyes.set(slot, component);
          }
          activeEyes = eyes;
          activeMorphs = selection;
          ped = staged;
          fittedRecords = worn;
          puppetLocation = location;
          handle = nextHandle;
          stagedHandles.delete(nextHandle);
          if (previous !== undefined) mp.local.despawnPed(previous);
          log('CyberRP clinic: activating camera');
          await camera.activate();
          if (generation !== revision) return;
          if (first || relocating) lighting(lightStyle ?? 0);
          log(
            'CyberRP clinic: ' +
              sex +
              ', ' +
              copies.length +
              ' components, ' +
              weights.length +
              ' source morphs',
          );
        } finally {
          if (stagedHandles.delete(nextHandle)) mp.local.despawnPed(nextHandle);
        }
      } finally {
        if (covered && generation === revision) cover(false);
      }
    },
    subject() {
      return ped as gameObject | null;
    },
    fittedGarments() {
      return [...fittedRecords];
    },
    camera(input: {
      action: 'rotate' | 'zoom' | 'pan' | 'reset' | 'focus';
      delta?: number;
      area?: string;
      pointer?: { x: number; y: number };
    }) {
      if (!ped) return false;
      if (input.action === 'rotate') camera.rotate(input.delta ?? 0);
      else if (input.action === 'zoom')
        camera.zoom(input.delta ?? 0, input.pointer);
      else if (input.action === 'pan') camera.pan(input.delta ?? 0);
      else if (input.action === 'focus')
        camera.setFocus(input.area === 'head' || input.area === 'face' ? 'head' : 'body');
      else camera.resetView();
      return true;
    },
    lighting,
    changeEyeMaterial(sex: BodySex, slot: EyeSlot, index: number): boolean {
      const part = eyePart(sex, slot, index);
      const component = activeEyes.get(slot);
      if (part && !component)
        log('CyberRP clinic: no installed component for ' + slot);
      if (!part || !component) return false;
      const weights = morphTargetsOf(ped!).filter(
        (w) => w.region === 'eyes' && w.weight !== 0,
      );
      const result = component.ChangeAppearance(part.variant, true);
      const applied =
        result === true || String(component.meshAppearance) === part.variant;
      if (applied)
        for (const w of weights)
          ped!.ApplyMorphTarget(w.target, w.region, w.weight);
      log(
        'CyberRP clinic: ' +
          slot +
          ' ' +
          part.variant +
          ', material updated=' +
          applied,
      );
      return applied;
    },
    materials: () => materials,
    weights() {
      return ped ? morphTargetsOf(ped) : [];
    },
    setRegion(region: string, target: string) {
      if (!ped) throw new Error('puppet unavailable');
      setMorphRegion(ped, activeMorphs, region, target);
    },
    close({ returnToOrigin = true } = {}) {
      try {
        clear();
      } finally {
        const previous = origin;
        origin = undefined;
        if (previous && returnToOrigin) teleport(previous, previous.yaw);
      }
    },
  };
}
