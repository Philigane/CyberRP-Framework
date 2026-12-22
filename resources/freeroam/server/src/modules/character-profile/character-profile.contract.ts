import { RpcApplyType } from '@cybermp/rpc-server';
import { zCharacterProfile } from '@freeroam/shared/character-profile';
import z from 'zod';
import { r } from '../../rpc';

export const characterProfileContract = {
  get: r.contract
    .method(RpcApplyType.REGISTER)
    .output(zCharacterProfile.nullable())
    .build(),
  save: r.contract
    .method(RpcApplyType.REGISTER)
    .input(zCharacterProfile)
    .output(z.boolean())
    .build(),
  /**
   * Diagnostic channel: the client announces the native calls it is about to
   * make, so the trail survives a game crash that kills the client console.
   */
  report: r.contract
    .method(RpcApplyType.REGISTER)
    .input(z.string().max(512))
    .output(z.boolean())
    .build(),
};
