import apiRequest from '@/app/apiRequest';
import {
  normalizeDashboard,
  normalizeFeedback,
  normalizeReported,
  normalizeUser,
} from './adminLogic';

// Routes réservées au rôle Admin (/admin/…).

export const fetchDashboard = async () =>
  normalizeDashboard(await apiRequest('/admin/dashboard'));

export async function fetchUsers(search, page) {
  const query = new URLSearchParams({ search, page });
  const payload = await apiRequest(`/admin/users?${query}`);
  return {
    total: Number(payload?.total) || 0,
    page: Number(payload?.page) || 1,
    pageSize: Number(payload?.pageSize) || 25,
    items: (payload?.items ?? []).map(normalizeUser),
  };
}

const post = (path, body) => apiRequest(path, { method: 'POST', body });
const user = (id) => `/admin/users/${encodeURIComponent(id)}`;

export const suspendUser = (id, reason) =>
  post(`${user(id)}/suspend`, { reason: reason.trim() });
export const reactivateUser = (id) => post(`${user(id)}/reactivate`, {});

export const removeUserPhoto = (id) =>
  apiRequest(`${user(id)}/photo`, { method: 'DELETE' });

export async function fetchReported() {
  const payload = await apiRequest('/admin/moderation');
  return Array.isArray(payload) ? payload.map(normalizeReported) : [];
}

const message = ({ kind, id }) =>
  `/admin/moderation/${kind}/${encodeURIComponent(id)}`;

export const hideMessage = (item, reason) =>
  post(`${message(item)}/hide`, { reason: reason.trim() });
export const restoreMessage = (item) => post(`${message(item)}/restore`, {});
export const dismissReports = (item) => post(`${message(item)}/dismiss`, {});
export const deleteMessage = (item) =>
  apiRequest(message(item), { method: 'DELETE' });

export const fetchFeedback = async (helpful) =>
  normalizeFeedback(await apiRequest(`/admin/feedback?helpful=${helpful}`));

export const removeFeedback = (id) =>
  apiRequest(`/admin/feedback/${encodeURIComponent(id)}`, { method: 'DELETE' });

export async function fetchNewsletter() {
  const payload = await apiRequest('/admin/newsletter');
  return {
    emailMode: payload?.emailMode ?? 'aucun',
    subscribers: (payload?.subscribers ?? []).map((s) => ({
      id: String(s.id),
      email: String(s.email),
      subscribedAt: s.subscribedAt,
      confirmed: s.confirmed === true,
    })),
  };
}

export const sendNewsletter = ({ subject, body }) =>
  post('/admin/newsletter/send', {
    subject: subject.trim(),
    body: body.trim(),
  });
export const removeSubscriber = (id) =>
  apiRequest(`/admin/newsletter/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
