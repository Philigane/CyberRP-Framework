import { describe, expect, it } from 'vitest';
import { isHeadArea } from '../src/lib/camera';

describe('isHeadArea', () => {
  it('frames the head and the face on the head', () => {
    expect(isHeadArea('head')).toBe(true);
    expect(isHeadArea('face')).toBe(true);
  });

  it('frames the rest of the body on the body', () => {
    expect(isHeadArea('outer_chest')).toBe(false);
    expect(isHeadArea('legs')).toBe(false);
    expect(isHeadArea('outfit')).toBe(false);
    expect(isHeadArea(undefined)).toBe(false);
  });
});
