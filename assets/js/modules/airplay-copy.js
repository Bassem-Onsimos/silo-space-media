/* AirPlay to TVs that refuse a picture taller than 1080 px (e.g. Samsung): a video with a smaller copy
   (data-airplay, see site/_data/airplayCopies.js) switches to it while it is sent to a TV, and back to the
   full-quality file when AirPlay stops, carrying on from the same moment. Safari only (other browsers don't AirPlay).

   Only the video played last reacts. When another video starts while AirPlay is on, the TV moves to it and Safari
   tells the old one it left the TV; if the old one reloaded (and played) then, it would take the TV back, and the two
   would keep switching. The old one stays as it is, paused, and goes back to its full-quality file the next time it
   plays on the phone. */
const WIRELESS_CHANGED = 'webkitcurrentplaybacktargetiswirelesschanged';
let lastPlayed = null;
document.addEventListener('play', (event) => (lastPlayed = event.target), true);

function switchSource(video, source, keepPlaying) {
  const time = video.currentTime;
  video.src = source;
  video.addEventListener(
    'loadedmetadata',
    () => {
      if (time) video.currentTime = time;
      if (keepPlaying) video.play().catch(() => {});
    },
    { once: true },
  );
  video.load();
}

/* the file this video should play now: the copy on a TV, the full-quality file on the phone */
function matchTarget(video, keepPlaying) {
  const airplayCopy = video.dataset.airplay;
  if (!airplayCopy) return;
  const playing = video.currentSrc || video.src; // currentSrc is empty until a newly set file starts loading
  if (video.webkitCurrentPlaybackTargetIsWireless) {
    if (playing === airplayCopy) return;
    video.dataset.fullSource = playing;
    switchSource(video, airplayCopy, keepPlaying);
  } else if (video.dataset.fullSource && playing === airplayCopy) {
    switchSource(video, video.dataset.fullSource, keepPlaying);
  }
}

/* video: the <video>; copy: the AirPlay copy's address (or nothing: then this does nothing) */
export function useAirPlayCopy(video, copy) {
  if (!copy || !('webkitCurrentPlaybackTargetIsWireless' in video)) return;
  video.dataset.airplay = new URL(copy, document.baseURI).href; // full address, to compare with currentSrc
  if (video.dataset.airplayWatched) return;
  video.dataset.airplayWatched = 'true';
  // AirPlay started or stopped: only the video played last switches (sent to a TV: it plays there)
  video.addEventListener(WIRELESS_CHANGED, () => {
    if (video === lastPlayed) matchTarget(video, video.webkitCurrentPlaybackTargetIsWireless || !video.paused);
  });
  // a video starting: on the right file for where it plays (e.g. the old reel, back on the phone, or a new one on a TV)
  video.addEventListener('play', () => matchTarget(video, true));
}

/* the viewer reuses one <video> for many videos: forget the copy when it moves to a video without one */
export function clearAirPlayCopy(video) {
  delete video.dataset.airplay;
  delete video.dataset.fullSource;
}
