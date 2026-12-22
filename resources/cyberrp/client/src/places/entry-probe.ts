// Diagnostic (2026-12-13): the first sit of a session sometimes plays a T-pose. Logs, for a few
// seconds after a local place entry, whether the place's clips are loaded (duration > 0).
const clips: Record<string, string[]> = {
  bench: ['stand__2h_on_sides__01__to__sit_chair__2h_on_lap__01__turn180r__01', 'sit_chair__2h_on_lap__01'],
  couch: ['stand__2h_on_sides__01__to__sit_chair__2h_on_lap__01__turn180r__01', 'sit_chair__2h_on_lap__01'],
  rail: ['stand__2h_on_sides__01__to__stand_rail_lean0__2h_on_rail__01__turn0__01', 'stand_rail_lean0__2h_on_rail__01'],
  wall: ['player_johnny__stand_wall_lean270__arms_crossed_front__01'],
  wall_back: ['player_johnny__stand_wall_lean270__arms_crossed_front__01'],
};
export const probeTimes = [0, 250, 1000, 2500];

export function placeKind(workspot: string) {
  return workspot.split('\\').pop()?.replace(/\.workspot$/, '') ?? '';
}

export function createEntryProbe<A>(d: {
  duration(actor: A, clip: string): number;
  inWorkspot(actor: A): boolean | undefined;
  later(ms: number, run: () => void): void;
  log(message: string): void;
}) {
  let entries = 0;
  return function probe(actor: A, workspot: string) {
    const kind = placeKind(workspot);
    const names = clips[kind];
    if (!names) return;
    const entry = ++entries;
    for (const ms of probeTimes) d.later(ms, () => {
      try {
        const loaded = names.map(name => `${name.slice(-28)}=${d.duration(actor, name).toFixed(2)}`).join(' ');
        d.log(`CyberRP: [place probe] entry ${entry} ${kind} +${ms}ms workspot=${d.inWorkspot(actor)} ${loaded}`);
      } catch (error) { d.log(`CyberRP: [place probe] failed ${String(error)}`); }
    });
  };
}
