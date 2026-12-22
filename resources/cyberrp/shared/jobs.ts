export type OrgKind = 'company' | 'free' | 'faction';
export const RIGHTS = ['recruit', 'promote', 'fire', 'announce', 'invoice', 'fine', 'account', 'salaries'] as const;
export type Right = typeof RIGHTS[number];
export interface Grade { rank: number; name: string; salary: number; rights: Right[] }
export interface Org { id: number; kind: OrgKind; name: string; authority: boolean; accountNumber: string | null; grades: Grade[]; closed: boolean }
export interface Member { orgId: number; characterId: number; rank: number; jobOrder: number; joinedAt: Date }
export type BillKind = 'invoice' | 'fine';
export type BillState = 'due' | 'paid' | 'refused' | 'cancelled';
export interface Bill { id: number; orgId: number; issuerCharacterId: number | null; debtorCharacterId: number | null; debtorOrgId: number | null; plate: string | null; chipSerial: string | null; kind: BillKind; amount: number; reason: string; state: BillState; createdAt: Date; settledAt: Date | null; paidFrom: string | null }
export interface Announcement { id: number; orgId: number; authorCharacterId: number; text: string; at: Date }
