import type { PersonKind } from '../../../shared/admin-tools';
import { server } from '../rpc/server';
import type { PersonOption } from './ui/person-picker';

/** Asks the server for people by name; a refused search (not an admin) gives no one. */
async function findPeople(query: string, kinds: PersonKind[]): Promise<PersonOption[]> {
  return (await server.adminTools.people.call({ query, kinds })) ?? [];
}

// Module-level, so each `PersonPicker` gets a stable `search`.
export const searchPlayers = (query: string) => findPeople(query, ['player']);
export const searchCharacters = (query: string) => findPeople(query, ['character']);
export const searchCharactersOrOrgs = (query: string) => findPeople(query, ['character', 'organization']);
export const searchPlayersOrOrgs = (query: string) => findPeople(query, ['player', 'organization']);
