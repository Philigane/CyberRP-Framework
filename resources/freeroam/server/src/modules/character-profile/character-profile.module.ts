import { ContainerModule } from 'inversify';
import { CharacterProfileController } from './character-profile.controller';
import { CharacterProfileService } from './character-profile.service';

export const CharacterProfileModule = new ContainerModule(({ bind }) => {
  bind(CharacterProfileController).toSelf().inSingletonScope();
  bind(CharacterProfileService).toSelf().inSingletonScope();
});
