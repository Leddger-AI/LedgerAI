import { setPaused, usePaused } from './useStory.js';

/** Stops everything on the front page that moves by itself. */
export default function Pause() {
  const paused = usePaused();
  return (
    <button className="landing-pause" type="button" onClick={() => setPaused(!paused)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paused ? 'M7 4v16l13-8z' : 'M7 4h4v16H7zM14 4h4v16h-4z'} /></svg>
      {paused ? 'Play' : 'Pause'}<span className="ui-hidden"> the moving pictures</span>
    </button>
  );
}
