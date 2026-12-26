// The logo that comes together before the front page. scripts/prerender.mjs puts it into
// index.html in front of the page, so it starts before any of the app has loaded and the
// page loads behind it. Once per visit (a browser tab), and never in anybody's way: not
// with less motion or data saving, not for somebody who goes on to the dashboard, and
// not when the video is slow to come. A click or any key closes it.
const intro = `<div id="intro" hidden>
      <style>
        #intro { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; background: #F3ECDE; cursor: pointer; transition: opacity 250ms; }
        #intro[hidden] { display: none; }
        #intro video { width: min(640px, 92vw); max-height: 70vh; aspect-ratio: 854 / 480; pointer-events: none;
          mask: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent), linear-gradient(transparent, #000 5%, #000 95%, transparent); mask-composite: intersect; }
        #intro button { position: absolute; right: max(20px, env(safe-area-inset-right)); bottom: max(20px, env(safe-area-inset-bottom)); min-width: 72px; min-height: 44px; border: 1px solid #141414; border-radius: 8px; background: #F3ECDE; color: #141414; font: 600 14px Inter Variable, system-ui, sans-serif; cursor: pointer; }
      </style>
      <video muted playsinline aria-hidden="true"></video>
      <button type="button">Skip</button>
    </div>
    <script>
      (() => {
        const intro = document.getElementById('intro');
        const video = intro.querySelector('video');
        const page = document.documentElement.dataset;
        let seen = true; // storage is blocked: rather never than each time
        try { seen = sessionStorage.getItem('intro'); sessionStorage.setItem('intro', 'seen'); } catch { /* see above */ }
        if (seen || 'opening' in page || page.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return intro.remove();
        const close = () => {
          removeEventListener('keydown', close);
          intro.style.opacity = 0;
          intro.style.pointerEvents = 'none';
          setTimeout(() => { video.removeAttribute('src'); video.load(); intro.remove(); }, 250);
        };
        intro.hidden = false;
        intro.addEventListener('click', close);
        addEventListener('keydown', close);
        video.addEventListener('ended', close);
        video.addEventListener('error', close);
        setTimeout(() => { if (!video.currentTime) close(); }, 1500);
        setTimeout(close, 5000);
        video.src = '/landing/intro/logo.' + (video.canPlayType('video/mp4; codecs="avc1.640020"') ? 'mp4' : 'webm');
        video.play().catch(close);
      })();
    </script>
    `;

export default intro;
