/** What the browser windows of lot 6 receive: face-to-face menu, proposals, organisations panel. */
export type InteractKind = 'recruit' | 'invoice' | 'fine';
export interface InteractMenuView { targetId: number; targetName: string; actions: { kind: InteractKind; orgId: number; orgName: string }[] }
export interface PayAccount { number: string; label: string | null; balance: number }
/** A proposal as its target sees it: never the name of the member who made it. */
export interface ProposalView {
  id: number; kind: InteractKind; orgName: string; gradeName?: string; amount?: number; reason?: string; expiresAt: number;
  accounts: PayAccount[];
}
export interface PanelMember { name: string; grade: string; onDuty: boolean }
export interface PanelOrg {
  id: number; kind: 'company' | 'free' | 'faction'; name: string; grade: string; boss: boolean;
  onDuty: boolean; canAnnounce: boolean; canLeave: boolean; first: boolean; last: boolean;
  online: PanelMember[]; announcements: { text: string; at: number }[];
}
export interface PanelBill { id: number; org: string; kind: 'invoice' | 'fine'; amount: number; reason: string; at: number }
export interface PanelView { orgs: PanelOrg[]; bills: PanelBill[]; accounts: PayAccount[] }
export type JobsReply = { ok: true } | { ok: false; reason: string };
export const ANNOUNCE_MAX = 280;
export const BILL_REASON_MAX = 120;
