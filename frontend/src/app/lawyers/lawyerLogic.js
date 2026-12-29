// Vérification des avocats SANS React ni réseau. Les états sont calculés par l'API (LawyerVerification.cs).
import { parseExpiry } from '../auth/authLogic.js';
import { GOVERNORATES, SECTIONS } from './lawyerInfo.js';

/** Annuaire public de l'Ordre national des avocats de Tunisie. */
export const DIRECTORY_URL = 'https://avocat.org.tn/annuaire';

export const STATUSES = [
  'pending',
  'code_sent',
  'verified',
  'expired',
  'rejected',
];
export const NOTE_MIN = 10;
export const NOTE_MAX = 500;
export const CODE_LENGTH = 8;
const RENEW_SOON_MS = 30 * 24 * 60 * 60 * 1000; // rappel un mois avant la fin des 12 mois

const time = (value) => (value ? parseExpiry(value) : Number.NaN);

/** Profil renvoyé par l'API (à l'avocat ou à l'administrateur) -> objet utilisable par l'interface. */
export function normalizeLawyer(raw) {
  return {
    id: String(raw?.id ?? ''),
    // un état inconnu ne doit jamais passer pour « vérifié »
    status: STATUSES.includes(raw?.status) ? raw.status : 'pending',
    fullName: String(raw?.fullName ?? ''),
    email: String(raw?.email ?? ''),
    photoId: raw?.photoId ?? null,
    barNumber: String(raw?.barNumber ?? ''),
    sharedNumber: raw?.sharedNumber === true,
    section: SECTIONS.includes(raw?.section) ? raw.section : '',
    governorate: GOVERNORATES.includes(raw?.governorate) ? raw.governorate : '',
    reason: String(raw?.reason ?? ''),
    note: String(raw?.note ?? ''),
    createdAt: time(raw?.createdAt),
    codeExpiresAt: time(raw?.codeExpiresAt),
    verifiedAt: time(raw?.verifiedAt),
    verifiedUntil: time(raw?.verifiedUntil),
  };
}

/** « 1234-5678 », « 1234 5678 » ou chiffres arabes (٠١٢…) -> « 12345678 ». */
export function cleanCode(value) {
  return String(value ?? '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/\D/g, '');
}

export const formatCode = (code) =>
  String(code).replace(/^(\d{4})(\d{4})$/, '$1-$2');

export function noteError(text) {
  const { length } = String(text ?? '').trim();
  if (length < NOTE_MIN) return 'admin.err.noteMin';
  return length > NOTE_MAX ? 'admin.err.noteMax' : '';
}

// ---------- Page de l'administrateur ----------

export const TABS = ['todo', 'renew', 'verified', 'rejected'];

export function needsRenewal(lawyer, now = Date.now()) {
  if (lawyer.status === 'expired') return true;
  return (
    lawyer.status === 'verified' && lawyer.verifiedUntil - now < RENEW_SOON_MS
  );
}

function inTab(lawyer, tab, now) {
  if (tab === 'todo')
    return lawyer.status === 'pending' || lawyer.status === 'code_sent';
  if (tab === 'renew') return needsRenewal(lawyer, now);
  return lawyer.status === tab;
}

export function countByTab(lawyers, now = Date.now()) {
  return Object.fromEntries(
    TABS.map((tab) => [
      tab,
      lawyers.filter((lawyer) => inTab(lawyer, tab, now)).length,
    ]),
  );
}

/** Avocats d'un onglet. « À vérifier » : ceux qui attendent une décision d'abord, du plus ancien au plus récent. */
export function lawyersInTab(lawyers, tab, now = Date.now()) {
  const list = lawyers.filter((lawyer) => inTab(lawyer, tab, now));
  const date = ({ createdAt }) => Number(createdAt) || 0;
  if (tab === 'todo') {
    return list.sort(
      (a, b) =>
        Number(a.status === 'code_sent') - Number(b.status === 'code_sent') ||
        date(a) - date(b),
    );
  }
  if (tab === 'renew')
    return list.sort((a, b) => (a.verifiedUntil || 0) - (b.verifiedUntil || 0));
  return list.sort((a, b) => date(b) - date(a));
}
