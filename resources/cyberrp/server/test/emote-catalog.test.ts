import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emoteCategories, emotes, getWorkspot, isEmote } from '../../shared/emotes';
import lot4Ids from './fixtures/emote-ids-lot4.json';
import droppedIds from './fixtures/emote-ids-dropped.json';

const crc32 = (text: string) => {
  let crc = 0xffffffff;
  for (const byte of Buffer.from(text, 'utf8')) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
};
const ids = Object.keys(emotes);
const excludeFile = resolve(__dirname, '../../../../tools/item-icons/emote-exclude.txt');
const excluded = readFileSync(excludeFile, 'utf8').split(/\r?\n/).map((l) => l.split('#')[0]!.trim()).filter(Boolean);

describe('emote catalogue', () => {
  it('offers at least ten standing looping idles', () => {
    const idles = ids.map(id => getWorkspot(id)!).filter(entry => entry.category === 'idles');
    expect(idles.length).toBeGreaterThanOrEqual(10);
    expect(emoteCategories.indexOf('idles')).toBe(emoteCategories.indexOf('dance') + 1);
    for (const entry of idles) {
      expect(entry.loops).toBe(true);
      expect(entry.workspot).toContain('stand');
    }
  });
  it.each(['cyberrp:eat', 'cyberrp:drink'])('includes %s in activities', id => {
    expect(getWorkspot(id)?.category).toBe('activities');
  });
  it('ids are the crc32 of the path', () => {
    for (const id of ids) {
      const path = getWorkspot(id)!.workspot;
      if (id === 'dance') expect(path).toBe('base\\workspots\\player\\ground\\player__stand__dance__01.workspot');
      else if (id === 'cyberrp:eat' || id === 'cyberrp:drink') expect(path).toBe('cyberrp\\interactions\\' + id.slice(8) + '.workspot');
      else expect(id).toBe(`workspot-${crc32(path)}`);
    }
  });

  it('categories are valid and every category has at least one entry', () => {
    for (const id of ids) expect(emoteCategories).toContain(getWorkspot(id)!.category);
    for (const category of emoteCategories) expect(ids.some((id) => getWorkspot(id)!.category === category)).toBe(true);
  });

  it('no excluded path', () => {
    for (const id of ids) {
      const path = getWorkspot(id)!.workspot;
      expect(excluded).not.toContain(path);
      expect(path.toLowerCase()).not.toMatch(/takedown|finisher|synced/);
    }
  });

  it('reload and surprise are gone', () => {
    expect(isEmote('reload')).toBe(false);
    expect(isEmote('surprise')).toBe(false);
  });

  it('old ids kept or reported', () => {
    for (const id of lot4Ids as string[]) {
      if (!isEmote(id)) expect(Object.keys(droppedIds)).toContain(id);
    }
  });

  it('looping copies exist for game emotes and are packed', () => {
    const looping = ids.filter((id) => getWorkspot(id)!.loops);
    expect(looping.length).toBeGreaterThan(300);
    for (const id of looping) expect(getWorkspot(id)!.workspot.startsWith('ep1\\')).toBe(false);
    expect(statSync(resolve(__dirname, '../../emotes/cyberrp_emote_loops.archive')).size).toBeGreaterThan(0);
    expect(readFileSync(resolve(__dirname, '../../resource.toml'), 'utf8')).toContain('./emotes/cyberrp_emote_loops.archive');
  });

  it('seconds are positive and below 600', () => {
    for (const id of ids) {
      const { seconds } = getWorkspot(id)!;
      expect(seconds).toBeGreaterThan(0);
      expect(seconds).toBeLessThan(600);
    }
  });
});
