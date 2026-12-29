import { useAuth } from '@/app/auth/AuthContext.jsx';
import { ROLE_LAWYER, hasRole } from '@/app/auth/authLogic';
import useAsync from '@/app/forum/useAsync';
import { fetchMyProfile } from './lawyerApi';

/**
 * État de vérification de l'avocat connecté : '' (pas un avocat, ou en cours de chargement), 'verified', 'pending'…
 * Sert à l'affichage seulement : c'est l'API qui refuse une réponse au forum.
 */
export default function useMyLawyerStatus() {
  const { user } = useAuth();
  const isLawyer = hasRole(user, ROLE_LAWYER);
  const { data, error } = useAsync(
    () => (isLawyer ? fetchMyProfile() : Promise.resolve(null)),
    [isLawyer, user?.id],
  );
  if (!isLawyer) return '';
  return error ? 'unknown' : data?.status ?? '';
}
