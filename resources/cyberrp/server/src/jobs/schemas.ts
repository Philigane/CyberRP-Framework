import { z } from 'zod';
import { ANNOUNCE_MAX, BILL_REASON_MAX, type InteractMenuView, type JobsReply, type PanelView, type ProposalView } from '../../../shared/jobs-ui';

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const vec = z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });
const text = z.string().max(256);
const number = z.string().regex(/^MB-\d{4}-\d{4}$/);
const kind = z.enum(['recruit', 'invoice', 'fine']);
const account = z.object({ number: text, label: text.nullable(), balance: z.number().int() });

export const lookSchema = z.object({ origin: vec, forward: vec });
export const actSchema = z.object({
  targetId: id, kind, orgId: id,
  amount: z.number().int().positive().max(1_000_000_000).optional(),
  reason: z.string().max(BILL_REASON_MAX).optional(),
});
export const answerSchema = z.object({ proposalId: id, answer: z.enum(['accept', 'refuse', 'later']), from: number.optional() });
export const orderSchema = z.object({ orgId: id, dir: z.enum(['up', 'down']) });
export const orgIdSchema = z.object({ orgId: id });
export const announceSchema = z.object({ orgId: id, text: z.string().min(1).max(ANNOUNCE_MAX) });
export const paySchema = z.object({ billId: id, from: number });

export const replySchema: z.ZodType<JobsReply> = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), reason: z.string().max(64) })]);
export const menuSchema: z.ZodType<InteractMenuView> = z.object({
  targetId: id, targetName: text, actions: z.array(z.object({ kind, orgId: id, orgName: text })).max(32),
});
export const proposalSchema: z.ZodType<ProposalView> = z.object({
  id, kind, orgName: text, gradeName: text.optional(), amount: z.number().int().optional(), reason: text.optional(),
  expiresAt: z.number(), accounts: z.array(account).max(16),
});
export const panelSchema: z.ZodType<PanelView> = z.object({
  orgs: z.array(z.object({
    id, kind: z.enum(['company', 'free', 'faction']), name: text, grade: text, boss: z.boolean(),
    onDuty: z.boolean(), canAnnounce: z.boolean(), canLeave: z.boolean(), first: z.boolean(), last: z.boolean(),
    online: z.array(z.object({ name: text, grade: text, onDuty: z.boolean() })).max(256),
    announcements: z.array(z.object({ text: z.string().max(ANNOUNCE_MAX), at: z.number() })).max(20),
  })).max(32),
  bills: z.array(z.object({ id, org: text, kind: z.enum(['invoice', 'fine']), amount: z.number().int(), reason: text, at: z.number() })).max(64),
  accounts: z.array(account).max(16),
});
