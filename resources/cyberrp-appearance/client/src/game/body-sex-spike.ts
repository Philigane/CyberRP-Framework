/**
 * Workstream D — instrumented trigger for the body sex spike.
 *
 * TEMPORARY developer tool, to be removed when the sex choice is in the
 * creation flow. It is registered as the client console command `bodysex`:
 *
 *   bodysex probe    — logs what the game says, without changing anything
 *   bodysex male     — asks for a male body
 *   bodysex female   — asks for a female body
 *
 * The switch itself is only done while the native mirror editor is open (the
 * state calls of the customization system wipe the character outside of it):
 * when the editor is not open, the command asks for the pending switch and
 * opens the editor; the switch is then applied when the editor's puppet is
 * ready (`editor-session.ts`, `editor.onReady`).
 *
 * Every step is logged, with the answer of the game before and after, so the
 * in-game test leaves a trace in the client log.
 */

import { applyBodySex, gameBodySexIo, requestBodySex, type BodySex, type BodySexResult } from './body-sex';
import { mp } from './mp';

/** What the command asked for, read without touching the game. */
export type BodySexSpikePlan =
  | { action: 'probe' }
  | { action: 'flip'; sex: BodySex }
  | { action: 'help'; reason: string };

/** Reads the argument of the console command. */
export function planBodySexSpike(args: string[]): BodySexSpikePlan {
  const raw = (args[0] ?? '').trim().toLowerCase();
  if (raw === '' || raw === 'probe') return { action: 'probe' };
  if (raw === 'male' || raw === 'm') return { action: 'flip', sex: 'male' };
  if (raw === 'female' || raw === 'f') return { action: 'flip', sex: 'female' };
  return { action: 'help', reason: `unknown argument "${raw}"` };
}

export const BODY_SEX_SPIKE_HELP =
  'bodysex probe | bodysex male | bodysex female';

export interface BodySexSpikeDeps {
  /** The client console commands of the game. */
  commands: { add(name: string, callback: (id: number, args: string[]) => void): void };
  /** The native mirror editor. */
  editor: { isOpen(): boolean; open(): Promise<number> };
  /** Asks for a switch, to be applied when the editor is ready. */
  request(sex: BodySex): void;
  /** Switches right away: only used when the editor is already open. */
  applyNow(sex: BodySex): BodySexResult;
  /** What the game says about the body, one line per fact. */
  probe(): string[];
  log(message: string): void;
}

/** Registers the `bodysex` command. */
export function registerBodySexSpike(deps: BodySexSpikeDeps): void {
  const say = (message: string): void => deps.log(`CyberRP appearance: bodysex — ${message}`);
  deps.commands.add('bodysex', (_id, args) => {
    const plan = planBodySexSpike(args);
    if (plan.action === 'help') {
      say(`${plan.reason}; usage: ${BODY_SEX_SPIKE_HELP}`);
      return;
    }
    if (plan.action === 'probe') {
      say('probe');
      for (const line of deps.probe()) say(line);
      return;
    }
    if (deps.editor.isOpen()) {
      // The editor is open: the switch can be done now, in the only place
      // where it is safe.
      say(`the mirror editor is open: the body goes to ${plan.sex}`);
      const result = deps.applyNow(plan.sex);
      for (const line of result.log) say(line);
      say(`after: ${result.after ?? 'unknown'}`);
      return;
    }
    // The editor is not open: the switch waits for it, the editor is opened.
    deps.request(plan.sex);
    say(`the mirror editor is not open: the body goes to ${plan.sex} as soon as it is`);
    deps.editor.open().then(
      (tries) => say(`the mirror editor is open (${tries} tries): the switch is applied when the puppet is ready`),
      (error) => say(`opening the mirror editor failed: ${String(error)}`),
    );
  });
}

interface NativeSystem {
  IsTransgenderAllowed(): boolean;
  HasCharacterCustomizationComponent(entity: unknown): boolean;
}

interface NativePuppet {
  GetBodyType(): string;
  GetResolvedGenderName(): string;
}

/**
 * What the game says about the body of V. Every call is guarded: a call that
 * throws must not break the command.
 */
export function bodySexProbe(editorOpen: boolean): string[] {
  const lines: string[] = [];
  const system = (): unknown =>
    mp.game.ScriptGameInstance.GetCharacterCustomizationSystem();
  const player = (): unknown => {
    const game = mp.game as unknown as { GetPlayer?: () => unknown };
    return game.GetPlayer?.();
  };
  try {
    const state = (system() as { GetState(): { IsBodyGenderMale(): boolean } }).GetState();
    lines.push(`state: IsBodyGenderMale = ${state.IsBodyGenderMale()}`);
  } catch (error) {
    lines.push(`state: unreadable (${String(error)})`);
  }
  try {
    lines.push(
      `game: IsTransgenderAllowed = ${(system() as NativeSystem).IsTransgenderAllowed()}`,
    );
  } catch (error) {
    lines.push(`game: IsTransgenderAllowed unreadable (${String(error)})`);
  }
  try {
    const puppet = player();
    lines.push(`game: HasCharacterCustomizationComponent(player) = ${(system() as NativeSystem).HasCharacterCustomizationComponent(puppet)}`);
    const p = puppet as NativePuppet;
    lines.push(`puppet: GetBodyType = ${p.GetBodyType()}`);
    lines.push(`puppet: GetResolvedGenderName = ${p.GetResolvedGenderName()}`);
  } catch (error) {
    lines.push(`puppet: unreadable (${String(error)})`);
  }
  lines.push(`editor: open = ${editorOpen}`);
  return lines;
}
