import { Marked } from 'marked';

/** Liens permis dans un message : une page du site ou un site en http(s). Jamais « javascript: », ni « //autre-site ». */
export const isSafeHref = (href) =>
  /^(?:https?:\/\/|\/(?!\/))/i.test(String(href ?? '').trim());

const markdown = new Marked({
  breaks: true,
  renderer: {
    link: (href, title, text) => (isSafeHref(href) ? false : text),
    image: (href, title, text) => text, // une image chargerait une adresse choisie par le modèle
  },
});

/**
 * Message du chat (markdown) -> HTML. Le HTML du texte est neutralisé : une réponse du modèle ou un texte collé
 * ne peut donc jamais exécuter de code dans la page.
 */
export const toSafeHtml = (text) =>
  markdown.parse(String(text ?? '').replace(/</g, '&lt;'));
