import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchFeedback, removeFeedback } from '@/app/admin/adminApi';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import Typewriter from '@/components/chat/typeWriter/typewriter.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import Tabs from '@/components/common/Tabs.jsx';
import { Button } from '@/components/ui/button';

function Review({ item, onChanged }) {
  const { t, i18n } = useTranslation();
  const { busy, errors, run } = useAction();
  return (
    <article className={`${CARD} space-y-4`}>
      <div>
        <h2 dir="auto">{item.question}</h2>
        <p className="mt-1 text-sm text-board-soft">
          {formatDate(item.createdAt, i18n.language)}
        </p>
      </div>
      <details>
        <summary className="cursor-pointer font-medium text-board-blue-ink hover:underline">
          {t('admin.reviews.answer')}
        </summary>
        <div
          dir="auto"
          className="mt-3 rounded-[14px] bg-board-page p-4 text-start"
        >
          <Typewriter markdownText={item.answer} />
        </div>
      </details>
      <ErrorBanner messages={errors} />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() =>
          run(async () => onChanged(await removeFeedback(item.id)))
        }
      >
        {t('admin.reviews.done')}
      </Button>
    </article>
  );
}

/** Avis sur les réponses du chat, sans le nom des personnes : les réponses à corriger d'abord. */
export default function ChatReviews() {
  const { t } = useTranslation();
  const [helpful, setHelpful] = useState(false);
  const { data, loading, error, reload } = useAsync(
    () => fetchFeedback(helpful),
    [helpful],
  );
  const tabs = [
    {
      key: false,
      label: `${t('admin.reviews.bad')} (${data?.notHelpful ?? 0})`,
    },
    { key: true, label: `${t('admin.reviews.good')} (${data?.helpful ?? 0})` },
  ];
  return (
    <Page
      title={t('admin.reviews.title')}
      subtitle={t('admin.reviews.subtitle')}
      busy={loading && !data}
      error={error}
    >
      <Tabs
        label={t('admin.filter')}
        value={helpful}
        onChange={setHelpful}
        tabs={tabs}
      />
      {data?.items.map((item) => (
        <Review key={item.id} item={item} onChanged={reload} />
      ))}
      {data && data.items.length === 0 && (
        <p className="rounded-[14px] bg-board-card p-6 text-board-soft shadow-board">
          {t('admin.reviews.empty')}
        </p>
      )}
    </Page>
  );
}
