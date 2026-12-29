import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ScaleIcon } from 'lucide-react';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';
import { SITE_LINKS, boardFor } from './navigation.js';

export function Brand({ className }) {
  return (
    <Link
      to="/"
      dir="ltr"
      className={cn(
        'whitespace-nowrap text-3xl font-bold tracking-tight text-board-ink',
        className,
      )}
    >
      Qanoun-AI<span className="text-board-green">.</span>
    </Link>
  );
}

const ROW =
  'relative flex min-h-12 items-center gap-4 rounded-lg px-4 py-2 text-base';

/** Colonne de gauche : pages du profil, liens vers le site, encart vert. `onNavigate` ferme le menu sur téléphone. */
export default function Sidebar({ onNavigate }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { taglineKey, pages, promo } = boardFor(user);

  return (
    <div className="flex h-full flex-col gap-8 overflow-y-auto px-7 pb-8 pt-9">
      <div>
        <Brand />
        <p className="mt-2 text-board-soft">{t(taglineKey)}</p>
      </div>

      <nav aria-label={t('board.nav.label')} className="space-y-1">
        {pages.map(({ to, end, labelKey, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                ROW,
                isActive
                  ? 'bg-board-green-soft font-bold text-board-green-ink'
                  : 'text-board-ink hover:bg-board-page',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -start-7 bottom-1.5 top-1.5 w-1.5 rounded-e-md bg-board-green"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t(labelKey)}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <nav aria-label={t('board.nav.site')} className="space-y-1">
        <p className="px-4 pb-1 text-sm text-board-soft">
          {t('board.nav.site')}
        </p>
        {SITE_LINKS.map(({ to, labelKey, Icon }) => (
          <Link
            key={to}
            to={to}
            className={cn(ROW, 'min-h-10 text-board-soft hover:bg-board-page')}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t(labelKey)}
          </Link>
        ))}
      </nav>

      <div className="relative mt-auto shrink-0 overflow-hidden rounded-xl bg-board-green-fill p-5 text-white">
        <ScaleIcon
          aria-hidden="true"
          strokeWidth={1.25}
          className="absolute -bottom-3 -end-3 h-24 w-24 opacity-25"
        />
        <p className="relative text-sm leading-relaxed">
          {t(`${promo.key}.text`)}
        </p>
        <Button
          asChild
          size="sm"
          className="relative mt-4 bg-board-card text-board-green-ink hover:bg-board-green-soft"
        >
          <Link to={promo.to} onClick={onNavigate}>
            {t(`${promo.key}.button`)}
          </Link>
        </Button>
      </div>
      <p className="text-xs text-board-soft">
        © {new Date().getFullYear()} Qanoun-AI ·{' '}
        <Link to="/confidentialite" className="underline">
          {t('privacy.link')}
        </Link>
      </p>
    </div>
  );
}
