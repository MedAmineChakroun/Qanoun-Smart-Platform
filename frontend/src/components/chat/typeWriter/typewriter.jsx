/* eslint-disable react/no-danger */
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toSafeHtml } from '@/app/chat/markdown.js';

/** Affiche un message du chat (markdown). */
const Typewriter = ({ markdownText }) => {
  const navigate = useNavigate();
  const html = useMemo(() => toSafeHtml(markdownText), [markdownText]);

  // Les sources renvoient à la page du code : navigation interne, sans recharger le site.
  const onClick = (event) => {
    const href = event.target.closest?.('a')?.getAttribute('href') ?? '';
    if (/^https?:/.test(href)) {
      // texte officiel sur un autre site : nouvel onglet, la discussion reste ouverte
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!href.startsWith('/') || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    navigate(href);
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className="chat-message"
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default Typewriter;
