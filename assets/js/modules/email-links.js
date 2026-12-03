/* Email links made by partials/email-link.njk: the address isn't in the page, not even after the page loads. It is
   put together (stored reversed, in two parts) only when someone reaches for the link — hover, tap, keyboard focus or
   click — so bots that read the page, or load it in a browser without using it, never see it. */

const reversed = (text) => [...text].reverse().join('');
const emailAddressOf = (link) => `${reversed(link.dataset.mailUser)}@${reversed(link.dataset.mailDomain)}`;

function armLink(event) {
  const link = event.target.closest?.('a[data-mail-user]');
  if (link && !link.href.startsWith('mailto:')) link.href = `mailto:${emailAddressOf(link)}`;
}

/* One listener per event for the whole page, so links added later (the form's error message) work too. Each event
   comes before the click it leads to, and a click itself also arms the link before the browser follows it. */
export function setUpEmailLinks() {
  for (const type of ['pointerover', 'pointerdown', 'touchstart', 'focusin', 'click']) {
    document.addEventListener(type, armLink, { capture: true, passive: true });
  }
}

/* A new hidden-address link ("email us") for text added by scripts, copying the parts from a link on the page;
   until it's used it goes to `fallbackUrl`. */
export function makeEmailLink(text, fallbackUrl) {
  const source = document.querySelector('a[data-mail-user]');
  if (!source) return null;
  const link = document.createElement('a');
  link.href = fallbackUrl;
  link.dataset.mailUser = source.dataset.mailUser;
  link.dataset.mailDomain = source.dataset.mailDomain;
  link.textContent = text;
  return link;
}
