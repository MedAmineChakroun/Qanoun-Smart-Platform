import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import apiRequest from '@/app/apiRequest';

let last = {}; // gardé d'une page à l'autre : les pastilles ne clignotent pas

/** Compteurs des pastilles, relus à chaque changement de page. API éteinte : pas de pastille. */
export default function useNotifications() {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState(last);
  useEffect(() => {
    let active = true;
    apiRequest('/me/notifications').then(
      (payload) => {
        last = payload ?? {};
        if (active) setCounts(last);
      },
      () => {
        last = {};
        if (active) setCounts(last);
      },
    );
    return () => {
      active = false;
    };
  }, [pathname]);
  return counts;
}
