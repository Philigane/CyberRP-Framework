import { describe, expect, it } from 'vitest';
import {
  CyberRPStaleHandle,
  CyberRPUnavailable,
  CyberRPVersionMismatch,
} from '../src/errors';

describe('CyberRP errors', () => {
  it('CyberRPStaleHandle is an Error named after its class', () => {
    const e = new CyberRPStaleHandle('players.get');
    expect(e instanceof Error).toBe(true);
    expect(e.name).toBe('CyberRPStaleHandle');
    expect(e.message).toContain('players.get');
  });

  it('CyberRPVersionMismatch mentions both versions', () => {
    const e = new CyberRPVersionMismatch(1, 2);
    expect(e.name).toBe('CyberRPVersionMismatch');
    expect(e.message).toContain('1');
    expect(e.message).toContain('2');
  });

  it('CyberRPUnavailable is an Error named after its class', () => {
    const e = new CyberRPUnavailable();
    expect(e instanceof Error).toBe(true);
    expect(e.name).toBe('CyberRPUnavailable');
  });
});
