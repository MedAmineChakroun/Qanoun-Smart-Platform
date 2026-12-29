import { sessionRejected } from '@/app/authToken';
import apiRequest from '@/app/apiRequest';
import {
  buildAskPayload,
  buildFeedback,
  normalizeAskResponse,
} from './askLogic';

// Le chat passe par l'API d'Amine (même adresse que l'authentification) : POST /api/chat/ask.
// C'est elle qui transmet la question au service d'Aymen ; le navigateur ne le contacte jamais.
const API_URL = (
  import.meta.env.VITE_AUTH_API_URL ?? 'http://localhost:5290/api'
).replace(/\/+$/, '');

/**
 * Pose une question (API d'Amine, qui la transmet au service d'Aymen). Renvoie { answer, sources, lang }.
 * En cas d'échec, lève une erreur portant `status` (HTTP) ou `name` ('AbortError' = délai dépassé),
 * que askErrorKey() transforme en message pour l'utilisateur.
 */
export async function askRequest({
  question,
  conversationId,
  history,
  token,
  signal,
}) {
  let response;
  try {
    response = await fetch(`${API_URL}/chat/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(
        buildAskPayload({ question, conversationId, history }),
      ),
      signal,
    });
  } catch (e) {
    throw Object.assign(new Error('network'), {
      name: e?.name === 'AbortError' ? 'AbortError' : 'NetworkError',
    });
  }
  if (response.status === 401) sessionRejected(token);
  if (!response.ok)
    throw Object.assign(new Error(`HTTP ${response.status}`), {
      status: response.status,
    });
  return normalizeAskResponse(await response.json());
}

/** Avis sur une réponse (`id` : identifiant du message). Rien n'est envoyé sans un clic de la personne. */
export const sendFeedback = (feedback) =>
  apiRequest('/chat/feedback', {
    method: 'POST',
    body: buildFeedback(feedback),
  });

export const removeFeedback = (id) =>
  apiRequest(`/chat/feedback/${encodeURIComponent(id)}`, { method: 'DELETE' });
