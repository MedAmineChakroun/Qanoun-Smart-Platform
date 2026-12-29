import { useTranslation } from 'react-i18next';

/** Aucun service d'envoi branché : l'administrateur doit savoir que les e-mails ne partent pas. */
export default function EmailModeNotice({ mode }) {
  const { t } = useTranslation();
  if (mode === 'smtp') return null;
  return (
    <p
      role="note"
      className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
    >
      {t(mode === 'dossier' ? 'admin.email.folder' : 'admin.email.none')}
    </p>
  );
}
