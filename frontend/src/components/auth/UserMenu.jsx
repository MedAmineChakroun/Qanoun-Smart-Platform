import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BadgeCheckIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  UserIcon,
} from 'lucide-react';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import {
  ROLE_ADMIN,
  ROLE_LAWYER,
  hasRole,
  roleLabelKey,
} from '@/app/auth/authLogic';
import { firstName } from '@/app/board/boardLogic';
import UserAvatar from '@/components/common/UserAvatar.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** Photo ou initiales ; menu avec le nom, le profil et « Se déconnecter ». `greeting` : « Bonjour, … » à côté. */
export default function UserMenu({ greeting = false }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  const isAdmin = hasRole(user, ROLE_ADMIN);
  const pages = [
    {
      to: isAdmin ? '/admin' : '/espace',
      labelKey: isAdmin ? 'nav.admin' : 'nav.space',
      Icon: LayoutDashboardIcon,
    },
    { to: '/profil', labelKey: 'nav.profile', Icon: UserIcon },
    hasRole(user, ROLE_LAWYER) && {
      to: '/avocat/verification',
      labelKey: 'nav.myVerification',
      Icon: BadgeCheckIcon,
    },
  ].filter(Boolean);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('nav.accountMenu')}
          className="flex items-center gap-4 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
        >
          {greeting && (
            <span className="hidden whitespace-nowrap ps-2 xl:inline">
              {t('board.greeting')}{' '}
              <strong className="font-semibold">
                <bdi>{firstName(user)}</bdi>
              </strong>
            </span>
          )}
          <UserAvatar
            name={user.fullName}
            email={user.email}
            photoId={user.photoId}
            className={greeting ? 'h-11 w-11 text-base' : 'h-9 w-9'}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm font-semibold">
            {user.fullName || user.email}
          </p>
          <p className="truncate text-xs font-normal text-gray-500">
            {user.email}
          </p>
          {user.roles?.length > 0 && (
            <p className="text-xs font-normal text-gray-500">
              {user.roles
                .map((role) =>
                  roleLabelKey(role) ? t(roleLabelKey(role)) : role,
                )
                .join(', ')}
            </p>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {pages.map(({ to, labelKey, Icon }) => (
          <DropdownMenuItem
            key={to}
            onSelect={() => navigate(to)}
            className="cursor-pointer"
          >
            <Icon className="me-2 h-4 w-4" />
            {t(labelKey)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={handleLogout} className="cursor-pointer">
          <LogOutIcon className="me-2 h-4 w-4" />
          {t('nav.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
