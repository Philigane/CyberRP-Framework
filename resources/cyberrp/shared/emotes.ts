import { interactions, type Consumable } from './interactions';
import emoteAliases from './emote-aliases.json';
import previewStatus from './emote-previews.json';
import workspotCatalogue from './workspot-emotes.json';
import remoteWorkspots from './remote-workspots.json';

/** Tabs of the emote menu, in order. The catalogue is written by tools/item-icons (`--emote-catalog`). */
export const emoteCategories = ['dance', 'idles', 'sit', 'lie', 'stand', 'lean', 'kneel', 'activities'] as const;
export type EmoteCategory = (typeof emoteCategories)[number];
export type WorkspotEmote = {
  category: EmoteCategory;
  workspot: string;
  seconds: number;
  /** A looping copy exists in emotes/cyberrp_emote_loops.archive (written by tools/item-icons). */
  loops?: boolean;
  consumable?: Consumable;
};
/** Workspots that have a copy with NPC skeletons in emotes/cyberrp_emote_remote.archive (written by tools/item-icons). */
const remoteCopies = new Set<string>(remoteWorkspots);
/**
 * CyberMP shows other players as NPC puppets, whose skeleton the player-only workspots do not cover: on them the
 * workspot never starts. Returns the copy that also carries the NPC skeletons, or the path itself when none was built.
 */
export const remoteWorkspotPath = (path: string) =>
  remoteCopies.has(path.toLowerCase()) ? 'cyberrp\\remote\\' + path.toLowerCase() : path;
/** Depot path of the looping copy of an emote: the game loops it with no idle in between. */
export const loopWorkspotPath = (id: string) => 'cyberrp\\workspots\\loop\\' + id + '.workspot';
/**
 * Recorded preview of each base-game emote (tools: the capture filmed on V in third person, 2026-12-21).
 * ok / check: a looping video and a thumbnail exist in browser/public/emote-previews/<alias>.webm|.webp.
 * still: V never left his idle pose on camera. fps: made for first person (V's head is hidden), no preview yet.
 * ko: did not start outside its place in the world. crash: crashed the game, left out of the menu.
 */
export type EmotePreviewStatus = 'ok' | 'check' | 'still' | 'fps' | 'ko' | 'crash';
const previews = previewStatus as Record<string, EmotePreviewStatus>;
const aliases = emoteAliases as Record<string, { alias: string; fr: string; en: string }>;
/** Short name and readable label of an emote, when it has one. */
export const emoteAlias = (id: string) => Object.hasOwn(aliases, id) ? aliases[id] : undefined;
/** Base name of the preview files, or undefined when the emote has no recorded video. */
export function emotePreview(id: string): string | undefined {
  const status = Object.hasOwn(previews, id) ? previews[id] : undefined;
  return (status === 'ok' || status === 'check') ? emoteAlias(id)?.alias : undefined;
}
export const emotePreviewStatus = (id: string) => Object.hasOwn(previews, id) ? previews[id] : undefined;
const playable = Object.fromEntries(Object.entries(workspotCatalogue as unknown as Record<string, WorkspotEmote>)
  .filter(([id]) => previews[id] !== 'crash'));
const workspots: Record<string, WorkspotEmote> = {
  ...playable,
  ...Object.fromEntries(Object.entries(interactions.consumables).map(([kind, consumable]) => [
    'cyberrp:' + kind,
    { category: 'activities' as const, workspot: consumable.workspot, consumable, seconds: kind === 'eat' ? 6 : 7 },
  ])),
};
export const emotes: Record<string, { category: EmoteCategory }> = workspots;
export type EmoteId = string;
export type EmoteSelection = EmoteId | { emote: EmoteId; loop: true } | null;
export type EmoteState = { playerId: number; emote: EmoteId | null; loop?: boolean | undefined };
export const isEmote = (value: string): value is EmoteId => Object.hasOwn(emotes, value);
export const getWorkspot = (id: string) => Object.hasOwn(workspots, id) ? workspots[id] : undefined;
