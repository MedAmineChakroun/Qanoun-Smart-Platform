import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  fetchNewsletter,
  removeSubscriber,
  sendNewsletter,
} from '@/app/admin/adminApi';
import { newsletterErrors, saveCsv, toCsv } from '@/app/admin/adminLogic';
import { parseExpiry } from '@/app/auth/authLogic';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import EmailModeNotice from '@/components/admin/EmailModeNotice.jsx';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import FormField from '@/components/auth/FormField.jsx';
import ConfirmButton from '@/components/common/ConfirmButton.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import { Button } from '@/components/ui/button';

const DAILY_LIMIT = 300; // offre gratuite de Brevo ; Gmail : environ 500

function Composer({ confirmed, disabled }) {
  const { t } = useTranslation();
  const { busy, errors, run } = useAction();
  const [form, setForm] = useState({ subject: '', body: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [asking, setAsking] = useState(false);
  const [queued, setQueued] = useState(null);

  const update = (event) => {
    setForm((old) => ({ ...old, [event.target.name]: event.target.value }));
    setAsking(false);
    setQueued(null);
  };
  const review = (event) => {
    event.preventDefault();
    const problems = newsletterErrors(form);
    setFieldErrors(problems);
    setAsking(Object.keys(problems).length === 0);
  };
  const send = () =>
    run(async () => {
      const result = await sendNewsletter(form);
      setQueued(result?.queued ?? 0);
      setForm({ subject: '', body: '' });
      setAsking(false);
    });

  return (
    <form onSubmit={review} noValidate className={`${CARD} space-y-4`}>
      <h2>{t('admin.letter.write')}</h2>
      <FormField
        id="subject"
        dir="auto"
        label="admin.letter.subject"
        value={form.subject}
        onChange={update}
        error={fieldErrors.subject}
      />
      <FormField
        id="body"
        multiline
        rows={10}
        dir="auto"
        label="admin.letter.body"
        hint="admin.letter.bodyHint"
        value={form.body}
        onChange={update}
        error={fieldErrors.body}
      />
      <ErrorBanner messages={errors} />
      {confirmed > DAILY_LIMIT && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {t('admin.letter.limit', { n: DAILY_LIMIT })}
        </p>
      )}
      {queued !== null && (
        <p role="status" className="text-sm font-medium text-green-700">
          {t('admin.letter.queued', { n: queued })}
        </p>
      )}
      {asking ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          <p className="grow">{t('admin.letter.ask', { n: confirmed })}</p>
          <Button type="button" size="sm" disabled={busy} onClick={send}>
            {t('admin.letter.sendNow')}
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
      ) : (
        <Button type="submit" disabled={disabled}>
          {t('admin.letter.send')}
        </Button>
      )}
    </form>
  );
}

/** Lettre d'information : les abonnés, leur export, et l'envoi. */
export default function Newsletter() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useAsync(fetchNewsletter);
  const { busy, errors, run } = useAction();
  const subscribers = data?.subscribers ?? [];
  const confirmed = subscribers.filter((s) => s.confirmed);
  const date = (value) => formatDate(parseExpiry(value), i18n.language);

  const exportCsv = () => {
    const csv = toCsv(
      [t('admin.letter.email'), t('admin.letter.since')],
      confirmed.map((s) => [s.email, String(s.subscribedAt).slice(0, 10)]),
    );
    saveCsv('abonnes-qanoun-ai.csv', csv);
  };

  return (
    <Page
      title={t('admin.letter.title')}
      subtitle={t('admin.letter.subtitle')}
      busy={loading && !data}
      error={error}
    >
      {data && (
        <>
          <EmailModeNotice mode={data.emailMode} />
          <Composer
            confirmed={confirmed.length}
            disabled={confirmed.length === 0 || data.emailMode === 'aucun'}
          />
          <section className={`${CARD} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>
                {t('admin.letter.subscribers', {
                  n: confirmed.length,
                  waiting: subscribers.length - confirmed.length,
                })}
              </h2>
              {confirmed.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={exportCsv}
                >
                  {t('admin.letter.export')}
                </Button>
              )}
            </div>
            <ErrorBanner messages={errors} />
            {subscribers.length === 0 && (
              <p className="text-gray-600">{t('admin.letter.empty')}</p>
            )}
            <ul className="divide-y divide-board-line">
              {subscribers.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium">
                      <bdi>{s.email}</bdi>
                    </p>
                    <p className="text-xs text-gray-500">
                      {t(
                        s.confirmed
                          ? 'admin.letter.confirmed'
                          : 'admin.letter.waiting',
                        { date: date(s.subscribedAt) },
                      )}
                    </p>
                  </div>
                  <ConfirmButton
                    label={t('admin.letter.remove')}
                    question={t('admin.letter.removeAsk')}
                    busy={busy}
                    onConfirm={() =>
                      run(async () => reload(await removeSubscriber(s.id)))
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Page>
  );
}
