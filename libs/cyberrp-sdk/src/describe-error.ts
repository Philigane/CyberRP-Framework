/**
 * A readable line for a caught value. The game console prints an Error (and
 * most native exceptions) as `{ }`, which hides what failed; an RpcError
 * also carries its validation issues in `data`.
 */
export function describeError(err: unknown): string {
  if (err === null || typeof err !== 'object') return String(err);
  const e = err as { name?: unknown; message?: unknown; code?: unknown; data?: unknown; stack?: unknown };
  const parts: string[] = [];
  if (typeof e.name === 'string') parts.push(e.name);
  if (typeof e.code === 'string') parts.push(`[${e.code}]`);
  if (typeof e.message === 'string' && e.message) parts.push(e.message);
  if (e.data !== undefined) parts.push(describeData(e.data));
  if (parts.length === 0) parts.push(safeJson(err));
  if (typeof e.stack === 'string') parts.push(`\n${e.stack}`);
  return parts.join(' ');
}

/**
 * `data` can carry anything (driver parameters, user input): only a known
 * shape is printed in full, validation issues reduced to path, code and
 * message; any other value shows its keys or its type, never its values.
 */
function describeData(data: unknown): string {
  if (data === null || typeof data !== 'object') return `data<${data === null ? 'null' : typeof data}>`;
  const issues = (data as { issues?: unknown }).issues;
  if (Array.isArray(issues)) {
    return safeJson({
      issues: issues.map((i) => {
        const { path, code, message } = (i ?? {}) as Record<string, unknown>;
        return { path, code, message };
      }),
    });
  }
  return `data{${Object.keys(data).join(',')}}`;
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
