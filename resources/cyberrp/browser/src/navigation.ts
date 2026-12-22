/**
 * Bridge between the rpc router and the TanStack router. The rpc router is
 * type-imported by the client script (so the two cannot drift); keeping it
 * free of the route tree keeps that import cheap. main.tsx plugs the real
 * navigator in.
 */
type Navigate = (to: string) => void | Promise<unknown>;

let navigator: Navigate = () => {};

export const setNavigator = (fn: Navigate): void => {
  navigator = fn;
};

export const navigateTo = (to: string) => navigator(to);
