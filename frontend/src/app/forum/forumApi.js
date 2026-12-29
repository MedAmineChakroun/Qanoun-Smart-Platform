import apiRequest from '@/app/apiRequest';
import { AuthError, call } from '@/app/auth/authApi';
import { extractErrors } from '@/app/auth/authLogic';
import {
  buildQuestionBody,
  forumErrors,
  normalizeAnswer,
  normalizeQuestion,
} from './forumLogic';

// API ASP.NET : GET /forum/questions, GET /forum/questions/{id},
// POST /forum/questions (rôle Citoyen), POST /forum/questions/{id}/answers (rôle Lawyer).

const ok = (status) => status >= 200 && status < 300;

async function request(path, options) {
  const { status, payload } = await call(path, options);
  if (!ok(status))
    throw new AuthError(forumErrors(status, payload, extractErrors));
  return payload;
}

export async function fetchQuestions() {
  const payload = await request('/forum/questions');
  const list = Array.isArray(payload) ? payload : payload?.items;
  return Array.isArray(list) ? list.map(normalizeQuestion) : [];
}

/** Avec un jeton, l'API indique aussi les messages écrits par la personne (`mine`). */
export async function fetchQuestion(id, token) {
  const payload = await request(`/forum/questions/${encodeURIComponent(id)}`, {
    token,
  });
  return normalizeQuestion(payload);
}

export async function createQuestion(form, token) {
  const payload = await request('/forum/questions', {
    method: 'POST',
    body: buildQuestionBody(form),
    token,
  });
  return normalizeQuestion(payload);
}

export async function createAnswer(questionId, body, token) {
  const payload = await request(
    `/forum/questions/${encodeURIComponent(questionId)}/answers`,
    {
      method: 'POST',
      body: { body: body.trim() },
      token,
    },
  );
  return normalizeAnswer(payload);
}

// `kind` : questions | answers
const message = (kind, id) => `/forum/${kind}/${encodeURIComponent(id)}`;

/** L'auteur a ouvert sa question : ses réponses ne sont plus « nouvelles ». */
export const markSeen = (id) =>
  apiRequest(`${message('questions', id)}/seen`, { method: 'POST' });

export const deleteOwnMessage = (kind, id) =>
  apiRequest(message(kind, id), { method: 'DELETE' });

export const reportMessage = (kind, id, { reason, comment }) =>
  apiRequest(`${message(kind, id)}/report`, {
    method: 'POST',
    body: { reason, comment: comment.trim() || null },
  });
