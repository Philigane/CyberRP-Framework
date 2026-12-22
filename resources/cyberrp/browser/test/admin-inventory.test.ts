import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Every F7 action of today must stay reachable after the menu moves around.
const actions = [
  'ban', 'unban', 'kick', 'unstuck', 'teleport', 'teleportPlayer', 'teleportLocation', 'position', 'noclip',
  'stealth', 'godmode', 'heal', 'give', 'vehicle', 'time', 'weather', 'reset',
  'doors.aimed', 'doors.assign', 'doors.near', 'doors.setState', 'doors.unassign',
  'bank.accounts.adjust', 'bank.accounts.find', 'bank.accounts.history', 'bank.characters.find',
  'bank.company.close', 'bank.company.holders', 'bank.company.open',
  'bank.machines.dropPoint', 'bank.machines.list', 'bank.machines.teleport',
  'jobs.bills.cancel', 'jobs.bills.list', 'jobs.grades.set', 'jobs.members.add', 'jobs.members.boss',
  'jobs.members.list', 'jobs.members.rank', 'jobs.members.remove', 'jobs.orgs.close', 'jobs.orgs.create',
  'jobs.orgs.list', 'jobs.terminals.list', 'jobs.terminals.make', 'jobs.terminals.remove',
  'vehicles.card', 'vehicles.chips.give', 'vehicles.chips.relock', 'vehicles.chips.revoke',
  'vehicles.coOwners.add', 'vehicles.coOwners.remove', 'vehicles.garages.list', 'vehicles.garages.remove',
  'vehicles.garages.save', 'vehicles.give', 'vehicles.goto', 'vehicles.lock', 'vehicles.move',
  'vehicles.remove', 'vehicles.search',
];
const calls = ['removeWorldEntity', 'removeWorldEntitiesNear', 'worldEntities'];

const folder = join(__dirname, '../src/components');
const code = readdirSync(folder)
  .filter((name) => /^admin-.*\.tsx?$/.test(name))
  .map((name) => readFileSync(join(folder, name), 'utf8'))
  .join('\n');

describe('F7 inventory', () => {
  it.each(actions)('still sends %s', (action) => {
    expect(code.includes(`'${action}'`), action).toBe(true);
  });

  it.each(calls)('still calls %s', (rpc) => {
    expect(code).toMatch(new RegExp(`\\.${rpc}\\.call\\(`));
  });

  it('still shows the ITP settings, the tags and the help', () => {
    for (const component of ['AdminItpSettings', 'AdminTagControls', 'AdminCommandHelp'])
      expect(code).toMatch(new RegExp(`<${component}\\b`));
  });
});
