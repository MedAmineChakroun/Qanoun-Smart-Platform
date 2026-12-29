import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/utils.js';
import FavoriteButton from './FavoriteButton.jsx';
import {
  articleLabel,
  codeBySlug,
  codeLabel,
  formatDate,
} from '@/data/codes.js';
import {
  excerptAround,
  hierarchyLabel,
  splitHighlight,
} from '@/data/legalSearch.js';

function StatutBadge({ statut }) {
  const { t } = useTranslation();
  const abroge = statut === 'abroge';
  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-xs font-semibold',
        abroge ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800',
      )}
    >
      {abroge ? t('legal.repealed') : t('legal.inForce')}
    </span>
  );
}

/** Texte avec les mots cherchés surlignés. */
function Highlighted({ text, terms }) {
  return splitHighlight(text, terms).map((part, index) =>
    part.mark ? (
      <mark key={index} className="rounded bg-yellow-200 px-0.5 text-gray-900">
        {part.text}
      </mark>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

/**
 * Un article de loi : hiérarchie, statut, texte français et/ou arabe (lu de droite à gauche), source.
 * terms : mots à surligner, français et arabes. excerpt : n'afficher qu'un extrait des longs textes.
 * Seule la langue choisie est affichée. Si l'article n'y existe pas, une mention le dit et un bouton ouvre l'autre langue.
 */
export default function ArticleCard({
  article,
  lang = 'fr',
  showCodeLink = true,
  terms = [],
  excerpt = false,
}) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [otherShown, setOtherShown] = useState(false);
  const uiLang = i18n.language === 'ar' ? 'ar' : 'fr';
  const info = codeBySlug(article.slug);
  const name = codeLabel(article.slug, uiLang, article.code);
  const missing =
    (lang === 'fr' && !article.texte_fr) ||
    (lang === 'ar' && !article.texte_ar);
  const showOther = missing && otherShown;
  const showFr = Boolean(article.texte_fr) && (lang !== 'ar' || showOther);
  const showAr = Boolean(article.texte_ar) && (lang !== 'fr' || showOther);
  const hierarchy = hierarchyLabel(article, lang, ' › ');

  const cut = (text) =>
    excerpt && !expanded ? excerptAround(text, terms) ?? text : text;
  const isLong =
    excerpt &&
    ((showFr && excerptAround(article.texte_fr, terms) !== null) ||
      (showAr && excerptAround(article.texte_ar, terms) !== null));
  const notes = [showFr && article.note_fr, showAr && article.note_ar].filter(
    Boolean,
  );
  // « édition 2010 » quand seule l'année est connue, sinon « édition à jour au 28/03/2023 »
  const year = showFr ? info?.edition_fr_libelle : info?.edition_ar_libelle;
  const edition =
    (showFr || showAr) &&
    (year || formatDate(showFr ? info?.edition_fr : info?.edition_ar));

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {showCodeLink ? (
              <Link to={`/codes/${article.slug}`} className="hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
            {' · '}
            {t('legal.article', {
              num: articleLabel(article.article_num, uiLang),
            })}
          </h3>
          {hierarchy && (
            <p dir="auto" className="mt-1 text-sm text-gray-500">
              {hierarchy}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {article.exemple && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              {t('legal.example')}
            </span>
          )}
          {article.modif?.etat === 'remplace' ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              {t('legal.oldVersion')}
            </span>
          ) : (
            <StatutBadge statut={article.statut} />
          )}
          <FavoriteButton articleId={article.id} />
        </div>
      </header>

      {article.modif && (
        <p
          role="note"
          className="mt-3 rounded-lg bg-amber-100 p-3 text-sm font-medium text-amber-800"
        >
          {t(`legal.changed.${article.modif.etat}`, {
            loi: article.modif[uiLang === 'ar' ? 'loi_ar' : 'loi_fr'],
          })}{' '}
          <a
            href={article.modif.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {t('legal.changed.link')}
          </a>
        </p>
      )}

      {lang !== 'fr' && !article.texte_ar && (
        <p className="mt-3 text-xs font-medium text-gray-500">
          {t(article.ar_perime ? 'legal.arOutdated' : 'legal.frOnly')}
        </p>
      )}
      {lang !== 'ar' && !article.texte_fr && (
        <p className="mt-3 text-xs font-medium text-gray-500">
          {t(article.fr_perime ? 'legal.frOutdated' : 'legal.arOnly')}
        </p>
      )}

      {missing && !otherShown && (
        <button
          type="button"
          onClick={() => setOtherShown(true)}
          className="mt-3 text-sm font-medium text-blue-700 hover:underline"
        >
          {t(lang === 'fr' ? 'legal.seeArabic' : 'legal.seeFrench')}
        </button>
      )}

      {showFr && article.fr_incomplet && (
        <p className="mt-3 rounded-lg bg-amber-100 p-3 text-xs font-medium text-amber-800">
          {t('legal.frIncomplete')}
        </p>
      )}

      <div
        className={cn('mt-4 grid gap-4', showFr && showAr && 'md:grid-cols-2')}
      >
        {showFr && (
          <p
            lang="fr"
            dir="ltr"
            className="whitespace-pre-line text-left leading-relaxed text-gray-800"
          >
            <Highlighted text={cut(article.texte_fr)} terms={terms} />
          </p>
        )}
        {showAr && (
          <p
            lang="ar"
            dir="rtl"
            className="legal-ar whitespace-pre-line text-right text-gray-800"
          >
            <Highlighted text={cut(article.texte_ar)} terms={terms} />
          </p>
        )}
      </div>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-3 text-sm font-medium text-blue-700 hover:underline"
        >
          {expanded ? t('legal.showLess') : t('legal.showAll')}
        </button>
      )}

      {(notes.length > 0 || edition || article.source_url) && (
        <footer className="mt-4 space-y-1 text-xs text-gray-500">
          {notes.map((note) => (
            <p key={note} dir="auto">
              {note}
            </p>
          ))}
          {edition && (
            <p>
              {t(year ? 'legal.editionYear' : 'legal.edition', {
                date: edition,
              })}
            </p>
          )}
          {article.source_url && (
            <a
              href={article.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-700 hover:underline"
            >
              {t('legal.source')}
            </a>
          )}
        </footer>
      )}
    </article>
  );
}
