import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LegalNav from '@/components/legal/LegalNav.jsx';
import ArticleCard from '@/components/legal/ArticleCard.jsx';
import DataNotice from '@/components/legal/DataNotice.jsx';
import LangToggle from '@/components/legal/LangToggle.jsx';
import useLegalLang from '@/components/legal/useLegalLang.js';
import { codeBySlug, codeLabel, formatDate } from '@/data/codes.js';
import useArticles from '@/data/useArticles.js';
import {
  groupByHierarchy,
  hasArabicText,
  searchWithMeta,
} from '@/data/legalSearch.js';

export default function CodeDetail() {
  const { t, i18n } = useTranslation();
  const uiLang = i18n.language === 'ar' ? 'ar' : 'fr';
  const { slug } = useParams();
  const { articles, loading, error } = useArticles();
  const lang = useLegalLang();
  // Les sources du chat ouvrent « /codes/code-du-travail?q=article 14-bis ».
  const [params] = useSearchParams();
  const urlFilter = params.get('q') ?? '';
  const [filter, setFilter] = useState(urlFilter);
  useEffect(() => setFilter(urlFilter), [urlFilter]);

  const codeArticles = useMemo(
    () => articles.filter((article) => article.slug === slug),
    [articles, slug],
  );
  const codeName = codeLabel(slug, uiLang, codeArticles[0]?.code ?? '');
  const info = codeBySlug(slug);
  document.title = `${codeName || t('legal.detail.defaultTitle')} - Qanoun-AI`;

  const { results, meta } = useMemo(
    () => searchWithMeta(codeArticles, { q: filter, rank: false }),
    [codeArticles, filter],
  );
  const terms = useMemo(() => [...meta.terms, ...meta.arTerms], [meta]);
  const groups = useMemo(
    () => groupByHierarchy(results, lang),
    [results, lang],
  );

  return (
    <div className="min-h-screen bg-[#F1F1F1] text-gray-900">
      <LegalNav />
      <main className="text-start mx-auto max-w-5xl space-y-6 px-4 py-8">
        <Link to="/codes" className="text-sm text-blue-700 hover:underline">
          {t('legal.detail.back')}
        </Link>

        <DataNotice loading={loading} error={error} articles={articles} />

        {!loading && !error && codeArticles.length === 0 && (
          <p className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">
            {t('legal.detail.notFound')}{' '}
            <Link to="/codes" className="text-blue-700 hover:underline">
              {t('legal.detail.codeList')}
            </Link>
          </p>
        )}

        {codeArticles.length > 0 && (
          <>
            <div>
              <h1 className="text-3xl font-semibold">{codeName}</h1>
              <p className="mt-1 text-gray-600">
                {t('legal.codes.count', { n: codeArticles.length })}
              </p>
              {info && (
                <p className="mt-1 text-sm text-gray-500">
                  {uiLang === 'ar'
                    ? info.promulgation_ar
                    : info.promulgation_fr}
                  {info.entree_en_vigueur &&
                    ` · ${t('legal.detail.since', { date: formatDate(info.entree_en_vigueur) })}`}
                </p>
              )}
              {info?.lien && (
                <a
                  href={info.lien}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-sm text-blue-700 hover:underline"
                >
                  {t('legal.detail.reference')}
                </a>
              )}
              {!hasArabicText(codeArticles) && (
                <p className="mt-2 text-sm text-gray-500">
                  {t('legal.frOnly')}
                </p>
              )}
              {!codeArticles.some((article) => article.texte_fr) && (
                <p className="mt-2 text-sm text-gray-500">
                  {t('legal.arOnly')}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={t('legal.detail.filterPlaceholder')}
                aria-label={t('legal.detail.filterAria')}
                className="h-10 min-w-[16rem] flex-1 rounded-md border border-gray-300 bg-white px-3 text-sm"
              />
              {hasArabicText(codeArticles) &&
                codeArticles.some((article) => article.texte_fr) && (
                  <LangToggle />
                )}
            </div>

            {filter.trim() && (
              <p className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                <span role="status">
                  {t('legal.codes.count', { n: results.length })}
                </span>
                <button
                  type="button"
                  onClick={() => setFilter('')}
                  className="font-medium text-blue-700 hover:underline"
                >
                  {t('legal.detail.showAll')}
                </button>
              </p>
            )}

            {groups.map((group) => (
              <section key={group.label || 'sans-titre'} className="space-y-3">
                {group.label && (
                  <h2
                    dir="auto"
                    className="text-xl font-semibold text-gray-800"
                  >
                    {group.label}
                  </h2>
                )}
                {group.articles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    lang={lang}
                    terms={terms}
                    showCodeLink={false}
                  />
                ))}
              </section>
            ))}
            {results.length === 0 && (
              <p className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">
                {t('legal.detail.noMatch')}
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
