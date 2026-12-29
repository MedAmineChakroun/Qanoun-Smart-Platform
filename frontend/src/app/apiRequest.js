import { AuthError, call } from '@/app/auth/authApi';
import { extractErrors } from '@/app/auth/authLogic';
import { getFreshToken } from '@/app/authToken';

/** Appel de l'API avec le jeton de la session. Lève une AuthError dont `messages` sont des clés de traduction. */
export default async function apiRequest(path, options = {}) {
  const { status, payload } = await call(path, {
    ...options,
    token: await getFreshToken(),
  });
  if (status >= 200 && status < 300) return payload;
  let messages;
  if (status === 401) messages = ['forum.err.loginRequired'];
  else if (status === 403) messages = ['forum.err.forbidden'];
  else messages = extractErrors(status, payload);
  const error = new AuthError(messages);
  error.attemptsLeft = payload?.attemptsLeft;
  throw error;
}
