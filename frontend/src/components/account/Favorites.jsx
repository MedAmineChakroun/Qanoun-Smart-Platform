import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFavorites } from '@/app/account/FavoritesContext.jsx';
import { favoriteArticles } from '@/app/account/accountLogic';
import Page, { CARD } from '@/components/common/Page.jsx';
import ArticleCard from '@/components/legal/ArticleCard.jsx';
import { Button } from '@/components/ui/button';
import useArticles from '@/data/useArticles.js';

const STEP = 5;

/** Articles de loi enregistrés avec l'étoile. */
export default function Favorites() {
  const { t, i18n } = useTranslation();
  const { ids, ready } = useFavorites();
  const { articles, loading, error } = useArticles();
  const [limit, setLimit] = useState(STEP);
  const list = favoriteArticles(articles, ids);

  return (
    <Page title={t('account.favorites.title', { n: ids.length })}>
      {ready && ids.length === 0 && (
        <p className={`${CARD} text-board-soft`}>
          {t('account.favorites.empty')}{' '}
          <Link to="/codes" className="text-board-blue-ink hover:underline">
            {t('account.favorites.browse')}
          </Link>
        </p>
      )}
      {ids.length > 0 && loading && (
        <p className="text-board-soft">{t('forum.loading')}</p>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {t('auth.err.generic')}
        </p>
      )}
      {list.slice(0, limit).map((article) => (
        <ArticleCard
          key={article.id}
          article={article}
          lang={i18n.language === 'ar' ? 'ar' : 'fr'}
          excerpt
        />
      ))}
      {list.length > limit && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setLimit((value) => value + STEP)}
        >
          {t('account.favorites.more')}
        </Button>
      )}
    </Page>
  );
}
