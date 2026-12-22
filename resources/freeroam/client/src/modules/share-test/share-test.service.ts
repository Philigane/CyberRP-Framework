import { eager } from '@freeroam/inversify';
import { inject, injectable, postConstruct } from 'inversify';
import { mp } from '../../mp';
import { CharacterProfileService } from '../character-profile/character-profile.service';
import { AppearanceRestore } from './appearance-restore';

/**
 * SPIKE, throwaway, tests O and P: runs the shareable version of the restore, with
 * the FreeRoam profile as its store.
 */
@eager()
@injectable()
export class ShareTestService {
  readonly restore: AppearanceRestore;

  constructor(
    @inject(CharacterProfileService)
    private readonly profiles: CharacterProfileService,
  ) {
    this.restore = new AppearanceRestore(
      {
        load: async () => {
          await this.profiles.waitForRestore();
          const profile = this.profiles.getSavedProfile();
          return profile?.options
            ? { options: profile.options, look: profile.look }
            : null;
        },
        save: ({ options, look }) =>
          this.profiles.spikeSaveOptions(options, look),
      },
      undefined,
      (message) => void this.profiles.probe(`[share] ${message}`),
    );
  }

  @postConstruct()
  private init() {
    mp.game.onInit(() => this.restore.install());
  }
}
