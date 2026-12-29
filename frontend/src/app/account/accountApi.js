import apiRequest from '@/app/apiRequest';
import { AuthError, call } from '@/app/auth/authApi';
import { extractErrors } from '@/app/auth/authLogic';
import {
  normalizeLawyerSpace,
  normalizeMyQuestion,
  normalizeProfile,
  normalizeReceived,
} from './accountLogic';

// ---------- Compte (/me) ----------

export const fetchProfile = async () =>
  normalizeProfile(await apiRequest('/me'));

/** Renvoie une nouvelle session (le nom est écrit dans le jeton) : à passer à renewSession(). */
export const updateProfile = ({ fullName, emailNotifications }) =>
  apiRequest('/me', {
    method: 'PUT',
    body: { fullName: fullName.trim(), emailNotifications },
  });

export const changePassword = ({ current, password }) =>
  apiRequest('/me/password', {
    method: 'POST',
    body: { currentPassword: current, newPassword: password },
  });

/** `image` : Blob JPEG déjà recadré. Renvoie { photoId }. */
export const savePhoto = (image) =>
  apiRequest('/me/photo', { method: 'PUT', body: image });

export const removePhoto = () => apiRequest('/me/photo', { method: 'DELETE' });

export const deleteAccount = ({ password, deletePosts }) =>
  apiRequest('/me/delete', { method: 'POST', body: { password, deletePosts } });

// ---------- Tableaux de bord ----------

export async function fetchMyQuestions() {
  const payload = await apiRequest('/me/questions');
  return Array.isArray(payload) ? payload.map(normalizeMyQuestion) : [];
}

export async function fetchMyAnswers() {
  const payload = await apiRequest('/me/answers');
  return Array.isArray(payload) ? payload.map(normalizeReceived) : [];
}

export const fetchLawyerSpace = async () =>
  normalizeLawyerSpace(await apiRequest('/lawyers/me/dashboard'));

export const saveDomains = (domains) =>
  apiRequest('/lawyers/me/domains', { method: 'PUT', body: { domains } });

// ---------- Articles favoris ----------

export async function fetchFavorites() {
  const payload = await apiRequest('/me/favorites');
  return Array.isArray(payload) ? payload.map(String) : [];
}

export const setFavorite = (articleId, favorite) =>
  apiRequest(`/me/favorites/${encodeURIComponent(articleId)}`, {
    method: favorite ? 'PUT' : 'DELETE',
  });

// ---------- Liens reçus par e-mail (sans connexion) ----------

async function publicPost(path, body) {
  const { status, payload } = await call(path, { method: 'POST', body });
  if (status < 200 || status >= 300)
    throw new AuthError(extractErrors(status, payload));
  return payload;
}

export const forgotPassword = (email) =>
  publicPost('/auth/forgot-password', { email: email.trim() });

export const resetPassword = ({ email, token, password }) =>
  publicPost('/auth/reset-password', { email, token, password });

export const confirmNewsletter = (token) =>
  publicPost('/newsletter/confirm', { token });

export const unsubscribeNewsletter = (token) =>
  publicPost('/newsletter/unsubscribe', { token });
