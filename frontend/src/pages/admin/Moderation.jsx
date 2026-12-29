import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  deleteMessage,
  dismissReports,
  fetchReported,
  hideMessage,
  restoreMessage,
} from '@/app/admin/adminApi';
import { REPORT_TABS, reportedInTab } from '@/app/admin/adminLogic';
import { formatDate } from '@/app/forum/forumLogic';
import useAsync from '@/app/forum/useAsync';
import useAction from '@/app/useAction';
import ErrorBanner from '@/components/auth/ErrorBanner.jsx';
import ConfirmButton from '@/components/common/ConfirmButton.jsx';
import Page, { CARD } from '@/components/common/Page.jsx';
import ReasonForm from '@/components/common/ReasonForm.jsx';
import Tabs from '@/components/common/Tabs.jsx';
import { ByLine } from '@/components/forum/ForumParts.jsx';
import { Button } from '@/components/ui/button';

function ReportedCard({ item, onChanged }) {
  const { t, i18n } = useTranslation();
  const { busy, errors, run } = useAction();
  const [hiding, setHiding] = useState(false);
  const act = (job) => run(async () => onChanged(await job()));

  return (
    <article className={`${CARD} space-y-4`}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
          {t(`admin.moderation.kind.${item.kind}`)}
        </span>
        {item.hidden && (
          <span className="rounded-full bg-gray-200 px-3 py-1 text-xs font-semibold text-gray-800">
            {t('admin.moderation.hiddenBadge')}
          </span>
        )}
        <ByLine name={item.authorName} createdAt={item.createdAt} />
      </header>
      <div>
        <h2 dir="auto" className="text-lg font-semibold">
          {item.title}
        </h2>
        <p
          dir="auto"
          className="mt-2 whitespace-pre-line rounded-lg bg-gray-50 p-3 text-gray-800"
        >
          {item.body}
        </p>
      </div>

      {item.hidden && (
        <p className="text-sm text-gray-700">
          {t('admin.reasonGiven')} <bdi>{item.hiddenReason}</bdi>
        </p>
      )}
      {item.reports.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">
            {t('admin.moderation.reports', { n: item.reports.length })}
          </p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {item.reports.map((report) => (
              <li key={`${report.createdAt}-${report.reporterName}`}>
                <strong>{t(`forum.report.reasons.${report.reason}`)}</strong>
                {report.comment && (
                  <>
                    {' : '}
                    <bdi>{report.comment}</bdi>
                  </>
                )}{' '}
                <span className="text-gray-500">
                  (<bdi>{report.reporterName}</bdi>,{' '}
                  {formatDate(report.createdAt, i18n.language)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ErrorBanner messages={errors} />

      {hiding ? (
        <ReasonForm
          id={`hide-${item.kind}-${item.id}`}
          prefix="admin.moderation.hide"
          busy={busy}
          onCancel={() => setHiding(false)}
          onSubmit={(reason) => act(() => hideMessage(item, reason))}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {!item.hidden && (
            <>
              <Button type="button" size="sm" onClick={() => setHiding(true)}>
                {t('admin.moderation.hide.open')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => act(() => dismissReports(item))}
              >
                {t('admin.moderation.dismiss')}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={`/forum/${item.questionId}`}>
                  {t('admin.moderation.open')}
                </Link>
              </Button>
            </>
          )}
          {item.hidden && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => act(() => restoreMessage(item))}
            >
              {t('admin.moderation.restore')}
            </Button>
          )}
          <ConfirmButton
            label={t('admin.moderation.delete')}
            question={t(
              item.answersCount > 0
                ? 'admin.moderation.deleteAskAnswers'
                : 'admin.moderation.deleteAsk',
              { n: item.answersCount },
            )}
            busy={busy}
            onConfirm={() => act(() => deleteMessage(item))}
          />
        </div>
      )}
    </article>
  );
}

/** Messages du forum signalés par les utilisateurs, ou déjà masqués. */
export default function Moderation() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useAsync(fetchReported);
  const [tab, setTab] = useState('open');
  const items = data ?? [];
  const shown = reportedInTab(items, tab);

  return (
    <Page
      title={t('admin.moderation.title')}
      subtitle={t('admin.moderation.subtitle')}
      busy={loading && !data}
      error={error}
    >
      <Tabs
        label={t('admin.filter')}
        value={tab}
        onChange={setTab}
        tabs={REPORT_TABS.map((key) => ({
          key,
          label: `${t(`admin.moderation.tabs.${key}`)} (${
            reportedInTab(items, key).length
          })`,
        }))}
      />
      {shown.map((item) => (
        <ReportedCard
          key={`${item.kind}-${item.id}`}
          item={item}
          onChanged={reload}
        />
      ))}
      {data && shown.length === 0 && (
        <p className="rounded-[14px] bg-board-card p-6 text-board-soft shadow-board">
          {t(`admin.moderation.empty.${tab}`)}
        </p>
      )}
    </Page>
  );
}
