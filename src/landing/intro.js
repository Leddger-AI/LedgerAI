// The logo that comes together before the front page. scripts/prerender.mjs puts it into
// index.html in front of the page, so it starts before any of the app has loaded and the
// page loads behind it. Once per visit (a browser tab), and never in anybody's way: not
// with less motion or data saving, not for somebody who goes on to the dashboard, and
// not when the video does not come. Nothing else ends it: it always plays to its end. The
// logo has no ground of its own: it lies on the paper of the wall, like everything else.
import sticker from '../ui/sticker.js';

const intro = `<div id="intro" hidden>
      <style>
        #intro { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; background: #F3ECDE; background: var(--wall, #F3ECDE); transition: opacity 250ms; }
        #intro[hidden] { display: none; }
        #intro canvas { width: min(320px, 60vw, 60vh); aspect-ratio: 1; pointer-events: none; }
      </style>
      <canvas aria-hidden="true"></canvas>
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
          intro.style.opacity = 0;
          intro.style.pointerEvents = 'none';
          setTimeout(() => { video.stop(); intro.remove(); }, 250);
        };
        intro.hidden = false;
        video = (${sticker})(intro.querySelector('canvas'), { mp4: '/landing/intro/logo.mp4', webm: '/landing/intro/logo.webm' }, false);
        video.addEventListener('ended', close);
        video.addEventListener('error', close);
        setTimeout(() => { if (!video.currentTime) close(); }, 2000);
        setTimeout(close, 8000); // it takes 3.2 seconds; this is for a video that gets stuck
        intro.film = video; // for the tests
        video.play().catch(close);
      })();
    </script>
    `;

export default intro;
