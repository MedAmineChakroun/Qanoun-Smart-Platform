// Logique du chat SANS React ni réseau : requête vers l'API d'Amine (POST /chat/ask),
// mise en forme de la réponse avec ses sources, messages d'erreur, historique local.
//
// Contrat (frontend -> API d'Amine -> service d'Aymen) :
//   POST {VITE_AUTH_API_URL}/chat/ask      Authorization: Bearer <jeton d'Amine>
//   corps    : { question, conversation_id, history: [{ question, answer }] } (deux échanges au plus)
//   réponse  : { answer, sources: [{ code, article, type, extrait }], lang, mode }
//   mode     : « redige » (phrases écrites par un modèle), « extraits » (articles mot à mot) ou « hors_sujet »
//   (type = "article" | "faq" ; on tolère aussi la forme { metadata: { code, article, type } })
//   erreurs  : 401 pas connecté · 400 question refusée · 429 IA occupée · 502 IA injoignable ou en panne · 504 trop lent

import { articleLabel, codeBySigle } from '../../data/codes.js';

export const ASK_TIMEOUT_MS = 5 * 60 * 1000; // le modèle local peut être lent
export const MAX_SOURCES = 8;
export const HISTORY_LIMIT = 50;
export const TURNS_SENT = 2; // échanges précédents envoyés pour comprendre « et sinon ? »
const TURN_CHARS = 1500;
const FEEDBACK_CHARS = 6000;

export function buildAskPayload({ question, conversationId, history = [] }) {
  return {
    question: String(question ?? '').trim(),
    conversation_id: String(conversationId ?? ''),
    history,
  };
}

/** Réponse affichée -> texte simple : sans la liste des sources, le rappel ni les adresses des liens. */
export const plainAnswer = (message) =>
  String(message ?? '')
    .replace(/\n\n\*\*[^*\n]+ :\*\*\n- [\s\S]*$/, '')
    .replace(/\]\([^)\s]*\)/g, ']')
    .replace(/\[\[/g, '[')
    .replace(/\]\]/g, ']')
    .trim();

/** Échanges terminés avant la dernière question de la discussion, du plus ancien au plus récent. */
export function buildHistory(messages) {
  const list = messages ?? [];
  const last = list.map((m) => m.role).lastIndexOf('user');
  const turns = [];
  for (let i = 1; i < last; i += 1) {
    const [question, answer] = [list[i - 1], list[i]];
    // une erreur (« service injoignable ») n'est pas une réponse
    if (question.role === 'user' && answer.role !== 'user' && answer.answered)
      turns.push({
        question: question.message.trim().slice(0, 2000),
        answer: plainAnswer(answer.message).slice(0, TURN_CHARS),
      });
  }
  return turns
    .filter((turn) => turn.question && turn.answer)
    .slice(-TURNS_SENT);
}

/** Avis envoyé à l'API quand la personne clique sur « utile » ou « inutile ». */
export const buildFeedback = ({ id, helpful, question, answer }) => ({
  id,
  helpful,
  question: question.trim().slice(0, 2000),
  answer: answer.trim().slice(0, FEEDBACK_CHARS),
});

const CATEGORY_OF_CODE = {
  CT: 'travail',
  CSP: 'famille',
  CP: 'penal',
  CPP: 'penal',
  CSC: 'societes',
  CCOM: 'societes',
  COC: 'civil',
  CPCC: 'civil',
};
const HOUSING =
  /loyer|locataire|bailleur|propriétaire|logement|appartement|caution locative|\bbail\b|إيجار|كراء|مكتري|مالك|مسكن/i;

/** Catégorie du forum la plus probable, d'après la question et le code du premier article cité. */
export function forumCategory(question, sources) {
  if (HOUSING.test(question)) return 'immobilier';
  return CATEGORY_OF_CODE[sources?.[0]?.code] ?? 'autre';
}

/** Question du chat -> formulaire du forum déjà rempli ; la personne le relit avant de publier. */
export function forumDraft(question, category) {
  const text = String(question ?? '').trim();
  const line = text.split('\n')[0].trim();
  const title =
    line.length > 150 ? `${line.slice(0, 149).replace(/\s+\S*$/, '')}…` : line;
  return { title, body: text, category: category ?? '' };
}

function normalizeSource(raw) {
  const meta = raw?.metadata ?? {};
  return {
    code: String(raw?.code ?? meta.code ?? '').trim(),
    article: String(raw?.article ?? meta.article ?? '').trim(),
    type: (raw?.type ?? meta.type) === 'faq' ? 'faq' : 'article',
  };
}

/** Réponse brute du service -> { answer, sources, lang, written } (jamais d'exception). */
export function normalizeAskResponse(raw) {
  return {
    answer: typeof raw?.answer === 'string' ? raw.answer.trim() : '',
    sources: Array.isArray(raw?.sources)
      ? raw.sources.map(normalizeSource).filter((s) => s.code)
      : [],
    lang: raw?.lang === 'ar' ? 'ar' : 'fr',
    written: raw?.mode === 'redige',
  };
}

// Le texte est ensuite rendu en HTML (marked) : on neutralise les balises dans les libellés.
const safe = (s) => String(s).replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Lien vers l'article dans la page de son code (aucun lien si le code est inconnu ou sans numéro d'article). */
export function articleLink(code, article) {
  const info = codeBySigle(code);
  if (!info || !article) return '';
  return `/codes/${info.slug}?q=${encodeURIComponent(`article ${article}`)}`;
}

/** Libellés des sources (markdown), sans doublon, dans l'ordre de pertinence. */
export function sourceLabels(
  sources,
  { articleAbbr = 'art.', faqDraft = 'FAQ', lang = 'fr' } = {},
) {
  const seen = new Set();
  const out = [];
  for (const s of sources ?? []) {
    const key = `${s.code}|${s.article}|${s.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const info = codeBySigle(s.code); // le service renvoie les sigles (CT, COC…)
    const name = info ? info[lang === 'ar' ? 'ar' : 'fr'] : s.code;
    const separator = lang === 'ar' ? '، ' : ', ';
    const base = s.article
      ? `${name}${separator}${articleAbbr} ${articleLabel(s.article, lang)}`
      : name;
    const text = safe(s.type === 'faq' ? `${base} (${faqDraft})` : base);
    const link = s.type === 'faq' ? '' : articleLink(s.code, s.article);
    out.push(link ? `[${text}](${link})` : text);
    if (out.length >= MAX_SOURCES) break;
  }
  return out;
}

/** Dans une réponse rédigée, « [Code du travail, art. 14-bis] » devient un lien vers l'article (s'il est dans les sources). */
export function linkCitations(answer, labels) {
  return labels.reduce((text, label) => {
    const [, name] = label.match(/^\[(.+)\]\(.+\)$/) ?? [];
    if (!name) return text;
    return text
      .split(`[${name}]`)
      .reduce(
        (done, next) =>
          `${done}${next.startsWith('(') ? `[${name}]` : `[${label}]`}${next}`,
      );
  }, answer);
}

/** Texte (markdown) du message de l'assistant : réponse, liste des sources, rappel si la réponse est rédigée. */
export function formatAnswer(result, labels = {}) {
  const {
    sourcesTitle = 'Sources',
    noAnswer = '',
    articleAbbr,
    faqDraft,
    written = '',
    lang,
  } = labels;
  const answer = result?.answer?.trim() ? result.answer.trim() : noAnswer;
  const list = sourceLabels(result?.sources, { articleAbbr, faqDraft, lang });
  if (list.length === 0) return answer;
  const sources = `**${sourcesTitle} :**\n${list.map((l) => `- ${l}`).join('\n')}`;
  if (!result.written) return `${answer}\n\n${sources}`;
  return [linkCitations(answer, list), sources, written && `_${written}_`]
    .filter(Boolean)
    .join('\n\n');
}

/** Clé de traduction du message d'erreur à montrer à l'utilisateur. */
export function askErrorKey(error) {
  if (error?.name === 'AbortError') return 'chat.err.timeout';
  const status = error?.status;
  if (!status) return 'chat.err.network';
  if (status === 401 || status === 403) return 'chat.err.unauthorized';
  if (status === 429 || status === 503) return 'chat.err.busy';
  if (status === 502) return 'chat.err.network'; // l'API d'Amine ne joint pas le service d'IA
  if (status === 504) return 'chat.err.timeout';
  if (status === 400 || status === 422) return 'chat.err.invalid';
  return 'chat.err.server';
}

// ---- Historique local (le service d'Aymen ne garde pas l'historique) ----

export const historyKey = (userId) => `qanoun.chat.${userId}`;

const isConversation = (c) =>
  c &&
  typeof c.id === 'string' &&
  Array.isArray(c.messages) &&
  c.messages.every(
    (m) =>
      m &&
      typeof m.message === 'string' &&
      (m.role === 'user' || m.role === 'assistant'),
  );

/** Conversations enregistrées pour cet utilisateur ([] si rien ou si le contenu est abîmé). */
export function loadConversations(storage, userId) {
  if (!userId) return [];
  try {
    const parsed = JSON.parse(storage?.getItem(historyKey(userId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isConversation) : [];
  } catch {
    return [];
  }
}

export function saveConversations(storage, userId, conversations) {
  if (!userId) return;
  try {
    storage?.setItem(
      historyKey(userId),
      JSON.stringify((conversations ?? []).slice(-HISTORY_LIMIT)),
    );
  } catch {
    /* stockage plein ou refusé : l'historique reste en mémoire pour la session */
  }
}
