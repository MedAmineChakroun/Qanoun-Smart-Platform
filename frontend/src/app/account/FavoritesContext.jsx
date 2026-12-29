import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from '@/app/auth/AuthContext.jsx';
import { fetchFavorites, setFavorite } from './accountApi';

const FavoritesContext = createContext(null);

/** Articles favoris du compte connecté, chargés une fois et partagés par toutes les fiches d'article. */
export function FavoritesProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const owner = isAuthenticated ? user?.id : null;
  const [state, setState] = useState({ ids: [], ready: false });

  useEffect(() => {
    let active = true;
    setState({ ids: [], ready: false });
    if (owner)
      fetchFavorites().then(
        (ids) => active && setState({ ids, ready: true }),
        () => {}, // API éteinte : les étoiles restent cachées, la page fonctionne
      );
    return () => {
      active = false;
    };
  }, [owner]);

  /** Change l'étoile tout de suite, puis revient en arrière si l'API refuse. */
  const toggle = useCallback(
    async (id) => {
      const before = state.ids;
      const add = !before.includes(id);
      setState({
        ids: add ? [id, ...before] : before.filter((x) => x !== id),
        ready: true,
      });
      try {
        await setFavorite(id, add);
      } catch (error) {
        setState({ ids: before, ready: true });
        throw error;
      }
    },
    [state.ids],
  );

  const value = useMemo(() => ({ ...state, toggle }), [state, toggle]);
  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export const useFavorites = () =>
  useContext(FavoritesContext) ?? { ids: [], ready: false, toggle: () => {} };
