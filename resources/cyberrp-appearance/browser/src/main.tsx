import './styles/index.css';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource-variable/geist-mono/wght.css';
import { RpcRouterProvider } from '@cybermp/rpc-router-react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { IS_MP_MOCKED, mp } from './mp';
import { r } from './rpc';
import { rpcRouter } from './rpc/router';
import { uiActions } from './store';
import { AREA_ORDER } from './lib/outfit';

const root = document.getElementById('root');
if (!root) throw new Error('Entry point of application was not found');

r.apply(rpcRouter);
if (!IS_MP_MOCKED) {
  const restoreCursor = () => { if (!document.hidden) mp.events.emit('appearance:refocus'); };
  window.addEventListener('focus', restoreCursor);
  document.addEventListener('visibilitychange', restoreCursor);
}

if (IS_MP_MOCKED) {
  document.documentElement.dataset.mocked = 'true';
  const text = (fr: string, en: string) => ({ fr, en });
  uiActions.editorState({
    locale: 'fr',
    sex: 'male',
    options: [
      {
        category: 'head',
        slot: 0,
        name: 'hairs',
        group: 'hair',
        label: text('Coupe', 'Cut'),
        blockedValues: [],
        index: 2,
        count: 30,
      },
      {
        category: 'head',
        slot: 1,
        name: 'eyes',
        group: 'eyes',
        label: text('Yeux', 'Eyes'),
        blockedValues: [],
        index: 0,
        count: 12,
      },
    ],
  });
  // Open ?wardrobe=1 to exercise searching and scrolling at catalog scale.
  if (new URLSearchParams(window.location.search).has('wardrobe')) {
    const garments = AREA_ORDER.flatMap((area) => Array.from({ length: 180 }, (_, index) => ({
      record: `Items.Mock_${area}_${index}`,
      area,
      name: `${['Élégant', 'Renforcé', 'Urbain'][index % 3]} · ${area} · ${String(index + 1).padStart(3, '0')}`,
    })));
    uiActions.wardrobeState({ locale: 'fr', garments, selected: [garments[0]!.record], equipped: [garments[1]!.record] });
  }
}

createRoot(root).render(
  <RpcRouterProvider router={r}>
    <App />
  </RpcRouterProvider>,
);
