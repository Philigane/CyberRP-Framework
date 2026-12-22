import type { MpClient } from '@cybermp/client-types';
import { gamedataMappinVariant as V } from '@cybermp/client-types/enums';
import type { HoloPin, HoloPinKind } from '../../../shared/holo-map';

import terminals from '../../../shared/fast-travel-points.json';
import worldPoints from '../../../shared/world-map-points.json';

/** A static point of the world map, extracted from the game files (tools/world-map-points). */
export interface WorldPoint { id: string; variant: string; position: { x: number; y: number; z: number } }

/** the names the holo map shows for the static points, by variant; others show their kind */
const STATIC_LABELS: Record<string, { fr: string; en: string }> = {
  ApartmentVariant: { fr: 'Appartement', en: 'Apartment' },
  BountyHuntVariant: { fr: 'Prime', en: 'Bounty' },
  ClientInDistressVariant: { fr: 'Client en détresse', en: 'Client in distress' },
  DefaultQuestVariant: { fr: 'Mission', en: 'Job' },
  FixerVariant: { fr: 'Fixer', en: 'Fixer' },
  GangWatchVariant: { fr: 'Crime signalé', en: 'Reported crime' },
  HiddenStashVariant: { fr: 'Planque', en: 'Hidden stash' },
  HuntForPsychoVariant: { fr: 'Cyberpsycho', en: 'Cyberpsycho' },
  OutpostVariant: { fr: 'Avant-poste', en: 'Outpost' },
  ResourceVariant: { fr: 'Ravitaillement', en: 'Supplies' },
  RetrievingVariant: { fr: 'Récupération', en: 'Retrieval' },
  SabotageVariant: { fr: 'Sabotage', en: 'Sabotage' },
  ServicePointBarVariant: { fr: 'Bar', en: 'Bar' },
  ServicePointClothesVariant: { fr: 'Vêtements', en: 'Clothing' },
  ServicePointFoodVariant: { fr: 'Nourriture', en: 'Food' },
  ServicePointGunsVariant: { fr: 'Armurerie', en: 'Gunsmith' },
  ServicePointJunkVariant: { fr: 'Brocante', en: 'Junk shop' },
  ServicePointMedsVariant: { fr: 'Pharmacie', en: 'Medpoint' },
  ServicePointMeleeTrainerVariant: { fr: 'Arts martiaux', en: 'Melee trainer' },
  ServicePointNetTrainerVariant: { fr: 'Netrunner', en: 'Netrunner' },
  ServicePointProstituteVariant: { fr: 'Joytoy', en: 'Joytoy' },
  ServicePointRipperdocVariant: { fr: 'Charcudoc', en: 'Ripperdoc' },
  TarotVariant: { fr: 'Tarot', en: 'Tarot' },
  ThieveryVariant: { fr: 'Vol', en: 'Thievery' },
  Zzz01_CarForPurchaseVariant: { fr: 'Voiture à vendre', en: 'Car for sale' },
  Zzz02_MotorcycleForPurchaseVariant: { fr: 'Moto à vendre', en: 'Motorcycle for sale' },
  Zzz05_ApartmentToPurchaseVariant: { fr: 'Appartement à vendre', en: 'Apartment for sale' },
  Zzz18_RacingVariant: { fr: 'Course de rue', en: 'Street race' },
  Zzz21_ServicePointGlamdocVariant: { fr: 'Glamdoc', en: 'Glamdoc' },
};

/** a fresh copy: the CyberMP bridge refuses an object it sees twice in one payload, as circular */
export function staticLabel(variant: string): { fr: string; en: string } | undefined {
  const label = STATIC_LABELS[variant];
  return label && { ...label };
}

/** a live native pin of the same kind this close (m) to a static point is that point */
const STATIC_RADIUS = 10;

export const VARIANTS: Record<HoloPinKind, V[]> = {
  player: [V.CPO_RemotePlayerVariant],
  atm: [V.DropboxVariant, V.ServicePointDropPointVariant],
  counter: [V.FixerVariant],
  shop: [
    V.OpenVendorVariant,
    V.ServicePointClothesVariant,
    V.ServicePointCyberwareVariant,
    V.ServicePointFoodVariant,
    V.ServicePointGunsVariant,
    V.ServicePointJunkVariant,
    V.ServicePointTechVariant,
    V.WanderingMerchantVariant,
    V.Zzz14_ServicePointBlackMarketVariant,
  ],
  garage: [V.Zzz01_CarForPurchaseVariant, V.Zzz02_MotorcycleForPurchaseVariant],
  medical: [
    V.ServicePointMedsVariant,
    V.ServicePointRipperdocVariant,
    V.Zzz21_ServicePointGlamdocVariant,
  ],
  police: [V.Zzz04_PreventionVehicleVariant, V.Zzz06_NCPDGigVariant],
  bar: [V.ServicePointBarVariant],
  custom: [V.CustomPositionVariant],
  other: [
    V.AllowVariant,
    V.ArrowVariant,
    V.BackOutVariant,
    V.CoolVariant,
    V.CyberspaceObject,
    V.DefaultVariant,
    V.FailedCrossingVariant,
    V.GPSForcedPathVariant,
    V.GenericRoleVariant,
    V.InvalidVariant,
    V.OffVariant,
    V.ReflexesVariant,
    V.RetrievingVariant,
    V.CPO_PingGoHereVariant,
    V.Count,
    V.Invalid,
  ],
  travel: [V.FastTravelVariant, V.Zzz17_NCARTVariant],
  home: [
    V.ApartmentVariant,
    V.Zzz05_ApartmentToPurchaseVariant,
    V.Zzz07_PlayerStashVariant,
    V.Zzz08_WardrobeVariant,
  ],
  contract: [
    V.BountyHuntVariant,
    V.ClientInDistressVariant,
    V.CourierVariant,
    V.GangWatchVariant,
    V.HuntForPsychoVariant,
    V.MinorActivityVariant,
    V.OutpostVariant,
    V.QuestGiverVariant,
    V.SOSsignalVariant,
    V.SabotageVariant,
    V.SmugglersDenVariant,
    V.ThieveryVariant,
    V.Zzz09_CourierSandboxActivityVariant,
  ],
  quest: [
    V.DefaultQuestVariant,
    V.ExclamationMarkVariant,
    V.FocusClueVariant,
    V.LifepathCorpoVariant,
    V.LifepathNomadVariant,
    V.LifepathStreetKidVariant,
    V.QuestionMarkVariant,
  ],
  poi: [
    V.ActionNetrunnerAccessPointVariant,
    V.DynamicEventVariant,
    V.GPSPortalVariant,
    V.NetrunnerAccessPointVariant,
    V.TarotVariant,
    V.Zzz12_WorldEncounterVariant,
    V.Zzz13_DogtownGateVariant,
    V.Zzz16_RelicDeviceBasicVariant,
    V.Zzz16_RelicDeviceSpecialVariant,
    V.Zzz22_CityTourLandmark,
  ],
  vehicle: [
    V.ConvoyVariant,
    V.GetInVariant,
    V.VehicleVariant,
    V.Zzz03_MotorcycleVariant,
    V.Zzz10_RemoteControlDrivingVariant,
    V.Zzz18_RacingVariant,
    V.Zzz19_DelamainTaxiVariant,
    V.Zzz20_DelamainTaxiDestinationVariant,
  ],
  service: [
    V.EffectDropPointVariant,
    V.EffectServicePointVariant,
    V.ServicePointMeleeTrainerVariant,
    V.ServicePointNetTrainerVariant,
    V.ServicePointProstituteVariant,
  ],
  danger: [
    V.ActionDealDamageVariant,
    V.AimVariant,
    V.EffectAlarmVariant,
    V.EffectExplodeLethalVariant,
    V.EffectExplodeNonLethalVariant,
    V.EffectFallVariant,
    V.EffectShootVariant,
    V.EffectSpreadGasVariant,
    V.GrenadeVariant,
    V.GunSuicideVariant,
    V.HazardWarningVariant,
    V.HitVariant,
    V.JamWeaponVariant,
    V.NonLethalTakedownVariant,
    V.TakeDownVariant,
    V.Zzz11_RoadBlockadeVariant,
  ],
  interaction: [
    V.ActionFastSoloVariant,
    V.ActionGenericInteractionVariant,
    V.ActionNetrunnerVariant,
    V.ActionScanVariant,
    V.ActionSoloVariant,
    V.ActionTechieVariant,
    V.CallVariant,
    V.ChangeToFriendlyVariant,
    V.ConversationVariant,
    V.CyberspaceNPC,
    V.DefaultInteractionVariant,
    V.DistractVariant,
    V.EffectControlNetworkVariant,
    V.EffectControlOtherDeviceVariant,
    V.EffectControlSelfVariant,
    V.EffectCutPowerVariant,
    V.EffectDistractVariant,
    V.EffectGrantInformationVariant,
    V.EffectHideBodyVariant,
    V.EffectOpenPathVariant,
    V.EffectPushVariant,
    V.GetUpVariant,
    V.HandVariant,
    V.ImportantInteractionVariant,
    V.JackInVariant,
    V.NPCVariant,
    V.NetrunnerSoloTechieVariant,
    V.NetrunnerSoloVariant,
    V.NetrunnerTechieVariant,
    V.NetrunnerVariant,
    V.PhoneCallVariant,
    V.QuickHackVariant,
    V.SitVariant,
    V.SoloTechieVariant,
    V.SoloVariant,
    V.SpeechVariant,
    V.TakeControlVariant,
    V.TechieVariant,
    V.UseVariant,
    V.Zzz12_QuickHackQueueVariant,
    V.Zzz15_QuickHackDurationVariant,
    V.CPO_PingDoorVariant,
  ],
  loot: [
    V.EffectLootVariant,
    V.EffectStoreItemsVariant,
    V.HiddenStashVariant,
    V.LootVariant,
    V.ResourceVariant,
    V.CPO_PingLootVariant,
  ],
};

const KIND_BY_VARIANT = new Map<number, HoloPinKind>();
for (const [kind, variants] of Object.entries(VARIANTS)) {
  for (const variant of variants)
    KIND_BY_VARIANT.set(variant, kind as HoloPinKind);
}

/** The kind the holo map draws for a native variant; future variants fall back to other. */
export function pinKind(variant: number): HoloPinKind {
  return KIND_BY_VARIANT.get(Number(variant)) ?? 'other';
}

/** The active native pins the holo map draws; `excludeId` (the destination, drawn apart) is left out, it travels as the destination. */
export function readNativePins(
  mp: MpClient,
  excludeId?: number,
  /** the place name of a native pin id, for the pins a resource registered */
  labelOf?: (id: number) => HoloPin['label'],
  resourceKind?: (id: number) => HoloPinKind | undefined,
): HoloPin[] {
  const pins: HoloPin[] = [];
  for (const mappin of mp.game.ScriptGameInstance.GetMappinSystem().GetAllMappins() ??
    []) {
    const nativeKind = pinKind(mappin.GetVariant());
    if (!mappin.IsActive()) continue;
    const id = mappin.GetNewMappinID().value;
    if (id === excludeId) continue;
    const at = mappin.GetWorldPosition();
    if (![at?.x, at?.y, at?.z].every(Number.isFinite)) continue;
    const kind = resourceKind?.(id) ?? nativeKind;
    const label = labelOf?.(id);
    pins.push(
      label
        ? { id: String(id), x: at.x, y: at.y, z: at.z, kind, label }
        : { id: String(id), x: at.x, y: at.y, z: at.z, kind },
    );
  }
  return pins;
}

export function variantStats(
  pins: Iterable<{ GetVariant(): number; IsActive(): boolean }>,
) {
  const counts = new Map<
    number,
    { variant: number; total: number; active: number }
  >();
  for (const pin of pins) {
    const variant = Number(pin.GetVariant());
    const row = counts.get(variant) ?? { variant, total: 0, active: 0 };
    row.total++;
    if (pin.IsActive()) row.active++;
    counts.set(variant, row);
  }
  return [...counts.values()].sort((a, b) => a.variant - b.variant);
}
/** The native pins, completed with the static points of the whole city (the game registers only those near V) and the fast travel terminals. */
export function completePins(
  native: HoloPin[],
  hidden: readonly HoloPinKind[],
  statics: readonly WorldPoint[] = worldPoints,
) {
  const pins = native.filter((p) => !hidden.includes(p.kind));
  const live = [...pins];
  for (const point of statics) {
    const kind = pinKind(V[point.variant as keyof typeof V] ?? Number.NaN);
    if (hidden.includes(kind)) continue;
    const { x, y, z } = point.position;
    const label = staticLabel(point.variant);
    const near = live.find(
      (p) => p.kind === kind && (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < STATIC_RADIUS ** 2,
    );
    if (near) {
      if (label) near.label ??= label;
      continue;
    }
    pins.push(label ? { id: 'wp:' + point.id, x, y, z, kind, label } : { id: 'wp:' + point.id, x, y, z, kind });
  }
  if (hidden.includes('travel')) return pins;
  const known = pins.filter((p) => p.kind === 'travel');
  for (const stop of terminals) {
    const { x, y, z } = stop.position;
    const label = { fr: stop.nameFr || stop.name, en: stop.name };
    const near = known.find(
      (p) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < 100,
    );
    if (near) {
      near.label ??= label;
      continue;
    }
    pins.push({ kind: 'travel', id: 'ft:' + stop.id, x, y, z, label });
  }
  return pins;
}
