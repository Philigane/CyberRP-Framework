import type { MpClient } from '@cybermp/client-types';

/** The CyberMP client API. Replace with your own import if you have one. */
export const mp: MpClient = (globalThis as any).mp;
