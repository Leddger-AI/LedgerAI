import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { kept } from './server.js';

/** Loads `path`, and again after reload(). Starts with the last answer, if there is one. Earlier data stays while newer is on its way. null waits. */
export function useApi(path) {
  const [state, setState] = useState(() => ({ data: kept(path) || null, failed: null }));
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let current = true;
    api(path).then(
      (data) => { if (current) setState({ data, failed: null }); },
      (e) => { if (current) setState((was) => ({ ...was, failed: e.message, status: e.status })); },
    );
    return () => { current = false; };
  }, [path, round]);
  return { ...state, reload: useCallback(() => setRound((n) => n + 1), []) };
}
