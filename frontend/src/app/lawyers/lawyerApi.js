import request from '@/app/apiRequest';
import { cleanCode, normalizeLawyer } from './lawyerLogic';

// Avocat : /lawyers/me (rôle Lawyer). Administrateur : /admin/lawyers (rôle Admin).

export const fetchMyProfile = async () =>
  normalizeLawyer(await request('/lawyers/me'));

export const correctMyProfile = async ({ barNumber, section, governorate }) =>
  normalizeLawyer(
    await request('/lawyers/me', {
      method: 'PUT',
      body: { barNumber: barNumber.trim(), section, governorate },
    }),
  );

export const confirmCode = async (code) =>
  normalizeLawyer(
    await request('/lawyers/me/code', {
      method: 'POST',
      body: { code: cleanCode(code) },
    }),
  );

export async function fetchLawyers() {
  const payload = await request('/admin/lawyers');
  return Array.isArray(payload) ? payload.map(normalizeLawyer) : [];
}

const act = (id, action, body = {}) =>
  request(`/admin/lawyers/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body,
  });

/** Le code n'est visible qu'ici, une seule fois : l'API ne garde que son empreinte.
 * `sendTo` : adresse e-mail publiée par l'Ordre, si la plateforme doit envoyer le code elle-même. */
export const createCode = (id, sendTo) =>
  act(id, 'code', sendTo?.trim() ? { sendTo: sendTo.trim() } : {});
export const approveLawyer = (id, note) =>
  act(id, 'approve', { note: note.trim() });
export const rejectLawyer = (id, reason) =>
  act(id, 'reject', { reason: reason.trim() });
