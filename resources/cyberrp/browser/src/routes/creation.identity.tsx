import { createFileRoute } from '@tanstack/react-router';
import clsx from 'clsx';
import { useEffect } from 'react';
import { useSnapshot } from 'valtio';
import { StepFrame, useStepForm } from '../components/step-form';
import { Field, TextInput } from '../components/ui';
import { useT } from '../hooks/use-t';
import { fieldErrorKey, maskBirthdate, parseCreationView } from '../lib/views';
import { ui } from '../store/ui';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function IdentityForm({
  draft,
  bodySex,
}: {
  draft: Record<string, unknown>;
  bodySex?: 'male' | 'female';
}) {
  const t = useT();
  const snap = useSnapshot(ui);
  const form = useStepForm('identity', {
    firstname: str(draft.firstname),
    lastname: str(draft.lastname),
    birthdate: str(draft.birthdate),
    sex: str(draft.sex) || bodySex || '',
  });
  // the body sex can arrive after the form is shown: applied in place
  useEffect(() => {
    if (bodySex && !form.data.sex) form.update({ sex: bodySex });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodySex]);
  const errorOf = (field: string): string | undefined => {
    const messages = snap.creationError?.fields[field];
    if (!messages) return undefined;
    return messages[0] === 'creation.error_sex_body'
      ? t('creation.error_sex_body')
      : t(fieldErrorKey(field));
  };

  return (
    <StepFrame
      stepId="identity"
      title={t('creation.identity')}
      busy={form.busy}
      onBack={(first) => void form.back(first)}
      onNext={() => void form.next()}
    >
      <div className="grid grid-cols-2 gap-5">
        <Field label={t('creation.firstname')} error={errorOf('firstname')}>
          <TextInput
            autoFocus
            maxLength={24}
            invalid={!!errorOf('firstname')}
            value={form.data.firstname}
            onChange={(e) => form.update({ firstname: e.target.value })}
          />
        </Field>
        <Field label={t('creation.lastname')} error={errorOf('lastname')}>
          <TextInput
            maxLength={24}
            invalid={!!errorOf('lastname')}
            value={form.data.lastname}
            onChange={(e) => form.update({ lastname: e.target.value })}
          />
        </Field>
      </div>
      <Field label={t('creation.birthdate')} error={errorOf('birthdate')}>
        <TextInput
          inputMode="numeric"
          placeholder={t('creation.birthdate_placeholder')}
          invalid={!!errorOf('birthdate')}
          value={form.data.birthdate}
          onChange={(e) => form.update({ birthdate: maskBirthdate(e.target.value) })}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs tracking-[0.2em] text-dim">{t('creation.sex')}</span>
        <div className="flex gap-3">
          {(['male', 'female'] as const).map((sex) => (
            <button
              key={sex}
              type="button"
              aria-pressed={form.data.sex === sex}
              onClick={() => form.update({ sex })}
              className={clsx(
                'cut-sm flex-1 border px-4 py-2.5 text-sm tracking-widest transition',
                form.data.sex === sex
                  ? 'border-neon bg-neon/10 text-neon'
                  : 'border-line text-dim hover:text-fg',
                errorOf('sex') && form.data.sex !== sex && 'border-hot',
              )}
            >
              {t(`creation.sex_${sex}`)}
            </button>
          ))}
        </div>
        {bodySex && (
          <span className="text-xs normal-case tracking-normal text-dim">
            {t('creation.sex_locked')}
          </span>
        )}
        {errorOf('sex') && (
          <span role="alert" className="text-xs normal-case tracking-normal text-hot">
            {errorOf('sex')}
          </span>
        )}
      </div>
    </StepFrame>
  );
}

function Identity() {
  const snap = useSnapshot(ui);
  const { draft, bodySex } = parseCreationView(snap.view as Record<string, unknown>);
  // a new `setView` (resume, back) restarts the form from the server's data
  return <IdentityForm key={snap.viewVersion} draft={draft} bodySex={bodySex} />;
}

export const Route = createFileRoute('/creation/identity')({ component: Identity });
