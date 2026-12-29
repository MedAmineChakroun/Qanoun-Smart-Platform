import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseExpiry } from '@/app/auth/authLogic';
import useAsync from '@/app/forum/useAsync';
import { fetchLawyers } from '@/app/lawyers/lawyerApi';
import { TABS, countByTab, lawyersInTab } from '@/app/lawyers/lawyerLogic';
import Page from '@/components/common/Page.jsx';
import Tabs from '@/components/common/Tabs.jsx';
import LawyerCard from '@/components/lawyers/LawyerCard.jsx';

/** Administrateur : comparer chaque inscription avec l'annuaire de l'Ordre, puis décider. */
export default function Lawyers() {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useAsync(fetchLawyers);
  const [tab, setTab] = useState('todo');
  const [codes, setCodes] = useState({}); // codes créés pendant cette visite : l'API ne les redonne jamais

  const counts = useMemo(() => countByTab(data ?? []), [data]);
  const shown = useMemo(() => lawyersInTab(data ?? [], tab), [data, tab]);

  return (
    <Page
      title={t('admin.title')}
      subtitle={t('admin.subtitle')}
      busy={loading && !data}
      error={error}
    >
      <Tabs
        label={t('admin.filter')}
        value={tab}
        onChange={setTab}
        tabs={TABS.map((key) => ({
          key,
          label: `${t(`admin.tabs.${key}`)} (${counts[key]})`,
        }))}
      />
      <div className="space-y-4">
        {shown.map((lawyer) => (
          <LawyerCard
            key={lawyer.id}
            lawyer={lawyer}
            issued={
              lawyer.status === 'code_sent' ? codes[lawyer.id] : undefined
            }
            onCode={(result) =>
              setCodes((previous) => ({
                ...previous,
                [lawyer.id]: {
                  code: result.code,
                  expiresAt: parseExpiry(result.expiresAt),
                  sentTo: result.sentTo ?? '',
                  delivered: result.emailMode === 'smtp',
                },
              }))
            }
            onChanged={reload}
          />
        ))}
        {data && shown.length === 0 && (
          <p className="rounded-[14px] bg-board-card p-6 text-board-soft shadow-board">
            {t(`admin.empty.${tab}`)}
          </p>
        )}
      </div>
    </Page>
  );
}
