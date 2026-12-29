import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlagIcon } from 'lucide-react';
import { COMMENT_MAX, REPORT_REASONS } from '@/app/admin/adminLogic';
import { deleteOwnMessage, reportMessage } from '@/app/forum/forumApi';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import ConfirmButton from '@/components/common/ConfirmButton.jsx';
import { Button } from '@/components/ui/button';

function ReportForm({ kind, id, onDone, onCancel }) {
  const { t } = useTranslation();
  const { busy, errors, setErrors, run } = useAction();
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!reason) {
      setErrors(['forum.err.reasonRequired']);
      return;
    }
    if (await run(() => reportMessage(kind, id, { reason, comment }))) onDone();
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="w-full space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm"
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">
          {t('forum.report.question')}
        </legend>
        {REPORT_REASONS.map((value) => (
          <label
            key={value}
            htmlFor={`reason-${kind}-${id}-${value}`}
            className="flex items-center gap-2"
          >
            <input
              id={`reason-${kind}-${id}-${value}`}
              type="radio"
              name={`reason-${kind}-${id}`}
              value={value}
              checked={reason === value}
              onChange={() => {
                setReason(value);
                setErrors([]);
              }}
            />
            {t(`forum.report.reasons.${value}`)}
          </label>
        ))}
      </fieldset>
      <FormField
        id={`comment-${kind}-${id}`}
        multiline
        rows={2}
        dir="auto"
        label="forum.report.comment"
        maxLength={COMMENT_MAX}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      <ErrorBanner messages={errors} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" disabled={busy}>
          {t('forum.report.submit')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t('lawyer.cancel')}
        </Button>
      </div>
    </form>
  );
}

/**
 * Sous chaque message du forum, pour une personne connectée : supprimer le sien, signaler celui d'un autre.
 * `kind` : questions | answers.
 */
export default function MessageActions({ kind, message, onDeleted }) {
  const { t } = useTranslation();
  const { busy, errors, run } = useAction();
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);

  if (message.mine)
    return (
      <div className="mt-4 space-y-3">
        <ErrorBanner messages={errors} />
        <ConfirmButton
          label={t('forum.delete.open')}
          question={t(
            kind === 'questions'
              ? 'forum.delete.askQuestion'
              : 'forum.delete.ask',
          )}
          busy={busy}
          onConfirm={() =>
            run(async () => {
              await deleteOwnMessage(kind, message.id);
              onDeleted();
            })
          }
        />
      </div>
    );

  if (reported)
    return (
      <p role="status" className="mt-4 text-sm text-gray-600">
        {t('forum.report.done')}
      </p>
    );

  return (
    <div className="mt-4 flex justify-end">
      {reporting ? (
        <ReportForm
          kind={kind}
          id={message.id}
          onDone={() => setReported(true)}
          onCancel={() => setReporting(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setReporting(true)}
          className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 hover:underline"
        >
          <FlagIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {t('forum.report.open')}
        </button>
      )}
    </div>
  );
}
