import type { MpBrowser } from '@cybermp/browser-types';

export const mp: MpBrowser = (globalThis as any).mp;

/** True when the page runs in a regular browser (dev server), without the game. */
export const IS_MP_MOCKED: boolean = !!(globalThis as any).mp?.MOCKED;
