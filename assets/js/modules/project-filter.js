import { findAll, findOne, prefersReducedMotion } from './dom.js';
import { REVEAL_EASING } from './scroll-reveal.js';

/* Projects page: the filter chips show only the projects that list the chosen service. Each click replays the
   cards' entrance (the same fade and short rise as when they scroll into view), one after another. */
export function setUpProjectFilter() {
  const chips = findAll('[data-filter]');
  const list = findOne('#project-list');
  if (!chips.length || !list) return;
  const cards = findAll('.card', list);

  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      const service = chip.dataset.filter;
      chips.forEach((otherChip) => otherChip.setAttribute('aria-pressed', otherChip === chip));
      cards.forEach((card) => {
        card.hidden = service !== 'All' && !card.dataset.services.split('|').includes(service);
      });
      replayEntrance(cards.filter((card) => !card.hidden));
    }),
  );
}

function replayEntrance(cards) {
  if (!Element.prototype.animate || prefersReducedMotion()) return;
  let staggerIndex = 0;
  cards.forEach((card) => {
    // a card still waiting below the screen keeps its own scroll-in entrance
    if (card.classList.contains('reveal-pending') || card.classList.contains('reveal-fade-pending')) return;
    card.getAnimations().forEach((animation) => animation.cancel());
    const box = card.getBoundingClientRect();
    const onScreen = box.top < innerHeight && box.bottom > 0;
    card.animate(
      [
        { opacity: 0, transform: 'translateY(18px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      // cards on screen follow one another; those further down start together
      { duration: 700, delay: onScreen ? staggerIndex++ * 80 : 0, easing: REVEAL_EASING, fill: 'backwards' },
    );
  });
}
