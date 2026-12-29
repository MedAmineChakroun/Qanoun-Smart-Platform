import { MenuIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LanguageSwitch from '@/components/LanguageSwitch.jsx';
import ThemeToggle from '@/components/ThemeToggle.jsx';
import UserMenu from '@/components/auth/UserMenu.jsx';

function NavChat({ onOpenMenu }) {
  const { t } = useTranslation();
  return (
    <div className="absolute top-4 right-4 left-4 flex items-center justify-end space-x-2">
      <button
        type="button"
        aria-label={t('chat.previousChats')}
        className="mr-auto rounded-lg border bg-white p-2 md:hidden"
        onClick={onOpenMenu}
      >
        <MenuIcon className="h-5 w-5" />
      </button>
      <LanguageSwitch />
      <ThemeToggle />
      <UserMenu />
    </div>
  );
}

export default NavChat;
