/** The client runtime sets global meta with `setGlobal`; its d.ts only declares `setGlobalMeta`, which does not exist there. */
export function setClientGlobal(meta: unknown, key: string, value: unknown): void {
  (meta as { setGlobal(k: string, v: unknown): void }).setGlobal(key, value);
}
