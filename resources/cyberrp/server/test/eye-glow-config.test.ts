import { expect, it } from 'vitest';
import { configSchema } from '../src/config/config';
import { eyeGlowEffect } from '../../shared/eye-glow';
const schema = configSchema.omit({ db: true });
it('defaults', () => {
  expect(schema.parse({}).eyeGlow).toEqual({ intensity: 0.1, colors: { 'cyberrp:map': 'cyan' }, defaultColor: 'cyan' });
});
it('rejects an unknown colour', () => {
  expect(schema.safeParse({ eyeGlow: { colors: { police: 'teal' } } }).success).toBe(false);
  expect(schema.safeParse({ eyeGlow: { defaultColor: 'teal' } }).success).toBe(false);
});
it.each([-0.1, 1.1])('rejects intensity %s', (intensity) => {
  expect(schema.safeParse({ eyeGlow: { intensity } }).success).toBe(false);
});
it('effect path', () => {
  expect(eyeGlowEffect('blue')).toBe('cyberrp\\fx\\eyes\\eye_glow_blue.effect');
});
