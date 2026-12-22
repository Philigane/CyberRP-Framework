import { setServerTexts } from '../i18n';
import { type } from '@cybermp/rpc-router/server';
import { type OriginShowPayload, originListView } from '../lib/origin-list';
import { uiActions } from '../store';
import { r } from './rpc-router';

/**
 * What the cyberrp-origins client script triggers on this page. The client's
 * `browser` router client is typed with `BrowserRouter`, so a drift fails to compile.
 */
export const rpcRouter = {
  origins: {
    show: r.procedure.input(type<OriginShowPayload>()).handler((c) => {
      setServerTexts(c.data.locale, c.data.texts);
      uiActions.show(c.data, originListView(c.data, c.data.locale).selectedId);
    }),
    hide: r.procedure.handler(() => {
      uiActions.hide();
    }),
  },
};

export type BrowserRouter = typeof rpcRouter;
