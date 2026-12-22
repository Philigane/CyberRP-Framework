import {
  createBrowserHistory,
  createMemoryHistory,
  createRouter,
  ErrorComponent,
} from '@tanstack/react-router';
import { IS_MP_MOCKED } from './mp';
import { routeTree } from './routeTree.gen';

/**
 * In the game the route is driven by the client script alone (`navigate`),
 * `/connecting` first. The dev server uses the URL so that each screen can
 * be opened directly.
 */
const history = IS_MP_MOCKED
  ? createBrowserHistory()
  : createMemoryHistory({ initialEntries: ['/connecting'] });

export const tanstackRouter = createRouter({
  routeTree,
  history,
  defaultErrorComponent: ErrorComponent,
  // `/` is "no screen": the page shows nothing while the player plays
  defaultNotFoundComponent: () => null,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof tanstackRouter;
  }
}
