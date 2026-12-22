export type SessionState =
  | { kind: 'connecting' }
  | { kind: 'login' }
  | { kind: 'selecting'; accountId: number }
  | { kind: 'creating'; accountId: number }
  | { kind: 'playing'; accountId: number; characterId: number };
