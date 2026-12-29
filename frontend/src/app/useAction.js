import { useCallback, useState } from 'react';

/** Lance une action de l'API : `busy` pendant l'envoi, `errors` (clés de traduction) si elle échoue. */
export default function useAction() {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);

  const run = useCallback(async (job) => {
    setBusy(true);
    setErrors([]);
    try {
      await job();
      return true;
    } catch (error) {
      setErrors(error.messages ?? ['auth.err.generic']);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, errors, setErrors, run };
}
