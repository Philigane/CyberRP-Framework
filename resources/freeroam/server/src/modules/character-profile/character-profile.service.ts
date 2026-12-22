import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type CharacterProfile,
  type ReplicatedAppearance,
  zCharacterProfile,
} from '@freeroam/shared/character-profile';
import { inject, injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';
import { LoggerService } from '../logger/logger.service';

type UnknownRecord = Record<string, unknown>;

type DecodedProperty = {
  meshType: number;
  isEnabed: boolean;
  pathToMesh: string;
  appearanceHash: string;
  chunkMask: string;
};

type DecodedWeight = {
  targetHash: string;
  regionHash: string;
  weight: number;
};

type DecodedAppearance = {
  skinneds: DecodedProperty[];
  garments: DecodedProperty[];
  morphs: DecodedProperty[];
  weights: DecodedWeight[];
};

@injectable()
export class CharacterProfileService {
  // CyberMP scans its `data` directory for platform data/resources. Keep user
  // profiles in a dedicated server-root directory instead.
  private readonly directory = join(process.cwd(), 'character-profiles');

  constructor(@inject(LoggerService) private readonly logger: LoggerService) {}

  @postConstruct()
  private init() {
    this.logger.setContext('CharacterProfileService');
    mp.events.on('playerAppearanceChange', (playerId, data) => {
      // The payload shape published by `@cybermp/server-types` does not match
      // what the running server delivers: reading `data.skinneds.length` threw
      // a TypeError and aborted the handler. The payload is now inspected
      // defensively and stored exactly as it was received.
      try {
        this.handleAppearanceChange(playerId, data);
      } catch (error) {
        this.logger.error(
          'Could not handle the player appearance change',
          error instanceof Error ? error.message : String(error),
        );
      }
    });
  }

  private handleAppearanceChange(playerId: number, data: unknown): void {
    const keys = this.describeKeys(data);
    const counts: Record<string, number> = {};
    if (Array.isArray(data)) {
      data.forEach((group, index) => {
        if (Array.isArray(group)) counts[index] = group.length;
      });
    }

    const decoded = this.decodePayload(data);

    this.logger.info('CyberMP reported a player appearance change', {
      playerId,
      payloadType: this.describeType(data),
      keys,
      counts,
      meshTypes: decoded
        ? {
            skinneds: this.meshTypeHistogram(decoded.skinneds),
            garments: this.meshTypeHistogram(decoded.garments),
            morphs: this.meshTypeHistogram(decoded.morphs),
          }
        : undefined,
      sample: this.preview(data),
    });

    void this.storeReplicatedAppearance(playerId, data, decoded).catch(
      (error) => {
        this.logger.warn(
          'Could not store the replicated appearance reported by CyberMP',
          error,
        );
      },
    );
  }

  /**
   * The payload is a positional array of four groups:
   * `[skinneds, garments, morphs, weights]`. Each entry of the three first
   * groups is a tuple `[meshType, isEnabled, pathToMesh, appearanceHash,
   * chunkMask]`.
   */
  private decodePayload(data: unknown) {
    if (!Array.isArray(data) || data.length < 4) return undefined;

    const groups = data as unknown[];
    const properties = (group: unknown) =>
      (Array.isArray(group) ? group : [])
        .filter((entry): entry is unknown[] => Array.isArray(entry))
        .map((entry) => ({
          meshType: Number(entry[0] ?? 0),
          isEnabed: Boolean(entry[1]),
          pathToMesh: this.serializeHash(entry[2]),
          appearanceHash: this.serializeHash(entry[3]),
          chunkMask: this.serializeHash(entry[4]),
        }));
    const weights = (group: unknown) =>
      (Array.isArray(group) ? group : [])
        .filter((entry): entry is unknown[] => Array.isArray(entry))
        .map((entry) => ({
          targetHash: this.serializeHash(entry[0]),
          regionHash: this.serializeHash(entry[1]),
          weight: Number(entry[2] ?? 0),
        }));

    return {
      skinneds: properties(groups[0]),
      garments: properties(groups[1]),
      morphs: properties(groups[2]),
      weights: weights(groups[3]),
    };
  }

  private meshTypeHistogram(
    entries: Array<{ meshType: number }>,
  ): Record<string, number> {
    const histogram: Record<string, number> = {};
    for (const entry of entries) {
      const key = String(entry.meshType);
      histogram[key] = (histogram[key] ?? 0) + 1;
    }
    return histogram;
  }

  async get(playerId: number, ip: string): Promise<CharacterProfile | null> {
    try {
      const raw = await readFile(this.profilePath(ip), 'utf8');
      return zCharacterProfile.parse(JSON.parse(raw));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      // Migrate an existing session-ID profile the first time this IP connects.
      try {
        const raw = await readFile(this.legacyProfilePath(playerId), 'utf8');
        const profile = zCharacterProfile.parse(JSON.parse(raw));
        await this.writeProfile(ip, profile);
        return profile;
      } catch (legacyError) {
        if ((legacyError as NodeJS.ErrnoException).code === 'ENOENT')
          return null;
        throw legacyError;
      }
    }
  }

  async save(
    _playerId: number,
    ip: string,
    profile: CharacterProfile,
  ): Promise<void> {
    const validProfile = zCharacterProfile.parse(profile);
    // The replicated payload is owned by the server: keep the last one it
    // received so a client side save never drops it.
    const stored = await this.readProfile(ip);
    const merged: CharacterProfile = {
      ...validProfile,
      replicated: validProfile.replicated ?? stored?.replicated,
    };
    await this.writeProfile(ip, merged);
  }

  /**
   * Diagnostic channel used by the client. The client announces every native
   * call it is about to make, so the trail survives a game crash that kills
   * the client console before it can be read.
   */
  report(playerId: number, _ip: string, message: string): void {
    this.logger.info(`Client diagnostic [${playerId}]: ${message}`);
  }

  private async storeReplicatedAppearance(
    playerId: number,
    data: unknown,
    decoded?: DecodedAppearance,
  ): Promise<void> {
    const ip = this.getPlayerIp(playerId);
    if (!ip) {
      this.logger.warn(
        `Received an appearance change for player ${playerId} without a known IP address`,
      );
      return;
    }

    const incoming: ReplicatedAppearance = {
      keys: this.describeKeys(data),
      payload: this.serializable(data),
      ...(decoded ?? {}),
      receivedAt: new Date().toISOString(),
    };

    const stored = await this.readProfile(ip);
    // The game publishes the payload group by group: the skinneds, then the
    // garments, then the morphs, then the weights. Storing the last payload
    // as it is received would drop the groups that were published before it.
    // The groups are merged instead: the last one published for a category
    // is the current state of that category.
    const replicated = this.mergeReplicated(stored?.replicated, incoming);
    const profile: CharacterProfile = {
      ...(stored ?? {}),
      version: 2,
      replicated,
      savedAt: new Date().toISOString(),
    };
    await this.writeProfile(ip, profile);

    this.logger.info('Stored the appearance reported by CyberMP', {
      playerId,
      keys: replicated.keys,
      counts: {
        skinneds: replicated.skinneds?.length ?? 0,
        garments: replicated.garments?.length ?? 0,
        morphs: replicated.morphs?.length ?? 0,
        weights: replicated.weights?.length ?? 0,
      },
      reconciliation: this.reconcile(stored?.appearance, replicated),
    });
  }

  /**
   * Merges two replicated payloads, group by group. The game publishes the
   * skinneds, the garments, the morphs and the weights in separate payloads:
   * the last payload received only holds the group it carries.
   */
  private mergeReplicated(
    stored: ReplicatedAppearance | undefined,
    incoming: ReplicatedAppearance,
  ): ReplicatedAppearance {
    if (!stored) return incoming;
    const latest = <T>(
      previous: T[] | undefined,
      current: T[] | undefined,
    ): T[] | undefined => {
      if (current && current.length > 0) return current;
      return previous;
    };
    return {
      ...incoming,
      skinneds: latest(stored.skinneds, incoming.skinneds),
      garments: latest(stored.garments, incoming.garments),
      morphs: latest(stored.morphs, incoming.morphs),
      weights: latest(stored.weights, incoming.weights),
    };
  }

  /**
   * Compares the CyberMP payload with the snapshot captured on the client.
   * The comparison tells whether the payload describes the whole appearance
   * or only the changed part of it.
   */
  private reconcile(
    snapshot: CharacterProfile['appearance'],
    replicated: ReplicatedAppearance,
  ) {
    if (!snapshot) {
      return { status: 'no-client-snapshot', snapshotComponents: 0 } as const;
    }
    const entries = [
      ...(replicated.skinneds ?? []),
      ...(replicated.garments ?? []),
      ...(replicated.morphs ?? []),
    ];
    if (entries.length === 0) {
      return { status: 'unexpected-payload-shape' } as const;
    }

    let matched = 0;
    let enabledMismatch = 0;
    const unmatched: string[] = [];
    for (const entry of entries) {
      const match = this.matchSnapshotEntry(snapshot, entry);
      if (match) {
        matched++;
        if (match.enabled !== entry.isEnabed) enabledMismatch++;
      } else {
        unmatched.push(`${entry.appearanceHash} / ${entry.pathToMesh}`);
      }
    }

    return {
      status: matched === entries.length ? 'complete' : 'partial',
      snapshotComponents: snapshot.components.length,
      replicatedEntries: entries.length,
      matchedEntries: matched,
      unmatchedEntries: unmatched.length,
      enabledMismatch,
      unmatched: unmatched.slice(0, 5),
    } as const;
  }

  /**
   * A replicated entry carries the hash of the appearance name and the hash of
   * the mesh path. The appearance hash is a CName hash (FNV-1a 64) of the
   * appearance name, which the snapshot stores as a string: recomputing it
   * here links the entry to the snapshot component it describes.
   */
  private matchSnapshotEntry(
    snapshot: NonNullable<CharacterProfile['appearance']>,
    entry: { appearanceHash: string; pathToMesh: string; isEnabed: boolean },
  ) {
    const { appearanceHash, pathToMesh } = entry;
    if (!appearanceHash && !pathToMesh) return undefined;

    return snapshot.components.find((component) => {
      if (component.appearanceName) {
        const candidates = this.hashCandidates(component.appearanceName);
        if (candidates.includes(appearanceHash)) return true;
      }
      if (component.meshPath) {
        const candidates = this.hashCandidates(component.meshPath);
        if (candidates.includes(pathToMesh)) return true;
      }
      return false;
    });
  }

  private hashCandidates(value: string): string[] {
    const candidates: string[] = [];
    for (const hash of [
      this.tryHash(() => mp.hashes.cname(value)),
      this.tryHash(() => mp.hashes.resref(value)),
      this.tryHash(() => mp.hashes.tweakdbid(value)),
    ]) {
      if (hash && !candidates.includes(hash)) candidates.push(hash);
    }
    return candidates;
  }

  private tryHash(hash: () => bigint | number): string | undefined {
    try {
      return this.serializeHash(hash());
    } catch {
      return undefined;
    }
  }

  /**
   * The hashes travel as JavaScript numbers, so they are rounded to the
   * nearest double on the way. A hash computed here is normalized the same
   * way, which makes the two comparable even though the payload lost the
   * last bits of the original 64 bit values.
   */
  private serializeHash(hash: unknown): string {
    if (typeof hash === 'bigint') {
      return BigInt(Math.trunc(Number(hash))).toString();
    }
    if (typeof hash === 'number' && Number.isFinite(hash)) {
      return BigInt(Math.trunc(hash)).toString();
    }
    if (typeof hash === 'string') return hash;
    return '';
  }

  private isRecord(value: unknown): value is UnknownRecord {
    return typeof value === 'object' && value !== null;
  }

  private describeKeys(data: unknown): string[] {
    if (!this.isRecord(data)) return [];
    try {
      return Object.keys(data);
    } catch {
      return [];
    }
  }

  private describeType(data: unknown): string {
    if (data === null) return 'null';
    if (Array.isArray(data)) return 'array';
    return typeof data;
  }

  /** Short, printable preview of the payload, safe to log. */
  private preview(data: unknown): unknown {
    try {
      const text = JSON.stringify(data);
      if (!text) return String(data);
      return text.slice(0, 1500);
    } catch {
      return this.describeType(data);
    }
  }

  /** The payload as it can be written to the profile file. */
  private serializable(data: unknown): unknown {
    try {
      return JSON.parse(JSON.stringify(data)) as unknown;
    } catch {
      return this.describeType(data);
    }
  }

  private getPlayerIp(playerId: number): string | undefined {
    try {
      return mp.players.at(playerId)?.ip;
    } catch {
      return undefined;
    }
  }

  private async readProfile(ip: string): Promise<CharacterProfile | null> {
    try {
      const raw = await readFile(this.profilePath(ip), 'utf8');
      return zCharacterProfile.parse(JSON.parse(raw));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      this.logger.warn('Could not read the stored character profile', error);
      return null;
    }
  }

  private async writeProfile(
    ip: string,
    profile: CharacterProfile,
  ): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const destination = this.profilePath(ip);
    const temporary = `${destination}.tmp`;
    await writeFile(temporary, JSON.stringify(profile, null, 2), 'utf8');
    await rename(temporary, destination);
  }

  private profilePath(ip: string) {
    const normalizedIp = ip.trim().toLowerCase();
    if (!normalizedIp) {
      throw new Error('CyberMP did not provide a player IP address');
    }
    // Keep raw addresses out of filenames while producing a stable per-IP key.
    const key = createHash('sha256').update(normalizedIp).digest('hex');
    return join(this.directory, `ip-${key}.json`);
  }

  private legacyProfilePath(playerId: number) {
    if (!Number.isSafeInteger(playerId) || playerId < 0) {
      throw new Error(`Invalid CyberMP player ID: ${playerId}`);
    }
    return join(this.directory, `player-${playerId}.json`);
  }
}
