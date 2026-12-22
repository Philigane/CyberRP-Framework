import type { GarmentAreaName, WardrobePayload } from './rpc/router';
import type { WardrobeState } from './rpc/ui-contract';

type Result = { ok: true } | { ok: false; key: string };

export interface WardrobeSessionDeps {
  render(payload: WardrobePayload, records: readonly string[]): Promise<string[]>;
  ui: {
    wardrobeState(state: WardrobeState): void;
    error(input: { key: string }): void;
    hide(): void;
  };
  server: {
    submitOutfit(input: { garments: string[] }): Promise<Result>;
    back(): Promise<unknown> | void;
    updateDraft(garments: string[]): void;
  };
  nameOf(record: string): string;
  wait(ms: number): Promise<void>;
  log(message: string, error?: unknown): void;
}

export function createWardrobeSession({ render, ui, server, nameOf, wait, log }: WardrobeSessionDeps) {
  let payload: WardrobePayload | undefined;
  let garments: WardrobeState['garments'] = [];
  let selected: string[] = [];
  let equipped: string[] = [];
  let trial: string | undefined;
  let ready = false;
  let submitting = false;
  let generation = 0;
  let inFlight: { key: string; promise: Promise<void> } | undefined;
  let renderedKey: string | undefined;

  const areaOf = (record: string) => payload?.garments.find((garment) => garment.record === record)?.area;
  function push() {
    if (!payload) return;
    ui.wardrobeState({
      locale: payload.locale,
      ...(payload.texts ? { texts: payload.texts } : {}),
      ...(payload.defaultLocale ? { defaultLocale: payload.defaultLocale } : {}),
      garments,
      selected: [...selected],
      equipped: [...equipped],
      ...(ready ? {} : { pending: true }),
    });
  }

  function preview() {
    const current = payload;
    if (!current) return;
    const area = trial && areaOf(trial);
    const records = area
      ? [...selected.filter((record) => areaOf(record) !== area), trial!]
      : [...selected];
    const fullOutfit = records.find((record) => areaOf(record) === 'outfit');
    const visible = fullOutfit && (!area || area === 'outfit') ? [fullOutfit] : records.filter(
      (record) => areaOf(record) !== 'outfit',
    );
    const key = JSON.stringify(visible);
    if (inFlight?.key === key) return inFlight.promise;
    if (!inFlight && renderedKey === key) return;

    const mine = ++generation;
    const promise = Promise.resolve().then(async () => {
      if (mine !== generation) return;
      try {
        const worn = await render(current, visible);
        if (mine !== generation) return;
        equipped = worn;
        renderedKey = key;
        ready = true;
        push();
      } catch (error) {
        if (mine !== generation) return;
        log('CyberRP appearance: puppet outfit preview failed', error);
        ui.error({ key: 'appearance.error_generic' });
      } finally {
        if (mine === generation) inFlight = undefined;
      }
    });
    inFlight = { key, promise };
    return promise;
  }

  async function open(next: WardrobePayload) {
    generation++;
    payload = next;
    garments = next.garments.map((garment) => ({
      ...garment,
      name: nameOf(garment.record),
      image: garment.image ?? (next.appearance
        ? './outfit-icons/' + next.appearance.sex + '--' + encodeURIComponent(garment.record) + '.webp'
        : undefined),
    }));
    selected = next.selected.filter((record) => areaOf(record) !== undefined);
    equipped = [];
    trial = undefined;
    ready = submitting = false;
    inFlight = undefined;
    renderedKey = undefined;
    push();
    await preview();
  }

  function close() {
    generation++;
    payload = undefined;
    ready = submitting = false;
    inFlight = undefined;
    renderedKey = undefined;
    ui.hide();
  }

  let hoverRevision = 0;
  return {
    open,
    close,
    isOpen: () => payload !== undefined,
    retry() {
      if (payload) return open({ ...payload, selected });
    },
    async tryOn(record: string | null) {
      if (!ready || submitting || (record !== null && !areaOf(record))) return;
      const current = payload;
      const mine = ++hoverRevision;
      await wait(90);
      if (mine !== hoverRevision || current !== payload || submitting) return;
      trial = record ?? undefined;
      await preview();
    },
    async choose({ record, area }: { record: string | null; area: GarmentAreaName }) {
      if (!ready || submitting || (record !== null && areaOf(record) !== area)) return;
      hoverRevision++;
      trial = undefined;
      selected = selected.filter((chosen) => areaOf(chosen) !== area);
      if (record !== null) selected.push(record);
      server.updateDraft([...selected]);
      push();
      await preview();
    },
    async validateOutfit() {
      if (!ready || submitting) return;
      const current = payload;
      submitting = true;
      hoverRevision++;
      try {
        const result = await server.submitOutfit({ garments: [...selected] });
        if (payload === current && !result.ok) ui.error({ key: result.key });
      } catch (error) {
        log('CyberRP appearance: submitting the outfit failed', error);
        if (payload === current) ui.error({ key: 'appearance.error_reconnect' });
      } finally {
        if (payload === current) submitting = false;
      }
    },
    back() {
      if (!payload || submitting) return;
      try {
        Promise.resolve(server.back()).catch((error) => log('CyberRP appearance: going back failed', error));
      } catch (error) {
        log('CyberRP appearance: going back failed', error);
      }
    },
    dispose() {
      if (payload) close();
    },
  };
}
