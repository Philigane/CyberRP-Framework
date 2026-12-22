import { CyberRPUnavailable } from '@cyberrp/sdk/server';
import { describe, expect, it, vi } from 'vitest';
import { startWhenCoreReady } from '../src/start-when-ready';

function setup(getCore: () => unknown) {
  let fire: () => void = () => {};
  const start = vi.fn(async (_core: unknown) => {});
  const logError = vi.fn();
  startWhenCoreReady({
    getCore,
    onStarted: (handler) => {
      fire = handler;
    },
    start,
    logError,
  });
  return { start, logError, fire: () => fire() };
}

describe('startWhenCoreReady', () => {
  it('starts at once when the core is already up', () => {
    const core = {};
    const { start } = setup(() => core);
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith(core);
  });

  it('starts on cyberrp:started when the core is up later', () => {
    let up = false;
    const core = {};
    const { start, fire } = setup(() => {
      if (!up) throw new CyberRPUnavailable();
      return core;
    });
    expect(start).not.toHaveBeenCalled();
    up = true;
    fire();
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith(core);
  });

  it('does not start again on a second cyberrp:started', () => {
    let up = false;
    const { start, fire } = setup(() => {
      if (!up) throw new CyberRPUnavailable();
      return {};
    });
    up = true;
    fire();
    fire();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('does not start again on cyberrp:started after an immediate start', () => {
    const { start, fire } = setup(() => ({}));
    fire();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('logs another error and does not start', () => {
    const { start, logError, fire } = setup(() => {
      throw new Error('boom');
    });
    fire();
    expect(start).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(String(logError.mock.calls[0]?.[0])).toContain('boom');
  });

  it('logs a start failure', async () => {
    const logError = vi.fn();
    startWhenCoreReady({
      getCore: () => ({}),
      onStarted: () => {},
      start: async () => {
        throw new Error('bad config');
      },
      logError,
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(String(logError.mock.calls[0]?.[0])).toContain('bad config');
  });

  it('treats a rebuilt error named CyberRPUnavailable as not ready', () => {
    let up = false;
    const core = {};
    const { start, logError, fire } = setup(() => {
      if (!up) {
        const err = new Error('CyberRP core is unavailable');
        err.name = 'CyberRPUnavailable';
        throw err;
      }
      return core;
    });
    expect(logError).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
    up = true;
    fire();
    expect(start).toHaveBeenCalledTimes(1);
    expect(logError).not.toHaveBeenCalled();
  });
});
