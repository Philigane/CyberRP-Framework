import { describe, expect, it } from 'vitest';
import {
  applyBodySex,
  planBodySexSwitch,
  type BodySex,
  type BodySexIo,
} from '../src/game/body-sex';

/** A fake game: the calls are recorded, and one of them can be made to fail. */
function fakeIo(options: {
  sex?: BodySex;
  allowed?: boolean;
  fail?: 'setStateSex' | 'bindOptionsResource' | 'refreshList';
} = {}) {
  const calls: string[] = [];
  let sex = options.sex;
  const io: BodySexIo = {
    readSex: () => sex,
    isTransgenderAllowed: () => options.allowed !== false,
    setStateSex: (isMale) => {
      if (options.fail === 'setStateSex') throw new Error('setStateSex failed');
      calls.push(`setStateSex:${isMale}`);
      sex = isMale ? 'male' : 'female';
    },
    bindOptionsResource: (isMale) => {
      if (options.fail === 'bindOptionsResource') throw new Error('bind failed');
      calls.push(`bind:${isMale}`);
    },
    refreshList: () => {
      if (options.fail === 'refreshList') throw new Error('refresh failed');
      calls.push('refresh');
    },
  };
  return { io, calls };
}

describe('planBodySexSwitch', () => {
  it('does nothing when the body already has the wanted sex', () => {
    const plan = planBodySexSwitch('female', 'female', true);
    expect(plan.flip).toBe(false);
    expect(plan.steps).toEqual([]);
  });

  it('sets the state sex, then binds the options, then redraws the list', () => {
    const plan = planBodySexSwitch('male', 'female', true);
    expect(plan.flip).toBe(true);
    expect(plan.steps).toEqual([
      'SetIsBodyGenderMale(false)',
      'SetCustomizationOptionsResource(puppet, false)',
      'RefreshList()',
    ]);
  });

  it('refuses the switch when the game does not allow it', () => {
    const plan = planBodySexSwitch('male', 'female', false);
    expect(plan.flip).toBe(false);
    expect(plan.reason).toContain('IsTransgenderAllowed');
  });
});

describe('applyBodySex', () => {
  it('switches the body and binds the options with the new sex', () => {
    const { io, calls } = fakeIo({ sex: 'male' });
    const result = applyBodySex('female', io);
    expect(result.ok).toBe(true);
    expect(calls).toEqual(['setStateSex:false', 'bind:false', 'refresh']);
    expect(result.after).toBe('female');
  });

  it('switches to male as well', () => {
    const { io, calls } = fakeIo({ sex: 'female' });
    const result = applyBodySex('male', io);
    expect(result.ok).toBe(true);
    expect(calls).toEqual(['setStateSex:true', 'bind:true', 'refresh']);
  });

  it('does nothing when the body already is the wanted sex', () => {
    const { io, calls } = fakeIo({ sex: 'male' });
    const result = applyBodySex('male', io);
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('does nothing when the game forbids the switch', () => {
    const { io, calls } = fakeIo({ sex: 'male', allowed: false });
    const result = applyBodySex('female', io);
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('stops on the state call and keeps the old sex', () => {
    const { io, calls } = fakeIo({ sex: 'male', fail: 'setStateSex' });
    const result = applyBodySex('female', io);
    expect(result.ok).toBe(false);
    expect(calls).toEqual([]);
    expect(result.after).toBe('male');
  });

  it('reports the bind failure, the list is still redrawn', () => {
    const { io, calls } = fakeIo({ sex: 'male', fail: 'bindOptionsResource' });
    const result = applyBodySex('female', io);
    expect(result.ok).toBe(false);
    expect(calls).toEqual(['setStateSex:false']);
  });

  it('survives a failing list redraw', () => {
    const { io, calls } = fakeIo({ sex: 'male', fail: 'refreshList' });
    const result = applyBodySex('female', io);
    expect(result.ok).toBe(true);
    expect(calls).toEqual(['setStateSex:false', 'bind:false']);
  });
});
