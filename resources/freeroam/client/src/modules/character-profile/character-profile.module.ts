import { ContainerModule } from 'inversify';
import { ShareTestService } from '../share-test/share-test.service';
import { AppearanceCopiesService } from './appearance-copies.service';
import { CharacterProfileService } from './character-profile.service';
import { EditorPatchState } from './editor-patch-state';

export const CharacterProfileModule = new ContainerModule(({ bind }) => {
  bind(EditorPatchState).toSelf().inSingletonScope();
  bind(CharacterProfileService).toSelf().inSingletonScope();
  bind(AppearanceCopiesService).toSelf().inSingletonScope();
  bind(ShareTestService).toSelf().inSingletonScope();
});
