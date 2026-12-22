import type { InferRouterInputs } from '@cybermp/rpc-router/server';
import type { RpcServerContext } from '@cybermp/rpc-server';
import { eager } from '@freeroam/inversify';
import { inject, injectable, postConstruct } from 'inversify';
import { r } from '../../rpc';
import { characterProfileContract } from './character-profile.contract';
import { CharacterProfileService } from './character-profile.service';

type ContractInputs = InferRouterInputs<typeof characterProfileContract>;

@eager()
@injectable()
export class CharacterProfileController {
  constructor(
    @inject(CharacterProfileService)
    private readonly profiles: CharacterProfileService,
  ) {}

  private get(context: RpcServerContext) {
    return this.profiles.get(context.player.id, context.player.ip);
  }

  private async save(context: RpcServerContext<ContractInputs['save']>) {
    await this.profiles.save(
      context.player.id,
      context.player.ip,
      context.data,
    );
    return true;
  }

  private report(context: RpcServerContext<ContractInputs['report']>) {
    this.profiles.report(context.player.id, context.player.ip, context.data);
    return true;
  }

  @postConstruct()
  private init() {
    r.implement<typeof characterProfileContract>(characterProfileContract, {
      get: this.get.bind(this),
      save: this.save.bind(this),
      report: this.report.bind(this),
    });
  }
}
