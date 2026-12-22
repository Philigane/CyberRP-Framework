import { describe, expect, it } from 'vitest';
import {
  deriveTabs,
  fieldErrorKey,
  formatClock,
  maskBirthdate,
  parseCharactersView,
  parseCreationView,
  resolveRoute,
  weatherKind,
} from '../src/lib/views';

describe('creation view', () => {
  const tabs = [
    { id: 'identity', title: 'Identité' },
    { id: 'appearance', title: 'Apparence' },
    { id: 'description', title: 'Description' },
  ];

  it('derives done, current and todo from the current step', () => {
    expect(deriveTabs(tabs, 'appearance').map((t) => t.state)).toEqual([
      'done',
      'current',
      'todo',
    ]);
  });

  it('keeps explicit tab states', () => {
    const explicit = [{ id: 'a', title: 'A', state: 'todo' }];
    expect(deriveTabs(explicit, 'a')[0]?.state).toBe('todo');
  });

  it('parses the payload the server sends', () => {
    const view = parseCreationView({
      stepId: 'identity',
      payload: { step: 'identity', tabs, draft: { firstname: 'Jo' } },
    });
    expect(view.stepId).toBe('identity');
    expect(view.tabs).toHaveLength(3);
    expect(view.draft).toEqual({ firstname: 'Jo' });
  });

  it('keeps a valid bodySex and ignores other values', () => {
    const parse = (bodySex: unknown) =>
      parseCreationView({ stepId: 'identity', payload: { bodySex } }).bodySex;
    expect(parse('male')).toBe('male');
    expect(parse('female')).toBe('female');
    expect(parse('other')).toBeUndefined();
    expect(parse(3)).toBeUndefined();
    expect(parseCreationView({ stepId: 'identity', payload: {} }).bodySex).toBeUndefined();
  });

  it('tolerates a missing draft and missing tabs', () => {
    const view = parseCreationView({ stepId: 'identity', payload: {} });
    expect(view.tabs).toEqual([]);
    expect(view.draft).toEqual({});
  });
});

describe('routes', () => {
  it('maps /creation to the route of a core step', () => {
    expect(resolveRoute('/creation', { stepId: 'identity', payload: {} })).toBe(
      '/creation/identity',
    );
    expect(
      resolveRoute('/creation', { stepId: 'description', payload: {} }),
    ).toBe('/creation/description');
  });

  it('sends third-party steps to the shell-only route', () => {
    expect(resolveRoute('/creation', { stepId: 'appearance', payload: {} })).toBe(
      '/creation/step',
    );
  });

  it('passes other routes through', () => {
    expect(resolveRoute('/login', {})).toBe('/login');
    expect(resolveRoute('/', {})).toBe('/');
  });
});

describe('characters view', () => {
  it('keeps only well-formed characters and defaults the flags', () => {
    const view = parseCharactersView({
      characters: [
        { id: 1, firstname: 'A', lastname: 'B', birthdate: '2000-01-02' },
        { firstname: 'no id' },
      ],
    });
    expect(view.characters).toHaveLength(1);
    expect(view.canCreate).toBe(false);
    expect(view.allowDeletion).toBe(false);
  });
});

describe('formatting', () => {
  it('pads the clock', () => {
    expect(formatClock(2, 7)).toBe('02:07');
    expect(formatClock(23.9, 59.9)).toBe('23:59');
  });

  it('classifies weather names', () => {
    expect(weatherKind('24h_weather_light_rain')).toBe('rain');
    expect(weatherKind('24h_weather_sunny')).toBe('clear');
    expect(weatherKind('24h_weather_fog')).toBe('fog');
    expect(weatherKind(undefined)).toBe('unknown');
  });

  it('masks a birth date as it is typed', () => {
    expect(maskBirthdate('2')).toBe('2');
    expect(maskBirthdate('20001')).toBe('2000-1');
    expect(maskBirthdate('2000-01-02xx99')).toBe('2000-01-02');
  });

  it('maps fields to a message key', () => {
    expect(fieldErrorKey('firstname')).toBe('creation.error_name');
    expect(fieldErrorKey('whatever')).toBe('creation.invalid');
  });
});
