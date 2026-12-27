// The logo that comes together before the front page. scripts/prerender.mjs puts it into
// index.html in front of the page, so it starts before any of the app has loaded and the
// page loads behind it. Once per visit (a browser tab), and never in anybody's way: not
// with less motion or data saving, not for somebody who goes on to the dashboard, and
// not when the video is slow to come. A click or any key closes it. The logo has no
// ground of its own: it lies on the paper of the wall, like everything else.
import sticker from '../ui/sticker.js';

const intro = `<div id="intro" hidden>
      <style>
        #intro { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; background: #F3ECDE; background: var(--wall, #F3ECDE); cursor: pointer; transition: opacity 250ms; }
        #intro[hidden] { display: none; }
        #intro canvas { width: min(320px, 60vw, 60vh); aspect-ratio: 1; pointer-events: none; }
        #intro button { position: absolute; right: max(20px, env(safe-area-inset-right)); bottom: max(20px, env(safe-area-inset-bottom)); min-width: 72px; min-height: 44px; border: 1px solid #141414; border-radius: 8px; background: #F3ECDE; color: #141414; font: 600 14px Inter Variable, system-ui, sans-serif; cursor: pointer; }
      </style>
      <canvas aria-hidden="true"></canvas>
      <button type="button">Skip</button>
    </div>
    <script>
      (() => {
        const intro = document.getElementById('intro');
        let video;
        const page = document.documentElement.dataset;
        let seen = true; // storage is blocked: rather never than each time
        try { seen = sessionStorage.getItem('intro'); sessionStorage.setItem('intro', 'seen'); } catch { /* see above */ }
        if (seen || 'opening' in page || page.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return intro.remove();
        const close = () => {
          removeEventListener('keydown', close);
          intro.style.opacity = 0;
          intro.style.pointerEvents = 'none';
          setTimeout(() => { video.stop(); intro.remove(); }, 250);
        };
        intro.hidden = false;
        video = (${sticker})(intro.querySelector('canvas'), { mp4: '/landing/intro/logo.mp4', webm: '/landing/intro/logo.webm' }, false);
        intro.addEventListener('click', close);
        addEventListener('keydown', close);
        video.addEventListener('ended', close);
        video.addEventListener('error', close);
        setTimeout(() => { if (!video.currentTime) close(); }, 1000);
        setTimeout(close, 4000);
        intro.film = video; // for the tests
        video.play().catch(close);
      })();
    </script>
    `;

export default intro;
