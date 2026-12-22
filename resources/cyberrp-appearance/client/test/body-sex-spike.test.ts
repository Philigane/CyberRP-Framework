import { describe, expect, it } from 'vitest';
import { planBodySexSpike, registerBodySexSpike } from '../src/game/body-sex-spike';
import type { BodySex, BodySexResult } from '../src/game/body-sex';

describe('planBodySexSpike', () => {
  it('probes when there is no argument', () => {
    expect(planBodySexSpike([]).action).toBe('probe');
  });

  it('probes on "probe"', () => {
    expect(planBodySexSpike(['probe']).action).toBe('probe');
  });

  it('reads the sex, with or without the short form', () => {
    expect(planBodySexSpike(['male'])).toEqual({ action: 'flip', sex: 'male' });
    expect(planBodySexSpike(['MALE'])).toEqual({ action: 'flip', sex: 'male' });
    expect(planBodySexSpike(['female'])).toEqual({ action: 'flip', sex: 'female' });
    expect(planBodySexSpike(['f'])).toEqual({ action: 'flip', sex: 'female' });
  });

  it('refuses an unknown argument', () => {
    const plan = planBodySexSpike(['other']);
    expect(plan.action).toBe('help');
  });
});

/** A fake game, to check what the command does. */
function fakeDeps(options: { editorOpen?: boolean; openFails?: boolean } = {}) {
  const logs: string[] = [];
  const requested: BodySex[] = [];
  const applied: BodySex[] = [];
  let callback: ((id: number, args: string[]) => void) | undefined;
  const deps = {
    commands: {
      add: (_name: string, cb: (id: number, args: string[]) => void) => {
        callback = cb;
      },
    },
    editor: {
      isOpen: () => options.editorOpen === true,
      open: () =>
        options.openFails
          ? Promise.reject(new Error('no editor'))
          : Promise.resolve(1),
    },
    request: (sex: BodySex) => {
      requested.push(sex);
    },
    applyNow: (sex: BodySex): BodySexResult => {
      applied.push(sex);
      return {
        ok: true,
        log: [`body sex: male -> ${sex}`],
        plan: { flip: true, steps: [], reason: '' },
        after: sex,
      };
    },
    probe: () => ['state: IsBodyGenderMale = true'],
    log: (message: string) => {
      logs.push(message);
    },
  };
  return {
    deps,
    logs,
    requested,
    applied,
    run: (args: string[]) => callback?.(0, args),
  };
}

describe('registerBodySexSpike', () => {
  it('logs the probe without changing anything', () => {
    const f = fakeDeps();
    registerBodySexSpike(f.deps);
    f.run(['probe']);
    expect(f.logs.join('\n')).toContain('IsBodyGenderMale');
    expect(f.requested).toEqual([]);
    expect(f.applied).toEqual([]);
  });

  it('switches right away when the mirror editor is already open', () => {
    const f = fakeDeps({ editorOpen: true });
    registerBodySexSpike(f.deps);
    f.run(['female']);
    expect(f.applied).toEqual(['female']);
    expect(f.requested).toEqual([]);
  });

  it('waits for the editor when it is not open, and opens it', () => {
    const f = fakeDeps();
    registerBodySexSpike(f.deps);
    f.run(['male']);
    expect(f.requested).toEqual(['male']);
    expect(f.applied).toEqual([]);
  });

  it('says what to do when the argument is unknown', () => {
    const f = fakeDeps();
    registerBodySexSpike(f.deps);
    f.run(['nope']);
    expect(f.logs.join('\n')).toContain('unknown argument');
  });
});
