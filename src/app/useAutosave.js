import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../ui';

const isNew = (record) => !(record.draftId || record._id);

/**
 * Saves a moment after the last change, one save at a time, so an older one
 * never lands after a newer one. save(stored, now, before) stores one step and
 * gives what is stored then, or null when nothing changed. flush() stores
 * everything now and gives the stored record; onStored gets it after every save.
 */
export default function useAutosave(edit, opened, save, onStored) {
  const [state, setState] = useState({ saving: false, error: null, upTo: edit });
  const stored = useRef(opened);
  const saved = useRef(edit);
  const latest = useRef({ edit, save, onStored });
  const running = useRef(null);
  useEffect(() => { latest.current = { edit, save, onStored }; });

  const flush = useCallback(() => {
    running.current ||= (async () => {
      setState((s) => ({ ...s, saving: true, error: null }));
      try {
        while (saved.current !== latest.current.edit || isNew(stored.current)) {
          const now = latest.current.edit;
          const draft = await latest.current.save(stored.current, now, saved.current);
          saved.current = now;
          if (draft) { stored.current = draft; latest.current.onStored?.(draft); }
        }
        setState({ saving: false, error: null, upTo: saved.current });
        return stored.current;
      } catch (e) {
        setState((s) => ({ ...s, saving: false, error: e.message }));
        throw e;
      } finally { running.current = null; }
    })();
    return running.current;
  }, []);
  /** A change made elsewhere, such as publishing. */
  const replace = useCallback((draft) => { stored.current = draft; latest.current.onStored(draft); }, []);

  useEffect(() => {
    if (edit === saved.current) return undefined;
    const t = setTimeout(() => flush().catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [edit, flush]);
  useEffect(() => {
    const warn = (e) => { if (saved.current !== latest.current.edit) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      latest.current.onStored = undefined; // the editor is gone; only the last changes are still stored
      if (saved.current !== latest.current.edit) flush().catch((e) => toast(`Your last changes were not saved: ${e.message}`, { tone: 'bad' }));
    };
  }, [flush]);
  return { saving: state.saving || edit !== state.upTo, error: state.error, flush, replace };
}
