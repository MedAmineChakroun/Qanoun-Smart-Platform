import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StarIcon } from 'lucide-react';
import { useFavorites } from '@/app/account/FavoritesContext.jsx';
import { localize } from '@/app/auth/authLogic';
import { cn } from '@/utils/utils';

/** Étoile d'un article, visible pour une personne connectée. */
export default function FavoriteButton({ articleId }) {
  const { t } = useTranslation();
  const { ids, ready, toggle } = useFavorites();
  const [error, setError] = useState('');
  if (!ready) return null;
  const active = ids.includes(articleId);
  const label = t(
    active ? 'account.favorites.remove' : 'account.favorites.add',
  );

  const click = async () => {
    setError('');
    try {
      await toggle(articleId);
    } catch (e) {
      setError(e.messages?.[0] ?? 'auth.err.generic');
    }
  };

  return (
    <>
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {localize(t, error)}
        </span>
      )}
      <button
        type="button"
        aria-pressed={active}
        aria-label={label}
        title={label}
        onClick={click}
        className="rounded-md p-1 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      >
        <StarIcon className={cn('h-5 w-5', active && 'fill-current')} />
      </button>
    </>
  );
}
