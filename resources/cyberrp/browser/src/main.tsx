import './styles/index.css';
import '@fontsource-variable/geist-mono/wght.css';
// Close to the game's own interface font, for the native-looking prompts.
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import { RpcError } from '@cybermp/rpc-browser';
import { RpcRouterProvider } from '@cybermp/rpc-router-react';
import { RouterProvider } from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';
import { seedMock } from './mock';
import { IS_MP_MOCKED, mp } from './mp';
import { setNavigator } from './navigation';
import { r, rpc } from './rpc';
import { rpcRouter } from './rpc/router';
import { tanstackRouter } from './tanstack-router';

const bootstrap = () => {
  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Entry point of application was not found');
  }

  rpc.use(async (c, next) => {
    try {
      return await next();
    } catch (e) {
      if (!(e instanceof RpcError)) {
        console.log('[RPC] Unexpected error in:', c.packet.method, e);
      }
      throw e;
    }
  });

  setNavigator((to) => tanstackRouter.navigate({ to: to as never }));
  r.apply(rpcRouter);

  if (IS_MP_MOCKED) {
    document.documentElement.dataset.mocked = 'true';
    seedMock(window.location.pathname, window.location.search);
  }

  createRoot(root).render(
    <RpcRouterProvider router={r}>
      <RouterProvider router={tanstackRouter} />
    </RpcRouterProvider>,
  );
};

const sendTextFocus = () =>
  mp.events.emit(
    'cyberrp:text-focus',
    document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement ||
      (document.activeElement instanceof HTMLElement &&
        document.activeElement.isContentEditable),
  );
document.addEventListener('focusin', sendTextFocus);
document.addEventListener('focusout', () => queueMicrotask(sendTextFocus));
window.addEventListener('blur', () =>
  mp.events.emit('cyberrp:text-focus', false),
);
bootstrap();
