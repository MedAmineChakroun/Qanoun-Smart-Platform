import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { XIcon } from 'lucide-react';
import { localize } from '@/app/auth/authLogic';
import LanguageSwitch from '@/components/LanguageSwitch.jsx';
import ThemeToggle from '@/components/ThemeToggle.jsx';
import Sidebar from '@/components/board/Sidebar.jsx';
import Topbar from '@/components/board/Topbar.jsx';

export const CARD =
  'rounded-[14px] bg-board-card p-5 shadow-board text-board-ink sm:p-7';

/** Sur téléphone et tablette, la colonne de gauche s'ouvre par-dessus la page. */
function MobileMenu({ open, onClose }) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={(value) => !value && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          className="board text-start fixed inset-y-0 start-0 z-50 w-[19rem] max-w-[85vw] !bg-board-card lg:hidden"
        >
          <Dialog.Title className="sr-only">
            {t('board.nav.label')}
          </Dialog.Title>
          <Dialog.Close
            aria-label={t('board.closeMenu')}
            className="absolute end-3 top-3 z-10 rounded-lg p-1.5 text-board-soft"
          >
            <XIcon className="h-5 w-5" />
          </Dialog.Close>
          <div className="flex h-full flex-col">
            <div className="min-h-0 grow">
              <Sidebar onNavigate={onClose} />
            </div>
            <div className="flex items-center gap-3 border-t border-board-line p-4 sm:hidden">
              <LanguageSwitch />
              <ThemeToggle />
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Cadre de toutes les pages d'une personne connectée : menu à gauche, barre en haut, contenu. */
export default function Page({
  title,
  subtitle,
  actions,
  busy,
  error,
  children,
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  document.title = `${title} - Qanoun-AI`;
  return (
    <div className="board text-start min-h-screen lg:grid lg:grid-cols-[18.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen bg-board-card lg:block">
        <Sidebar />
      </aside>
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="min-w-0 px-4 pb-12 sm:px-6 lg:px-10 lg:pt-8">
        <div className="mx-auto max-w-[100rem]">
          <Topbar onOpenMenu={() => setMenuOpen(true)} />
          <main className="mt-7 space-y-7">
            <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
              <div>
                <h1 className="text-3xl font-semibold text-board-ink">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1.5 text-lg text-board-soft">{subtitle}</p>
                )}
              </div>
              {actions}
            </div>
            {busy && <p className="text-board-soft">{t('forum.loading')}</p>}
            {error && (
              <p
                role="alert"
                className="rounded-[14px] bg-board-red-soft p-4 text-board-red-ink"
              >
                {localize(t, error.message)}
              </p>
            )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
