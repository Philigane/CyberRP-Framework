import type { CreationStepDef } from '@cyberrp/sdk/types';

/** Creation steps contributed by the core and by extensions, tied to an owner. */
export class StepRegistry {
  private readonly steps = new Map<
    string,
    { def: CreationStepDef; owner: string }
  >();

  register(def: CreationStepDef, owner: string): void {
    if (this.steps.has(def.id)) {
      throw new Error(`Creation step "${def.id}" is already registered`);
    }
    this.steps.set(def.id, { def, owner });
  }

  unregisterOwner(owner: string): void {
    for (const [id, entry] of this.steps) {
      if (entry.owner === owner) this.steps.delete(id);
    }
  }

  /** the resource that registered the step ('core' for the core steps) */
  ownerOf(id: string): string | undefined {
    return this.steps.get(id)?.owner;
  }

  get(id: string): CreationStepDef | undefined {
    return this.steps.get(id)?.def;
  }

  /** Sorted by `order`, then by `id`. */
  ordered(): CreationStepDef[] {
    return [...this.steps.values()]
      .map((e) => e.def)
      .sort(
        (a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      );
  }
}
