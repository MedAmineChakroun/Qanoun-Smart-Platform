// Jeton de la session courante, lu par les appels API (RTK Query) à chaque requête.
//
// AuthProvider appelle setAuthSession() à chaque connexion / déconnexion. Les appels API n'ont
// donc pas besoin de React : ils demandent simplement getFreshToken().

import { isExpired } from '@/app/auth/authLogic';

let current = null;

export function setAuthSession(session) {
  current = session ?? null;
}

// AuthProvider s'enregistre ici : quand l'API refuse un jeton (mot de passe changé ailleurs, compte suspendu ou supprimé),
// la session est fermée tout de suite.
let onRejected = null;

export function setRejectedHandler(handler) {
  onRejected = handler;
}

export function sessionRejected(token) {
  if (token && current?.token === token) onRejected?.();
}

/** Jeton valide, ou null (visiteur, session expirée). Ne lève jamais d'exception. */
export async function getFreshToken() {
  return current && !isExpired(current) ? current.token : null;
}
