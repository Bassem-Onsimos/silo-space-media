/* AirPlay to TVs that refuse a picture taller than 1080 px (e.g. Samsung): a video with a smaller copy
   (data-airplay, see site/_data/airplayCopies.js) switches to it while it is sent to a TV, and back to the
   full-quality file when AirPlay stops, carrying on from the same moment. Safari only (other browsers don't AirPlay). */
const WIRELESS_CHANGED = 'webkitcurrentplaybacktargetiswirelesschanged';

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

/* video: the <video>; copy: the AirPlay copy's address (or nothing: then this does nothing) */
export function useAirPlayCopy(video, copy) {
  if (!copy || !('webkitCurrentPlaybackTargetIsWireless' in video)) return;
  video.dataset.airplay = new URL(copy, document.baseURI).href; // full address, to compare with currentSrc
  if (video.dataset.airplayWatched) return;
  video.dataset.airplayWatched = 'true';
  video.addEventListener(WIRELESS_CHANGED, () => {
    const airplayCopy = video.dataset.airplay;
    if (!airplayCopy) return;
    if (video.webkitCurrentPlaybackTargetIsWireless) {
      if (video.currentSrc === airplayCopy) return;
      video.dataset.fullSource = video.currentSrc || video.src;
      switchSource(video, airplayCopy, true); // sent to a TV: play there
    } else if (video.dataset.fullSource && video.currentSrc === airplayCopy) {
      switchSource(video, video.dataset.fullSource, !video.paused);
    }
  });
}

/* the viewer reuses one <video> for many videos: forget the copy when it moves to a video without one */
export function clearAirPlayCopy(video) {
  delete video.dataset.airplay;
  delete video.dataset.fullSource;
}
