import { findAll, findOne, hasMousePointer } from './dom.js';

/*
 * Project pages, video tiles (partials/project-blocks.njk):
 * - With a mouse, hovering a tile plays its short muted preview. Only one plays at a time. Phones show the poster only.
 * - On a device with a mouse and no touchscreen (desktop), pressing a tile opens the full-quality video, with sound, in a full-screen viewer that looks
 *   like the photo viewer. Arrows (keyboard or buttons) move to the next video of the same section; Escape or the close
 *   button closes it.
 * - Phones, tablets and anything else with a touchscreen (an iPad with a trackpad too, whose Apple video controls would
 *   sit on top of the viewer's) skip that viewer: pressing a tile plays the video straight in the device's own full-screen
 *   player (on iPhone and iPad, Apple's player), and closing that player stops it.
 * - No player offers a download.
 */
const SWIPE_DISTANCE = 60;
const SWIPE_DOWN_TO_CLOSE = 100;

/* our viewer only with a mouse and no touchscreen at all; touch devices get their own full-screen player */
const useOurViewer = () => hasMousePointer() && !navigator.maxTouchPoints;

let playingTile = null;
let viewer = null;
let videos = [];
let currentIndex = 0;

function stopPreview(tile) {
  const preview = findOne('video', tile);
  if (preview) preview.pause();
  tile.classList.remove('is-playing');
  if (playingTile === tile) playingTile = null;
}

function setUpHoverPreview(tile) {
  const preview = findOne('video[data-preview]', tile);
  if (!preview) return;
  let hoverDelay;
  tile.addEventListener('mouseenter', () => {
    hoverDelay = setTimeout(() => {
      if (playingTile && playingTile !== tile) stopPreview(playingTile);
      // each hover starts the preview from its first frame, the poster (still hidden behind the poster image here)
      if (!preview.src) preview.src = preview.dataset.preview;
      else preview.currentTime = 0;
      playingTile = tile;
      preview.addEventListener(
        'playing',
        () => {
          if (playingTile === tile) tile.classList.add('is-playing');
        },
        { once: true },
      );
      preview.play().catch(() => {});
    }, 150);
  });
  tile.addEventListener('mouseleave', () => {
    clearTimeout(hoverDelay);
    stopPreview(tile);
  });
}

function createViewer() {
  const element = document.createElement('div');
  element.id = 'video-viewer';
  element.className = 'lightbox';
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', 'Video viewer');
  element.tabIndex = -1;
  element.innerHTML =
    '<video controls controlslist="nodownload" playsinline preload="auto"></video><span class="lightbox-title label"></span>' +
    '<button class="lightbox-close" aria-label="Close">×</button>' +
    '<button class="lightbox-arrow lightbox-previous" aria-label="Previous video">←</button>' +
    '<button class="lightbox-arrow lightbox-next" aria-label="Next video">→</button>' +
    '<span class="lightbox-count label"></span>';
  document.body.appendChild(element);

  findOne('.lightbox-close', element).onclick = closeViewer;
  findOne('.lightbox-previous', element).onclick = () => showStep(-1);
  findOne('.lightbox-next', element).onclick = () => showStep(1);
  // with a mouse, a click beside the video closes the viewer
  element.addEventListener('click', (event) => {
    if (event.target === element && hasMousePointer()) closeViewer();
  });

  // touch: a sideways swipe changes video, a swipe down closes (taps go to the video's own controls)
  let startX = 0;
  let startY = 0;
  element.addEventListener(
    'touchstart',
    (event) => {
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    },
    { passive: true },
  );
  element.addEventListener('touchend', (event) => {
    const moveX = event.changedTouches[0].clientX - startX;
    const moveY = event.changedTouches[0].clientY - startY;
    if (Math.abs(moveX) > SWIPE_DISTANCE && Math.abs(moveX) > Math.abs(moveY) * 1.5) showStep(moveX < 0 ? 1 : -1);
    else if (moveY > SWIPE_DOWN_TO_CLOSE && moveY > Math.abs(moveX) * 1.5) closeViewer();
  });
  return element;
}

function showVideo() {
  const item = videos[currentIndex];
  const video = findOne('video', viewer);
  video.pause();
  video.poster = item.poster;
  video.src = item.src;
  video.play().catch(() => {});
  findOne('.lightbox-title', viewer).textContent = item.title;
  findOne('.lightbox-count', viewer).textContent = videos.length > 1 ? `${currentIndex + 1} / ${videos.length}` : '';
  viewer.classList.toggle('is-single', videos.length < 2);
}

function showStep(step) {
  if (videos.length < 2) return;
  currentIndex = (currentIndex + step + videos.length) % videos.length;
  showVideo();
}

function openViewer(list, index) {
  videos = list;
  currentIndex = index;
  if (!viewer) viewer = createViewer();
  findAll('.player video').forEach((pageVideo) => pageVideo.pause());
  if (playingTile) stopPreview(playingTile);
  viewer.hidden = false;
  document.documentElement.classList.add('viewer-open');
  showVideo();
  viewer.focus();
}

/* phones and tablets: one hidden video, shown only by the device's own full-screen player */
let nativeVideo = null;

function stopNativeVideo() {
  if (!nativeVideo || !nativeVideo.getAttribute('src')) return;
  nativeVideo.pause();
  nativeVideo.removeAttribute('src'); // stops the download
  nativeVideo.load();
}

function createNativeVideo() {
  const video = document.createElement('video');
  video.className = 'native-video';
  video.controls = true;
  video.setAttribute('controlslist', 'nodownload');
  video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  document.body.appendChild(video);
  const stopIfClosed = () => setTimeout(() => {
    if (!isNativeFullScreen(video)) stopNativeVideo();
  }, 300);
  // closing the player stops the video. Going to picture-in-picture also leaves full screen, so it isn't a close:
  // the video stops only once it's neither full screen nor picture-in-picture.
  if ('webkitPresentationMode' in video) {
    // iPhone and iPad: the mode is 'fullscreen', 'picture-in-picture' or 'inline' (closed)
    video.addEventListener('webkitpresentationmodechanged', () => {
      if (video.webkitPresentationMode === 'inline') stopIfClosed(); // checked again shortly, in case it's mid-switch
    });
  } else {
    video.addEventListener('webkitendfullscreen', stopNativeVideo); // older iPhones
  }
  const stopUnlessPictureInPicture = () => {
    // the switch to picture-in-picture can land just after full screen ends
    setTimeout(() => {
      if (isNativeFullScreen(video)) return;
      if (document.pictureInPictureElement === video) video.addEventListener('leavepictureinpicture', stopIfClosed, { once: true });
      else stopNativeVideo();
    }, 300);
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) stopUnlessPictureInPicture(); // also iPad, which may go full screen this way
  });
  document.addEventListener('webkitfullscreenchange', () => {
    if (!document.webkitFullscreenElement) stopUnlessPictureInPicture();
  });
  return video;
}

function enterFullScreen(video) {
  if (video.requestFullscreen) return video.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
  if (video.webkitEnterFullscreen) {
    try {
      video.webkitEnterFullscreen();
    } catch {
      // iPhone and iPad may need the video's size first
      video.addEventListener('loadedmetadata', () => video.webkitEnterFullscreen(), { once: true });
    }
  }
  return undefined;
}

/* full screen or picture-in-picture: the visitor can see the video */
const isNativeFullScreen = (video) =>
  document.fullscreenElement === video ||
  document.webkitFullscreenElement === video ||
  video.webkitDisplayingFullscreen ||
  document.pictureInPictureElement === video ||
  (video.webkitPresentationMode && video.webkitPresentationMode !== 'inline');

/* fallback: a device that won't show its own full-screen player gets our viewer instead (no sound with nothing on screen) */
function playInNativePlayer(item, openOurViewer) {
  if (!nativeVideo) nativeVideo = createNativeVideo();
  findAll('.player video').forEach((pageVideo) => pageVideo.pause());
  nativeVideo.poster = item.poster;
  nativeVideo.src = item.src;
  // without playsinline, an iPhone opens its full-screen player on play; other devices are asked to go full screen
  nativeVideo.play().catch(() => {});
  enterFullScreen(nativeVideo);
  const video = nativeVideo;
  setTimeout(() => {
    if (video.getAttribute('src') === item.src && !isNativeFullScreen(video)) {
      stopNativeVideo();
      openOurViewer();
    }
  }, 1500);
}

function closeViewer() {
  if (!viewer || viewer.hidden) return;
  const video = findOne('video', viewer);
  video.pause();
  video.removeAttribute('src'); // stops the download
  video.load();
  viewer.hidden = true;
  document.documentElement.classList.remove('viewer-open');
}

export function setUpVideoTiles() {
  const groups = findAll('[data-video-group]');
  if (!groups.length) return;
  const mouse = hasMousePointer();
  groups.forEach((group) => {
    const tiles = findAll('.video-tile', group);
    const list = tiles.map((tile) => ({
      src: tile.dataset.video,
      poster: tile.dataset.poster,
      title: tile.dataset.title,
    }));
    tiles.forEach((tile) => {
      if (mouse) setUpHoverPreview(tile);
      // the viewer follows the order the tiles appear in on screen (the layout can move a tile, e.g. reels last on
      // one-column screens)
      tile.addEventListener('click', () => {
        const openOurViewer = () => {
          const onScreen = [...tiles].sort((a, b) => {
            const boxA = a.getBoundingClientRect();
            const boxB = b.getBoundingClientRect();
            return Math.round(boxA.top) - Math.round(boxB.top) || boxA.left - boxB.left;
          });
          openViewer(
            onScreen.map((item) => list[tiles.indexOf(item)]),
            onScreen.indexOf(tile),
          );
        };
        if (useOurViewer()) openOurViewer();
        else playInNativePlayer(list[tiles.indexOf(tile)], openOurViewer);
      });
    });
  });
  document.addEventListener('keydown', (event) => {
    if (!viewer || viewer.hidden) return;
    if (event.key === 'Escape') closeViewer();
    if (event.key === 'ArrowRight') showStep(1);
    if (event.key === 'ArrowLeft') showStep(-1);
  });
}
