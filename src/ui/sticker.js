/**
 * Plays a moving picture without a ground of its own, so that it lies on the paper
 * like a sticker. No video format can do that in every browser, so the file holds
 * the picture above and, below it, white where the picture is solid. This puts the
 * two together on `canvas`. Returns the hidden video, with `stop()` to end it.
 * intro.js writes this function into index.html: it must not use anything outside itself.
 */
export default function sticker(canvas, { mp4, webm }, loop) {
  const video = document.createElement('video');
  const both = document.createElement('canvas');
  const from = both.getContext('2d', { willReadFrequently: true });
  const pen = canvas.getContext('2d');
  let shown = -1;
  let next = 0;
  const draw = () => {
    next = requestAnimationFrame(draw);
    const frame = Math.floor(video.currentTime * 30);
    if (video.readyState < 2 || frame === shown) return;
    shown = frame;
    const { videoWidth: width, videoHeight } = video;
    const height = videoHeight / 2;
    if (both.height !== videoHeight) {
      Object.assign(both, { width, height: videoHeight });
      Object.assign(canvas, { width, height });
    }
    from.drawImage(video, 0, 0);
    const picture = from.getImageData(0, 0, width, height);
    const solid = from.getImageData(0, height, width, height).data;
    for (let i = 0; i < solid.length; i += 4) picture.data[i + 3] = (solid[i] - 10) * 1.09; // 0 to 255; what compression left is cut off
    pen.putImageData(picture, 0, 0);
  };
  Object.assign(video, { muted: true, playsInline: true, loop, src: video.canPlayType('video/mp4; codecs="avc1.640020"') ? mp4 : webm });
  video.stop = () => { cancelAnimationFrame(next); video.removeAttribute('src'); video.load(); };
  next = requestAnimationFrame(draw);
  return video;
}
