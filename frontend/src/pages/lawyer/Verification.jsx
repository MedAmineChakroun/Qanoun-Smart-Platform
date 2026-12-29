import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { localize } from '@/app/auth/authLogic';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import {
  confirmCode,
  correctMyProfile,
  fetchMyProfile,
} from '@/app/lawyers/lawyerApi';
import { lawyerInfoErrors } from '@/app/lawyers/lawyerInfo';
import { CODE_LENGTH, cleanCode } from '@/app/lawyers/lawyerLogic';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import LawyerFields from '@/components/auth/LawyerFields.jsx';
import LawyerStatusBadge from '@/components/lawyers/LawyerStatusBadge.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import { Button } from '@/components/ui/button';

function CodeForm({ expiresAt, onVerified, onRefresh }) {
  const { t, i18n } = useTranslation();
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState([]);
  const [left, setLeft] = useState(null);
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLeft(null);
    if (cleanCode(code).length !== CODE_LENGTH) {
      setErrors(['lawyer.err.codeFormat']);
      return;
    }
    setErrors([]);
    setSending(true);
    try {
      onVerified(await confirmCode(code));
    } catch (error) {
      setSending(false);
      if (error.attemptsLeft === 0) {
        onRefresh(error.messages); // le code ne vaut plus : la page revient à « en attente »
        return;
      }
      setErrors(error.messages ?? ['auth.err.generic']);
      setLeft(error.attemptsLeft ?? null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className={`${CARD} space-y-4`}>
      <h2>{t('lawyer.codeTitle')}</h2>
      <p className="text-sm text-gray-700">
        {t('lawyer.codeHelp', { date: formatDate(expiresAt, i18n.language) })}
      </p>
      <ErrorBanner messages={errors} />
      {left > 0 && (
        <p className="text-sm text-gray-700">
          {t('lawyer.attemptsLeft', { n: left })}
        </p>
      )}
      <FormField
        id="code"
        label="lawyer.code"
        inputMode="numeric"
        autoComplete="one-time-code"
        dir="ltr"
        placeholder="1234-5678"
        maxLength={12}
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      <Button type="submit" disabled={sending}>
        {sending ? t('lawyer.sending') : t('lawyer.confirmCode')}
      </Button>
    </form>
  );
}

function CorrectionForm({ profile, onSaved, onCancel }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    barNumber: profile.barNumber,
    section: profile.section,
    governorate: profile.governorate,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [errors, setErrors] = useState([]);
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const problems = lawyerInfoErrors(form);
    setFieldErrors(problems);
    setErrors([]);
    if (Object.keys(problems).length > 0) return;
    setSending(true);
    try {
      onSaved(await correctMyProfile(form));
    } catch (error) {
      setErrors(error.messages ?? ['auth.err.generic']);
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className={`${CARD} space-y-4`}>
      <h2>{t('lawyer.correctTitle')}</h2>
      <p className="text-sm text-gray-700">{t('lawyer.correctHelp')}</p>
      <ErrorBanner messages={errors} />
      <LawyerFields
        form={form}
        errors={fieldErrors}
        onChange={(event) =>
          setForm((previous) => ({
            ...previous,
            [event.target.name]: event.target.value,
          }))
        }
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={sending}>
          {sending ? t('lawyer.sending') : t('lawyer.sendAgain')}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('lawyer.cancel')}
        </Button>
      </div>
    </form>
  );
}

/** L'avocat connecté : où en est sa vérification, saisie du code, correction de ses informations. */
export default function Verification() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useAsync(fetchMyProfile);
  const [updated, setUpdated] = useState(null); // profil renvoyé par la dernière action
  const [notice, setNotice] = useState([]);
  const [editing, setEditing] = useState(false);
  const profile = updated ?? data;

  const show = (next) => {
    setUpdated(next);
    setNotice([]);
    setEditing(false);
  };
  const refresh = (messages) => {
    setNotice(messages);
    setUpdated(null);
    reload();
  };

  const missing = profile && !(profile.section && profile.governorate);

  return (
    <Page
      title={t('lawyer.title')}
      subtitle={t('lawyer.subtitle')}
      busy={loading && !profile}
      error={error}
    >
      {profile && (
        <>
          <section aria-live="polite" className={`${CARD} space-y-4`}>
            <ErrorBanner messages={notice} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 dir="auto">{profile.fullName}</h2>
              <LawyerStatusBadge status={profile.status} />
            </div>
            <p className="text-gray-800">
              {t(`lawyer.explain.${profile.status}`, {
                verified: formatDate(profile.verifiedAt, i18n.language),
                date: formatDate(profile.verifiedUntil, i18n.language),
              })}
            </p>
            {profile.status === 'rejected' && (
              <p
                dir="auto"
                className="whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              >
                {profile.reason}
              </p>
            )}
            {missing && profile.status !== 'verified' && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                {t('lawyer.missingInfo')}
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {[
                ['auth.barNumber', profile.barNumber],
                [
                  'lawyer.section',
                  profile.section && t(`lawyer.sections.${profile.section}`),
                ],
                [
                  'lawyer.governorate',
                  profile.governorate &&
                    t(`lawyer.governorates.${profile.governorate}`),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-gray-500">{localize(t, label)}</dt>
                  <dd className="font-medium">
                    <bdi>{value || '—'}</bdi>
                  </dd>
                </div>
              ))}
            </dl>
            {profile.status === 'verified' ? (
              <Button asChild>
                <Link to="/forum">{t('nav.goForum')}</Link>
              </Button>
            ) : (
              !editing && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  {t('lawyer.correct')}
                </Button>
              )
            )}
          </section>

          {profile.status === 'code_sent' && !editing && (
            <CodeForm
              expiresAt={profile.codeExpiresAt}
              onVerified={show}
              onRefresh={refresh}
            />
          )}
          {editing && (
            <CorrectionForm
              profile={profile}
              onSaved={show}
              onCancel={() => setEditing(false)}
            />
          )}
        </>
      )}
    </Page>
  );
}
