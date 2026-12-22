/** The CyberRP core is not loaded (or not ready yet). */
export class CyberRPUnavailable extends Error {
  constructor(message = 'CyberRP core is unavailable') {
    super(message);
    this.name = 'CyberRPUnavailable';
  }
}

/** A handle obtained from a previous core instance was used after a core reload. */
export class CyberRPStaleHandle extends Error {
  constructor(public readonly member: string) {
    super(`CyberRP handle is stale (core reloaded): ${member}`);
    this.name = 'CyberRPStaleHandle';
  }
}

/** The core exposes a different API major version than the SDK expects. */
export class CyberRPVersionMismatch extends Error {
  constructor(
    public readonly expected: number,
    public readonly got: number,
  ) {
    super(`CyberRP API major mismatch: expected ${expected}, got ${got}`);
    this.name = 'CyberRPVersionMismatch';
  }
}
