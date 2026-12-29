import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Action définitive en deux temps : le bouton, puis la question avec « oui » et « annuler ». */
export default function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
  busy,
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="text-red-700"
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  return (
    <div
      role="alertdialog"
      aria-label={question}
      className="flex w-full flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      <p className="grow">{question}</p>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={busy}
        onClick={async () => {
          await onConfirm();
          setAsking(false);
        }}
      >
        {confirmLabel ?? label}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="text-gray-800"
        onClick={() => setAsking(false)}
      >
        {t('lawyer.cancel')}
      </Button>
    </div>
  );
}
