// Espace personnel SANS React ni réseau : profil, questions, avocat, liens reçus par e-mail.
import { parseExpiry, passwordProblem } from '../auth/authLogic.js';
import { CATEGORIES, normalizeQuestion } from '../forum/forumLogic.js';
import { normalizeLawyer } from '../lawyers/lawyerLogic.js';

const time = (value) => (value ? parseExpiry(value) : Number.NaN);

export function normalizeProfile(raw) {
  return {
    fullName: String(raw?.fullName ?? ''),
    email: String(raw?.email ?? ''),
    roles: Array.isArray(raw?.roles) ? raw.roles : [],
    createdAt: time(raw?.createdAt),
    emailNotifications: raw?.emailNotifications === true,
    canRename: raw?.canRename === true,
    canDelete: raw?.canDelete === true,
    posts: Number(raw?.posts) || 0,
  };
}

/** Question vue par son auteur : réponses non lues et masquage éventuel. */
export function normalizeMyQuestion(raw) {
  return {
    ...normalizeQuestion(raw),
    newAnswers: Number(raw?.newAnswers) || 0,
    hidden: raw?.hidden === true,
    hiddenReason: String(raw?.hiddenReason ?? ''),
  };
}

const categoryOf = (value) => (CATEGORIES.includes(value) ? value : 'autre');

/** Réponse d'un avocat à une de mes questions, avec sa photo. */
export function normalizeReceived(raw) {
  return {
    id: String(raw?.id ?? ''),
    questionId: String(raw?.questionId ?? ''),
    title: String(raw?.title ?? ''),
    category: categoryOf(raw?.category),
    body: String(raw?.body ?? ''),
    authorName: String(raw?.authorName ?? ''),
    photoId: raw?.photoId ?? null,
    createdAt: time(raw?.createdAt),
  };
}

export function questionStats(questions) {
  return {
    total: questions.length,
    answered: questions.filter((q) => q.answersCount > 0).length,
    newAnswers: questions.reduce((sum, q) => sum + q.newAnswers, 0),
  };
}

export function normalizeLawyerSpace(raw) {
  return {
    profile: normalizeLawyer(raw?.profile),
    domains: (Array.isArray(raw?.domains) ? raw.domains : []).filter((d) =>
      CATEGORIES.includes(d),
    ),
    unanswered: (Array.isArray(raw?.unanswered) ? raw.unanswered : []).map(
      normalizeQuestion,
    ),
    answers: (Array.isArray(raw?.answers) ? raw.answers : []).map((a) => ({
      id: String(a?.id ?? ''),
      questionId: String(a?.questionId ?? ''),
      title: String(a?.title ?? ''),
      category: categoryOf(a?.category),
      body: String(a?.body ?? ''),
      createdAt: time(a?.createdAt),
      hidden: a?.hidden === true,
      hiddenReason: String(a?.hiddenReason ?? ''),
    })),
  };
}

/** Jours restants avant la fin d'une vérification (0 si elle est passée, null si inconnue). */
export function daysLeft(until, now = Date.now()) {
  if (!Number.isFinite(until)) return null;
  return Math.max(0, Math.ceil((until - now) / 86_400_000));
}

export function newPasswordErrors({ password, confirm }) {
  const errors = {};
  const problem = passwordProblem(password ?? '');
  if (problem) errors.password = problem;
  if (password !== confirm) errors.confirm = 'auth.err.confirmMismatch';
  return errors;
}

export function passwordChangeErrors({ current, password, confirm }) {
  const errors = {};
  if (!current) errors.current = 'auth.err.passwordRequired';
  Object.assign(errors, newPasswordErrors({ password, confirm }));
  return errors;
}

/**
 * Secrets d'un lien reçu par e-mail : « #email=…&token=… ». Ils sont après « # » pour que le navigateur
 * ne les envoie à aucun serveur. Renvoie {} si le lien est incomplet.
 */
export function parseSecretLink(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  return Object.fromEntries([...params].filter(([, value]) => value));
}

// ---------- Articles favoris ----------

/** Articles favoris dans l'ordre choisi par l'API ; un identifiant inconnu (texte retiré) est ignoré. */
export function favoriteArticles(articles, ids) {
  const byId = new Map(articles.map((article) => [article.id, article]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
