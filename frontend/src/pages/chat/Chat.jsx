import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import SideBar from '@/components/chat/sideBar/SideBar.jsx';
import { ChatProvider } from '@/context/chatContext.jsx';
import NavChat from '@/components/chat/navbar/NavChat.jsx';

function Chat() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false); // discussions, sur petit écran
  useEffect(() => setMenuOpen(false), [pathname]);
  document.title = `${t('nav.chat')} - Qanoun-AI`;
  return (
    <ChatProvider>
      {/* La mise en page du chat reste de gauche à droite ; le texte arabe, lui, se lit de droite à gauche (dir="auto"). */}
      <div className="flex h-screen " dir="ltr">
        <SideBar open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="relative flex h-screen min-w-0 flex-1 flex-col">
          <NavChat onOpenMenu={() => setMenuOpen(true)} />
          <div className="mt-16 flex min-h-0 flex-1 flex-col">
            <Outlet />
          </div>
        </div>
      </div>
    </ChatProvider>
  );
}

export default Chat;
