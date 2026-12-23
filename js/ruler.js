import { h } from './dom.js';
import { formatNumber, parseNumber } from './logic.js';

const PX_PER_CM = 12;
const MAX_CM = 150;

/** Measuring board: drag the tape under the marker, or type the number. Both stay in sync. */
export function createRuler(initial) {
  const input = h('input', {
    id: 'length', name: 'length', inputmode: 'decimal', autocomplete: 'off', placeholder: '–',
    value: initial == null ? '' : formatNumber(initial), oninput: () => { dragging = false; follow(); },
  });
  const tape = h('div', { class: 'tape', style: { width: `${MAX_CM * PX_PER_CM}px` } },
    Array.from({ length: MAX_CM / 10 + 1 }, (_, i) => h('span', { style: { left: `${i * 10 * PX_PER_CM}px` } }, String(i * 10))));
  const scroller = h('div', { class: 'scroller' }, tape);
  let dragging = false; // only a finger, mouse or wheel may change the number, not our own scrolling

  const follow = () => { scroller.scrollLeft = Math.min(parseNumber(input.value) || 0, MAX_CM) * PX_PER_CM; };
  for (const type of ['pointerdown', 'touchstart', 'wheel']) {
    scroller.addEventListener(type, () => { dragging = true; }, { passive: true });
  }
  scroller.addEventListener('scroll', () => {
    if (!dragging) return;
    const cm = Math.round(scroller.scrollLeft / PX_PER_CM);
    input.value = cm > 0 ? String(cm) : '';
  });

  const el = h('div', { class: 'ruler' },
    h('div', { class: 'reading' }, input, h('span', {}, 'cm')),
    h('div', { class: 'window', 'aria-hidden': 'true' }, scroller));
  return { el, input, mounted: follow };
}
