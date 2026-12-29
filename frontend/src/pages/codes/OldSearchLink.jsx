import { Navigate, useSearchParams } from 'react-router-dom';

/** Les anciennes conversations du chat contiennent des liens « /recherche?q=…&code=… » : ils ouvrent la page du code. */
export default function OldSearchLink() {
  const [params] = useSearchParams();
  const code = params.get('code');
  const q = params.get('q');
  if (!code) return <Navigate to="/codes" replace />;
  return (
    <Navigate
      to={`/codes/${encodeURIComponent(code)}${q ? `?q=${encodeURIComponent(q)}` : ''}`}
      replace
    />
  );
}
