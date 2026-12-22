import type { MpClient } from '@cybermp/client-types';
import type { OriginOption } from '../../server/src/rpc/schema';

export type Locale = string;

export interface OriginShowPayload {
  locale: Locale;
  texts?: Record<string, string> | undefined;
  origins: OriginOption[];
  draft?: { originId?: string | undefined } | undefined;
}

/** What screens.ts needs from the browser page (see rpc/browser.ts). */
export interface PageLike {
  show(payload: OriginShowPayload): void;
  hide(): void;
}

/**
 * Shows and hides the origins page and owns its mouse and focus. The page
 * only exists once `domReady` fired for this resource, so the current state is
 * kept and pushed again then (a reload of the page, or a show that came
 * before it loaded, are both covered).
 *
 * `mp.cef.setFocus` is per resource: it only focuses this resource's page.
 */
export function createOriginScreens(
  mp: Pick<MpClient, 'cef'>,
  page: PageLike,
  log: (message: string, error?: unknown) => void = () => {},
) {
  let ready = false;
  let focused = false;
  let current: OriginShowPayload | undefined;

  const guard = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      log(`CyberRP origins: pushing ${what} to the page failed`, err);
    }
  };

  const setFocus = (focus: boolean): void => {
    if (focus === focused) return;
    focused = focus;
    guard('focus', () => mp.cef.setFocus(focus, focus));
  };

  const push = (): void => {
    if (!ready) return;
    const payload = current;
    if (payload) guard('view', () => page.show(payload));
    else guard('hide', () => page.hide());
  };

  return {
    /** the origins page finished loading */
    onPageReady(): void {
      ready = true;
      push();
    },
    show(payload: OriginShowPayload): void {
      current = payload;
      setFocus(true);
      push();
    },
    hide(): void {
      current = undefined;
      setFocus(false);
      push();
    },
  };
}

export type OriginScreens = ReturnType<typeof createOriginScreens>;
