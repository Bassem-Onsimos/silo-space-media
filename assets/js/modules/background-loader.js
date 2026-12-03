/*
 * Loads videos ahead of time, one at a time, so they're ready before anyone needs them: the Projects reel's next
 * clips while the current one plays, and the hover previews of project cards and video tiles.
 *
 * One at a time, in the order asked: the first clip isn't slowed down by the ones after it. Loading starts once the
 * page itself has finished loading (its images and scripts come first), and is skipped when the visitor has asked
 * to save data or is on a very slow connection.
 *
 * loadInBackground(start): `start` begins loading one video (sets its src / preload) and returns that video; the
 * next one starts when this one can play through, fails, or after 15 seconds.
 */
const queue = [];
let isBusy = false;
let pageLoaded = document.readyState === 'complete';

const savingData = () => {
  const connection = navigator.connection;
  return Boolean(connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || '')));
};

function loadNext() {
  if (isBusy || !pageLoaded) return;
  const start = queue.shift();
  if (!start) return;
  isBusy = true;
  const video = start();
  const finish = () => {
    clearTimeout(timer);
    video?.removeEventListener('canplaythrough', finish);
    video?.removeEventListener('error', finish);
    isBusy = false;
    loadNext();
  };
  if (!video || video.readyState >= 4) {
    isBusy = false;
    loadNext();
    return;
  }
  const timer = setTimeout(finish, 15000);
  video.addEventListener('canplaythrough', finish);
  video.addEventListener('error', finish);
}

export function loadInBackground(start) {
  if (savingData()) return;
  queue.push(start);
  loadNext();
}

if (!pageLoaded) {
  addEventListener(
    'load',
    () => {
      pageLoaded = true;
      loadNext();
    },
    { once: true },
  );
}
