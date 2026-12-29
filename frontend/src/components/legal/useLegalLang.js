import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/libs/i18n/i18n.js';

const STORAGE_KEY = 'qanoun-legal-lang';
export const LEGAL_LANGS = ['fr', 'ar', 'both'];

const listeners = new Set();
let both = false;
try {
  both = window.localStorage.getItem(STORAGE_KEY) === 'both';
} catch {
  /* stockage indisponible */
}

/**
 * « fr » ou « ar » : tout le site passe dans cette langue, menus et articles, pour ne jamais mélanger les deux.
 * « both » : les deux textes d'un article côte à côte ; les menus ne changent pas.
 */
export function setLegalLang(value) {
  both = value === 'both';
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* stockage indisponible : on garde la valeur en mémoire */
  }
  if (!both) i18n.changeLanguage(value);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Langue des articles affichés : celle du site, ou « both ». */
export default function useLegalLang() {
  const { i18n: site } = useTranslation();
  const showBoth = useSyncExternalStore(subscribe, () => both);
  if (showBoth) return 'both';
  return site.language === 'ar' ? 'ar' : 'fr';
}
