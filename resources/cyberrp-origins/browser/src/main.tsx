import './styles/index.css';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource-variable/geist-mono/wght.css';
import { RpcRouterProvider } from '@cybermp/rpc-router-react';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { IS_MP_MOCKED } from './mp';
import { r } from './rpc';
import { rpcRouter } from './rpc/router';
import { uiActions } from './store';

const root = document.getElementById('root');
if (!root) throw new Error('Entry point of application was not found');

r.apply(rpcRouter);

if (IS_MP_MOCKED) {
  document.documentElement.dataset.mocked = 'true';
  uiActions.show(
    {
      locale: 'en',
      origins: [
        { id: 'corpo', name: 'Corpo', description: 'Corporate background.', spawn: 'Corpo Plaza', money: 5000, vehicles: ['Rayfield Caliburn'] },
        { id: 'streetkid', name: 'Street Kid', description: 'Night City street life.', spawn: 'Kabuki', money: 1000, vehicles: ['Brennan Apollo'], items: [{ name: 'Unity pistol', quantity: 1 }] },
        { id: 'nomad', name: 'Nomad', description: 'Life on the road.', spawn: 'Aldecaldos Camp', money: 500, vehicles: ['Thorton Colby Little Mule'], items: [{ name: 'Copperhead rifle', quantity: 1 }] },
      ],
    },
    undefined,
  );
}

createRoot(root).render(
  <RpcRouterProvider router={r}>
    <App />
  </RpcRouterProvider>,
);
