import { useEffect, useState } from 'react';
import { api } from '../utils/api.js';

/** The names of the projects a meeting can go to (not the archived ones): { names: null } while loading, `failed` with a message. */
export default function useProjects() {
  const [projects, setProjects] = useState({ names: null });
  useEffect(() => {
    let gone = false;
    api('/projects').then(
      ({ projects: list = [] }) => ({ names: [...new Set(list.filter((p) => p.status !== 'Archived').map((p) => p.name).filter(Boolean))].sort((a, b) => a.localeCompare(b)) }),
      (e) => ({ names: [], failed: e.message }),
    ).then((answer) => { if (!gone) setProjects(answer); });
    return () => { gone = true; };
  }, []);
  return projects;
}
