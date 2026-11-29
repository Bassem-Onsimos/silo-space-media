import { findAll, findOne, hasMousePointer } from './dom.js';

/*
 * Project pages, video tiles (partials/project-blocks.njk):
 * - With a mouse, hovering a tile plays its short muted preview. Only one plays at a time. Phones show the poster only.
 * - Pressing a tile opens the full-quality video, with sound, in a full-screen viewer that looks like the photo viewer.
 *   Arrows (keyboard or buttons) or a sideways swipe move to the next video of the same section; Escape, the close
 *   button or a swipe down closes it.
 */
const SWIPE_DISTANCE = 60;
const SWIPE_DOWN_TO_CLOSE = 100;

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
    '<video controls playsinline preload="auto"></video><span class="lightbox-title label"></span>' +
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
