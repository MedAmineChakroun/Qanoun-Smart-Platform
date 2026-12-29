// Tableau de bord de l'administrateur SANS React ni réseau.
import {
  ROLE_ADMIN,
  ROLE_CITOYEN,
  ROLE_LAWYER,
  emailProblem,
  parseExpiry,
} from '../auth/authLogic.js';
import { normalizeQuestion } from '../forum/forumLogic.js';

export const REPORT_REASONS = [
  'insulte',
  'donnees',
  'publicite',
  'faux',
  'autre',
];
export const COMMENT_MAX = 500;

const time = (value) => (value ? parseExpiry(value) : Number.NaN);
const count = (value) => Math.max(0, Number(value) || 0);
const counts = (raw, keys) =>
  Object.fromEntries(keys.map((key) => [key, count(raw?.[key])]));

export function normalizeDashboard(raw) {
  return {
    users: counts(raw?.users, ['total', 'citizens', 'lawyers', 'suspended']),
    lawyers: counts(raw?.lawyers, [
      'pending',
      'codeSent',
      'verified',
      'toRenew',
    ]),
    forum: counts(raw?.forum, ['questions', 'unanswered', 'hidden', 'reports']),
    newsletter: counts(raw?.newsletter, ['confirmed', 'waiting']),
    chat: counts(raw?.chat, ['helpful', 'notHelpful']),
    activity: {
      today: String(raw?.activity?.today ?? ''),
      signups: raw?.activity?.signups ?? {},
      questions: raw?.activity?.questions ?? {},
      answers: raw?.activity?.answers ?? {},
      categories: (Array.isArray(raw?.activity?.categories)
        ? raw.activity.categories
        : []
      ).map((row) => ({
        day: String(row?.day ?? ''),
        category: String(row?.category ?? 'autre'),
        count: count(row?.count),
      })),
    },
    recent: (Array.isArray(raw?.recent) ? raw.recent : []).map((question) => ({
      ...normalizeQuestion(question),
      photoId: question?.photoId ?? null,
    })),
    emailMode: ['smtp', 'dossier'].includes(raw?.emailMode)
      ? raw.emailMode
      : 'aucun',
  };
}

/** Ce qui attend une décision, le plus urgent d'abord. Les lignes à zéro ne sont pas affichées. */
export function todoList({ forum, lawyers, chat }) {
  return [
    { key: 'reports', count: forum.reports, to: '/admin/moderation' },
    { key: 'pending', count: lawyers.pending, to: '/admin/avocats' },
    { key: 'toRenew', count: lawyers.toRenew, to: '/admin/avocats' },
    { key: 'chat', count: chat.notHelpful, to: '/admin/avis' },
  ].filter((item) => item.count > 0);
}

/** Avis sur les réponses du chat : l'API ne donne jamais le nom de la personne. */
export function normalizeFeedback(raw) {
  return {
    ...counts(raw, ['helpful', 'notHelpful']),
    items: (Array.isArray(raw?.items) ? raw.items : []).map((item) => ({
      id: String(item?.id ?? ''),
      question: String(item?.question ?? ''),
      answer: String(item?.answer ?? ''),
      createdAt: time(item?.createdAt),
    })),
  };
}

export function normalizeUser(raw) {
  let role = ROLE_CITOYEN;
  if (raw?.isAdmin === true) role = ROLE_ADMIN;
  else if (raw?.isLawyer === true) role = ROLE_LAWYER;
  return {
    id: String(raw?.id ?? ''),
    fullName: String(raw?.fullName ?? ''),
    email: String(raw?.email ?? ''),
    photoId: raw?.photoId ?? null,
    role,
    createdAt: time(raw?.createdAt),
    suspended: Boolean(raw?.suspendedAt),
    suspensionReason: String(raw?.suspensionReason ?? ''),
    posts: count(raw?.questions) + count(raw?.answers),
  };
}

/** Message signalé ou masqué (`kind` : questions | answers). */
export function normalizeReported(raw) {
  return {
    kind: raw?.kind === 'answers' ? 'answers' : 'questions',
    id: String(raw?.id ?? ''),
    questionId: String(raw?.questionId ?? ''),
    title: String(raw?.title ?? ''),
    body: String(raw?.body ?? ''),
    authorName: String(raw?.authorName ?? ''),
    createdAt: time(raw?.createdAt),
    answersCount: count(raw?.answersCount),
    hidden: raw?.hidden === true,
    hiddenReason: String(raw?.hiddenReason ?? ''),
    reports: (Array.isArray(raw?.reports) ? raw.reports : []).map((report) => ({
      reason: REPORT_REASONS.includes(report?.reason) ? report.reason : 'autre',
      comment: String(report?.comment ?? ''),
      reporterName: String(report?.reporterName ?? ''),
      createdAt: time(report?.createdAt),
    })),
  };
}

export const REPORT_TABS = ['open', 'hidden'];

/** « À traiter » : les plus signalés d'abord. « Masqués » : les plus récents d'abord. */
export function reportedInTab(items, tab) {
  if (tab === 'hidden')
    return items
      .filter((item) => item.hidden)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return items
    .filter((item) => item.reports.length > 0)
    .sort(
      (a, b) =>
        b.reports.length - a.reports.length ||
        (a.createdAt || 0) - (b.createdAt || 0),
    );
}

export function newsletterErrors({ subject, body }) {
  const errors = {};
  const s = (subject ?? '').trim().length;
  const b = (body ?? '').trim().length;
  if (s < 5 || s > 150) errors.subject = 'admin.letter.subjectError';
  if (b < 20 || b > 10000) errors.body = 'admin.letter.bodyError';
  return errors;
}

/** Adresse de l'Ordre pour l'envoi du code : facultative, mais valide si elle est remplie. */
export const sendToError = (email) =>
  email?.trim() ? emailProblem(email) : '';

/** Une valeur de tableur qui commence par = + - @ serait exécutée comme une formule : on l'en empêche. */
const csvCell = (value) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Fichier CSV lisible par Excel en français (séparateur « ; », accents grâce au BOM). */
export function toCsv(header, rows) {
  return `\uFEFF${[header, ...rows]
    .map((row) => row.map(csvCell).join(';'))
    .join('\r\n')}\r\n`;
}

/** Propose le fichier au téléchargement. */
export function saveCsv(name, csv) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
