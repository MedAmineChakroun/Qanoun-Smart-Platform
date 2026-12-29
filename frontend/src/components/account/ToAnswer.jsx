import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchLawyerSpace, saveDomains } from '@/app/account/accountApi';
import { CATEGORIES } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import { CategoryBadge } from '@/components/forum/ForumParts.jsx';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';
import MessagePreview from './MessagePreview.jsx';

/** Domaines suivis : sans choix, toutes les questions sans réponse sont proposées. */
export function DomainPicker({ initial, onSaved }) {
  const { t } = useTranslation();
  const { busy, errors, run } = useAction();
  const [chosen, setChosen] = useState(initial);
  const changed = [...chosen].sort().join() !== [...initial].sort().join();

  const toggle = (domain) =>
    setChosen((old) =>
      old.includes(domain) ? old.filter((d) => d !== domain) : [...old, domain],
    );

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-sm text-board-soft">
          {t('account.lawyer.domains')}
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {CATEGORIES.map((domain) => (
            <label
              key={domain}
              htmlFor={`domain-${domain}`}
              className={cn(
                'cursor-pointer rounded-full border px-4 py-1.5',
                chosen.includes(domain)
                  ? 'border-board-green-fill bg-board-green-fill text-white'
                  : 'border-board-line bg-board-card text-board-ink hover:bg-board-page',
              )}
            >
              <input
                id={`domain-${domain}`}
                type="checkbox"
                className="sr-only"
                checked={chosen.includes(domain)}
                onChange={() => toggle(domain)}
              />
              {t(`forum.category.${domain}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorBanner messages={errors} />
      {changed && (
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => run(async () => onSaved(await saveDomains(chosen)))}
        >
          {t('account.lawyer.saveDomains')}
        </Button>
      )}
    </div>
  );
}

/** Page « Questions à traiter » de l'avocat : ses domaines, puis les questions sans réponse. */
export default function ToAnswer() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useAsync(fetchLawyerSpace);
  return (
    <Page title={t('board.nav.toAnswer')} busy={loading && !data} error={error}>
      {data && (
        <>
          <section className={CARD}>
            <DomainPicker
              key={data.domains.join()}
              initial={data.domains}
              onSaved={reload}
            />
          </section>
          <section className={CARD}>
            <h2>
              {t('account.lawyer.unanswered', { n: data.unanswered.length })}
            </h2>
            {data.unanswered.length === 0 && (
              <p className="mt-3 text-board-soft">
                {t('account.lawyer.noUnanswered')}
              </p>
            )}
            <ul className="mt-2 divide-y divide-board-line">
              {data.unanswered.map((question) => (
                <MessagePreview
                  key={question.id}
                  to={`/forum/${question.id}`}
                  title={question.title}
                  text={question.body}
                  createdAt={question.createdAt}
                >
                  <CategoryBadge category={question.category} />
                </MessagePreview>
              ))}
            </ul>
          </section>
        </>
      )}
    </Page>
  );
}
