import type { Vector3 } from '@cyberrp/sdk/types';

type TravelPort = {
  move(): void;
  current(): boolean;
  blocked(): boolean;
  position(): Vector3 | undefined;
  loading(): boolean;
  now(): number;
  wait(): Promise<void>;
  log(message: string): void;
};
export async function travel(d: TravelPort, target: Vector3, rescue = false) {
  const start = d.now();
  const dist = (p: Vector3) =>
    Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z);
  const from = d.position();
  let call = 0,
    native = 0,
    last = start,
    stable = false;
  const report = (status: string) =>
    d.log(
      'CyberRP: teleport timing ' +
        (rescue ? 'rescue ' : '') +
        status +
        ' distance=' +
        (from ? dist(from).toFixed(1) : '?') +
        'm call=' +
        call +
        'ms native=' +
        native +
        'ms total=' +
        (d.now() - start) +
        'ms',
    );
  if (!d.current()) return;
  if (!rescue && d.blocked()) {
    report('blocked');
    return;
  }
  const before = d.now();
  d.move();
  call = d.now() - before;
  last = d.now();
  report('sent');
  let loading = d.loading();
  while (d.now() - start < 12000) {
    await d.wait();
    if (!d.current()) {
      report('cancelled');
      return;
    }
    const now = d.now();
    if (loading) native += now - last;
    last = now;
    loading = d.loading();
    const p = loading ? undefined : d.position();
    if (p && dist(p) <= 6) {
      if (stable || rescue) {
        report('arrived');
        return { x: p.x, y: p.y, z: p.z };
      }
      stable = true;
    } else stable = false;
  }
  report('timeout');
}
