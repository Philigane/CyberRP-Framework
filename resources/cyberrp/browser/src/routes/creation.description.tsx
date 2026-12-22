import { createFileRoute } from '@tanstack/react-router';
import { useSnapshot } from 'valtio';
import { StepFrame, useStepForm } from '../components/step-form';
import { Field, TextArea } from '../components/ui';
import { useT } from '../hooks/use-t';
import { fieldErrorKey, parseCreationView } from '../lib/views';
import { ui } from '../store/ui';

const MAX_LENGTH = 1000;

function DescriptionForm({ draft }: { draft: Record<string, unknown> }) {
  const t = useT();
  const snap = useSnapshot(ui);
  const form = useStepForm('description', {
    description: typeof draft.description === 'string' ? draft.description : '',
  });
  const error = snap.creationError?.fields.description
    ? t(fieldErrorKey('description'))
    : undefined;

  return (
    <StepFrame
      stepId="description"
      title={t('creation.description')}
      busy={form.busy}
      onBack={(first) => void form.back(first)}
      onNext={() => void form.next()}
    >
      <Field
        label={t('creation.description_label')}
        error={error}
        hint={`${form.data.description.length} / ${MAX_LENGTH}`}
      >
        <TextArea
          autoFocus
          rows={9}
          maxLength={MAX_LENGTH}
          invalid={!!error}
          placeholder={t('creation.description_placeholder')}
          value={form.data.description}
          onChange={(e) => form.update({ description: e.target.value })}
        />
      </Field>
    </StepFrame>
  );
}

function Description() {
  const snap = useSnapshot(ui);
  const { draft } = parseCreationView(snap.view as Record<string, unknown>);
  return <DescriptionForm key={snap.viewVersion} draft={draft} />;
}

export const Route = createFileRoute('/creation/description')({ component: Description });
