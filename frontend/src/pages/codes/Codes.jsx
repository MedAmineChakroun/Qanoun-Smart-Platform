import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalNav from '@/components/legal/LegalNav.jsx';
import DataNotice from '@/components/legal/DataNotice.jsx';
import { codeBySlug, codeLabel } from '@/data/codes.js';
import useArticles from '@/data/useArticles.js';
import { listCodes } from '@/data/legalSearch.js';

export default function Codes() {
  const { t, i18n } = useTranslation();
  const uiLang = i18n.language === 'ar' ? 'ar' : 'fr';
  document.title = `${t('legal.codes.title')} - Qanoun-AI`;
  const { articles, loading, error } = useArticles();
  const codes = useMemo(() => listCodes(articles), [articles]);

  return (
    <div className="min-h-screen bg-[#F1F1F1] text-gray-900">
      <LegalNav />
      <main className="text-start mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div>
          <h1 className="text-3xl font-semibold">{t('legal.codes.title')}</h1>
          <p className="mt-1 text-gray-600">{t('legal.codes.subtitle')}</p>
        </div>

        <DataNotice loading={loading} error={error} articles={articles} />

        {!loading && !error && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {codes.map((item) => (
              <li key={item.slug}>
                <Link
                  to={`/codes/${item.slug}`}
                  className="block h-full rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-gray-400 hover:shadow"
                >
                  <h2 className="text-lg font-semibold text-gray-900">
                    {codeLabel(item.slug, uiLang, item.code)}
                  </h2>
                  {codeBySlug(item.slug) && (
                    <p className="mt-1 text-xs text-gray-500">
                      {
                        codeBySlug(item.slug)[
                          uiLang === 'ar'
                            ? 'promulgation_ar'
                            : 'promulgation_fr'
                        ]
                      }
                    </p>
                  )}
                  <p className="mt-2 text-sm text-gray-600">
                    {t('legal.codes.count', { n: item.count })}
                    {item.enVigueur < item.count
                      ? ` · ${t('legal.codes.inForceCount', { n: item.enVigueur })}`
                      : ''}
                  </p>
                  <p className="mt-3 flex flex-wrap gap-2 text-xs">
                    {item.fr > 0 && (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">
                        {t('legal.codes.fr')}
                      </span>
                    )}
                    {item.ar > 0 && (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">
                        {t('legal.codes.ar')}
                      </span>
                    )}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {!loading && !error && codes.length === 0 && (
          <p className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">
            {t('legal.codes.none')}
          </p>
        )}
      </main>
    </div>
  );
}
