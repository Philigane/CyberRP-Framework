import { expect, it, vi } from 'vitest';
import { createAdminPeople, type AdminPeopleDeps } from '../src/admin/people';

function setup(over: Partial<AdminPeopleDeps> = {}, rows: unknown[] = []) {
  const query = vi.fn(async () => rows);
  const d: AdminPeopleDeps = {
    allowed: () => true,
    query: query as unknown as AdminPeopleDeps['query'],
    online: () => [],
    orgs: async () => [],
    ...over,
  };
  return { people: createAdminPeople(d), query };
}
const johnny = { id: 7, account_id: 3, firstname: 'Johnny', lastname: 'Reyes' };

it('leaves deleted characters out and gives the account number', async () => {
  const { people, query } = setup({}, [johnny]);
  expect(await people.find(1, { query: 'john', kinds: ['character'] }))
    .toEqual([{ kind: 'character', id: 7, name: 'Johnny Reyes', online: false, accountId: 3 }]);
  expect((query.mock.calls[0] as unknown as [string])[0]).toContain('deleted_at IS NULL');
});

it('marks a character online when a player plays it', async () => {
  const { people } = setup({ online: () => [{ playerId: 2, nickname: 'jr', characterId: 7 }] }, [johnny]);
  const [found] = (await people.find(1, { query: 'john', kinds: ['character'] }))!;
  expect(found?.online).toBe(true);
});

it('sends no query for a blank search', async () => {
  const { people, query } = setup();
  expect(await people.find(1, { query: '   ', kinds: ['character', 'player', 'organization'] })).toEqual([]);
  expect(query).not.toHaveBeenCalled();
});

it('escapes % and _ in the search', async () => {
  const { people, query } = setup();
  await people.find(1, { query: 'a%_b', kinds: ['character'] });
  expect((query.mock.calls[0] as unknown as [string, unknown[]])[1]).toEqual(['%a\\%\\_b%']);
});

it('finds online players by nickname or character name', async () => {
  const { people } = setup({
    online: () => [
      { playerId: 2, nickname: 'Neo', characterId: 7, name: 'Johnny Reyes', accountId: 3 },
      { playerId: 5, nickname: 'Johnson' },
      { playerId: 6, nickname: 'other', name: 'Nobody' },
    ],
  });
  expect(await people.find(1, { query: 'JOHN', kinds: ['player'] })).toEqual([
    { kind: 'player', id: 2, name: 'Johnny Reyes', online: true, accountId: 3 },
    { kind: 'player', id: 5, name: 'Johnson', online: true },
  ]);
});

it('finds open organisations only', async () => {
  const { people } = setup({
    orgs: async () => [
      { id: 1, name: 'Arasaka', closed: false },
      { id: 2, name: 'Arasaka Old', closed: true },
    ],
  });
  expect(await people.find(1, { query: 'arasa', kinds: ['organization'] }))
    .toEqual([{ kind: 'organization', id: 1, name: 'Arasaka' }]);
});

it('keeps the order of the kinds', async () => {
  const { people } = setup({
    online: () => [{ playerId: 2, nickname: 'john' }],
    orgs: async () => [{ id: 1, name: 'John Corp', closed: false }],
  }, [johnny]);
  const kinds = (await people.find(1, { query: 'john', kinds: ['organization', 'character', 'player'] }))!.map((p) => p.kind);
  expect(kinds).toEqual(['organization', 'character', 'player']);
});

it('returns null without the permission', async () => {
  const { people, query } = setup({ allowed: () => false });
  expect(await people.find(1, { query: 'john', kinds: ['character'] })).toBeNull();
  expect(query).not.toHaveBeenCalled();
});
