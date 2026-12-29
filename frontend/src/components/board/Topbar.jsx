import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MenuIcon, SearchIcon } from 'lucide-react';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_ADMIN, hasRole } from '@/app/auth/authLogic';
import useNotifications from '@/app/board/useNotifications.js';
import LanguageSwitch from '@/components/LanguageSwitch.jsx';
import ThemeToggle from '@/components/ThemeToggle.jsx';
import UserMenu from '@/components/auth/UserMenu.jsx';
import { cn } from '@/utils/utils';
import { Brand } from './Sidebar.jsx';
import { boardFor } from './navigation.js';

const TONES = {
  blue: ['bg-board-blue-soft text-board-blue-ink', 'bg-board-blue-ink'],
  red: ['bg-board-red-soft text-board-red-ink', 'bg-board-red-ink'],
  slate: ['bg-board-slate-soft text-board-slate-ink', 'bg-board-slate-ink'],
};

/** Pastille : une icône, et le nombre de choses qui attendent la personne. */
function Bell({ item }) {
  const { t } = useTranslation();
  const [button, badge] = TONES[item.tone];
  const count = item.count ?? 0;
  const label = t(`board.bells.${item.key}`, { n: count });
  return (
    <Link
      to={item.to}
      aria-label={label}
      title={label}
      className={cn(
        'relative h-10 w-10 shrink-0 items-center justify-center rounded-[14px] sm:h-11 sm:w-11',
        count > 0 ? 'inline-flex' : 'hidden sm:inline-flex', // téléphone : seulement ce qui attend
        button,
      )}
    >
      <item.Icon className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          className={cn(
            'absolute -end-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full border-[3px] border-board-page px-0.5 text-[0.6875rem] font-semibold text-board-card',
            badge,
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

/** L'administrateur cherche un compte depuis n'importe quelle page. */
function UserSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  return (
    <form
      role="search"
      className="relative hidden min-w-0 max-w-sm grow md:block"
      onSubmit={(event) => {
        event.preventDefault();
        navigate(`/admin/utilisateurs?q=${encodeURIComponent(text.trim())}`);
      }}
    >
      <input
        type="search"
        dir="auto"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t('board.searchUser')}
        aria-label={t('board.searchUser')}
        className="h-12 w-full rounded-[14px] border border-board-line bg-board-card pl-5 pr-12 outline-none placeholder:text-board-soft focus-visible:border-board-green rtl:pl-12 rtl:pr-5"
      />
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute end-4 top-3.5 h-5 w-5 text-board-soft"
      />
    </form>
  );
}

export default function Topbar({ onOpenMenu }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const counts = useNotifications();
  const { pathname } = useLocation();
  // la page Utilisateurs a déjà sa recherche
  const canSearch =
    hasRole(user, ROLE_ADMIN) && pathname !== '/admin/utilisateurs';
  const today = new Intl.DateTimeFormat(
    i18n.language === 'ar' ? 'ar-TN' : 'fr-FR',
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  ).format(new Date());

  return (
    <header className="sticky top-0 z-20 -mx-4 flex items-center gap-2 bg-board-card px-4 py-3 shadow-board sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:gap-5 lg:bg-transparent lg:px-0 lg:py-0 lg:shadow-none">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label={t('board.openMenu')}
        className="-ms-1 rounded-lg p-1.5 text-board-ink lg:hidden"
      >
        <MenuIcon className="h-6 w-6" />
      </button>
      <Brand className="text-xl lg:hidden" />

      {canSearch ? (
        <UserSearch />
      ) : (
        <p className="hidden text-board-soft first-letter:uppercase lg:block">
          {today}
        </p>
      )}

      <div className="ms-auto flex items-center gap-2 sm:gap-3">
        <LanguageSwitch className="hidden sm:inline-flex" />
        <ThemeToggle className="hidden sm:inline-flex" />
        {boardFor(user)
          .bells(counts)
          .filter(Boolean)
          .map((item) => (
            <Bell key={item.key} item={item} />
          ))}
        <span
          aria-hidden="true"
          className="hidden h-12 w-px bg-board-line xl:block"
        />
        <UserMenu greeting />
      </div>
    </header>
  );
}
