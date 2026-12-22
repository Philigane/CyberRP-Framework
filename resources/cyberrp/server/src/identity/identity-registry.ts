import type { IdentityProvider } from '@cyberrp/sdk/types';

export class IdentityRegistry {
  private readonly providers = new Map<
    string,
    { provider: IdentityProvider; owner: string }
  >();

  register(p: IdentityProvider, owner: string): void {
    if (this.providers.has(p.name)) {
      throw new Error(`Identity provider "${p.name}" is already registered`);
    }
    this.providers.set(p.name, { provider: p, owner });
  }

  unregisterOwner(owner: string): void {
    for (const [name, e] of this.providers) {
      if (e.owner === owner) this.providers.delete(name);
    }
  }

  get(name: string): IdentityProvider | undefined {
    return this.providers.get(name)?.provider;
  }
}
