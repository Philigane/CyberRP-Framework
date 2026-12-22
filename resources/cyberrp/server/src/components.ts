type Resources = {
  getTOML(name: string): string;
  getState(name: string): number | string;
};
export function inspectComponents(resources: Resources) {
  function manifest(name: string) {
    try {
      return (resources.getTOML(name) || '').replace(/^\s*#.*$/gm, '');
    } catch {
      return '';
    }
  }
  // CyberMP's getTOML returns the parsed manifest as JSON; a raw TOML text is still accepted.
  const version = (raw: string): string | undefined => {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'version' in parsed && typeof parsed.version === 'string') return parsed.version;
    } catch { /* not JSON: read it as TOML */ }
    return /^\s*version\s*=\s*["']([^"']+)["']/m.exec(raw)?.[1];
  };
  const expected = version(manifest('cyberrp'));
  const errors: string[] = [];
  if (!expected) errors.push('cyberrp: version');
  for (const name of ['cyberrp-appearance', 'cyberrp-origins', 'cyberrp-itp']) {
    const raw = manifest(name);
    if (!raw.trim()) {
      errors.push(name + ': missing');
      continue;
    }
    try {
      if (
        !['2', 'running'].includes(
          String(resources.getState(name)).toLowerCase(),
        )
      )
        errors.push(name + ': stopped');
    } catch {
      errors.push(name + ': state');
    }
    const actual = version(raw);
    if (!actual) errors.push(name + ': version');
    else if (expected && actual !== expected)
      errors.push(name + ': ' + actual + ' != ' + expected);
  }
  if (!/immersive_third_person\.archive["']/.test(manifest('hotreload')))
    errors.push('hotreload: ITP archive');
  return errors;
}
