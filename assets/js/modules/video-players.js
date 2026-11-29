import { findAll, findOne } from './dom.js';
import { useAirPlayCopy } from './airplay-copy.js';

/* Project pages: a video plays, with sound, when its round play button is pressed; any other playing video pauses.
   Its controls offer no download. A 1080x1920 video sent to a TV with AirPlay switches to its smaller copy. */
export function setUpVideoPlayers() {
  findAll('.player video[data-airplay]').forEach((video) => useAirPlayCopy(video, video.dataset.airplay));
  findAll('.player button.play-button').forEach((playButton) =>
    playButton.addEventListener('click', () => {
      const player = playButton.closest('.player');
      const video = findOne('video', player);
      findAll('.player video, .video-tile-full').forEach((otherVideo) => { // films and videos playing in a tile
        if (otherVideo !== video) otherVideo.pause();
      });
      player.classList.add('is-started');
      video.controls = true;
      video.setAttribute('controlslist', 'nodownload'); // no download option in the video's menu
      video.muted = false;
      video.play().catch(() => {});
    }),
  );
}
