import { describe, expect, it, vi } from 'vitest';
import { setClientGlobal } from '../src/client-meta';

describe('client meta setter', () => {
  it('uses the runtime setGlobal, which the d.ts does not declare', () => {
    const setGlobal = vi.fn();
    setClientGlobal({ setGlobal } as never, 'cyberrp:invView', true);
    expect(setGlobal).toHaveBeenCalledWith('cyberrp:invView', true);
  });
});
