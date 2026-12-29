import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { noteError } from '@/app/lawyers/lawyerLogic';
import FormField from '@/components/auth/FormField.jsx';
import { Button } from '@/components/ui/button';

/** Motif écrit de 10 à 500 caractères. `prefix` : clés `label`, `hint` et `submit`. */
export default function ReasonForm({ id, prefix, onSubmit, onCancel, busy }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const problem = noteError(text);
    setError(problem);
    if (!problem) onSubmit(text);
  };

  return (
    <form onSubmit={submit} noValidate className="w-full space-y-3">
      <FormField
        id={id}
        multiline
        rows={3}
        dir="auto"
        label={`${prefix}.label`}
        hint={`${prefix}.hint`}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError('');
        }}
        error={error}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" disabled={busy}>
          {t(`${prefix}.submit`)}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t('lawyer.cancel')}
        </Button>
      </div>
    </form>
  );
}
