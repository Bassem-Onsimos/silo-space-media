import { findAll, findOne, hasMousePointer } from './dom.js';
import { loadInBackground } from './background-loader.js';

/*
 * Project pages, video tiles (partials/project-blocks.njk):
 * - With a mouse, hovering a tile plays its short muted preview. Only one plays at a time. Phones show the poster only.
 * - On a device with a mouse and no touchscreen (desktop), pressing a tile opens the full-quality video, with sound,
 *   in a full-screen viewer that looks like the photo viewer. Arrows (keyboard or buttons) move to the next video of
 *   the same section; Escape or the close button closes it.
 * - Phones, tablets and anything else with a touchscreen play the video in the tile itself, like the films
 *   (video-players.js), with the device's own controls: full screen, picture-in-picture and AirPlay come from there.
 *   (The viewer's own controls would sit on top of Apple's big ones.) Only one video plays at a time.
 * - No player offers a download.
 * - Vertical videos offer no AirPlay: some TVs (e.g. Samsung) can't play a 1080x1920 picture (see noAirPlay).
 *   The hover previews offer none either (disableremoteplayback in the markup, like every video that plays on its
 *   own: the home hero, the Projects page reel and the project card previews), so a page connected to a TV never
 *   sends them there.
 */
const SWIPE_DISTANCE = 60;
const SWIPE_DOWN_TO_CLOSE = 100;

/* our viewer only with a mouse and no touchscreen at all */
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
  // load the preview early, in the background (after the page has loaded), so a hover plays at once
  loadInBackground(() => {
    if (!preview.src) preview.src = preview.dataset.preview;
    preview.preload = 'auto';
    return preview;
  });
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
  noAirPlay(video, item.vertical);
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

/* touch devices: the tile becomes a player. A video's controls can't sit inside a <button>, so the tile is first
   turned into a plain element with the same classes and content (pressing it still works the same). */
function asPlainTile(tile) {
  const plain = document.createElement('div');
  [...tile.attributes].forEach((attribute) => plain.setAttribute(attribute.name, attribute.value));
  plain.setAttribute('role', 'button');
  plain.tabIndex = 0;
  plain.append(...tile.childNodes);
  tile.replaceWith(plain);
  plain.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && !plain.classList.contains('is-playing-full')) {
      event.preventDefault();
      plain.click();
    }
  });
  return plain;
}

/* no AirPlay button for this video (vertical videos: some TVs can't play them) */
export function noAirPlay(video, off = true) {
  video.disableRemotePlayback = off;
  if (off) video.setAttribute('x-webkit-airplay', 'deny');
  else video.removeAttribute('x-webkit-airplay');
}

const isVerticalTile = (tile) => tile.classList.contains('video-tile-vertical') || !!tile.closest('.video-tiles-vertical');

function playInTile(tile) {
  findAll('.player video, .video-tile-full').forEach((otherVideo) => otherVideo.pause());
  let video = findOne('.video-tile-full', tile);
  if (!video) {
    video = document.createElement('video');
    video.className = 'video-tile-full';
    video.controls = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('controlslist', 'nodownload');
    video.preload = 'auto';
    video.poster = tile.dataset.poster;
    video.src = tile.dataset.video;
    if (isVerticalTile(tile)) noAirPlay(video);
    findOne('.video-tile-frame', tile).appendChild(video);
    tile.classList.add('is-playing-full');
    tile.removeAttribute('role'); // now a player: its controls take the presses
    tile.removeAttribute('tabindex');
  }
  video.play().catch(() => {});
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
  const inTile = !useOurViewer();
  groups.forEach((group) => {
    const tiles = findAll('.video-tile', group).map((tile) => (inTile ? asPlainTile(tile) : tile));
    const list = tiles.map((tile) => ({
      src: tile.dataset.video,
      poster: tile.dataset.poster,
      title: tile.dataset.title,
      vertical: isVerticalTile(tile),
    }));
    tiles.forEach((tile) => {
      if (mouse) setUpHoverPreview(tile);
      // the viewer follows the order the tiles appear in on screen (the layout can move a tile, e.g. reels last on
      // one-column screens)
      tile.addEventListener('click', () => {
        if (inTile) {
          if (!tile.classList.contains('is-playing-full')) playInTile(tile);
          return;
        }
        const onScreen = [...tiles].sort((a, b) => {
          const boxA = a.getBoundingClientRect();
          const boxB = b.getBoundingClientRect();
          return Math.round(boxA.top) - Math.round(boxB.top) || boxA.left - boxB.left;
        });
        openViewer(
          onScreen.map((item) => list[tiles.indexOf(item)]),
          onScreen.indexOf(tile),
        );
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
