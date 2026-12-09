const scrollAreas = '.page-content, .messages, .phone-scroll, .takeaway-scroll, .forum-scroll, #diary-entry-form, .diary-mood-editor';
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
const idleDelay = 150;
const inputWindow = 500;

export function bindTopbarScroll(app) {
 const positions = new WeakMap();
 let input = null, active = null, timer;

 function stop() {
  clearTimeout(timer);
  if (active) delete active.shell.dataset.topbarScrolling;
  active = null;
  input = null;
 }

 function rememberInput(event) {
  const target = event.target;
  if (!target.closest?.('main') || target.closest('dialog, [role="dialog"]')) return;
  input = { target, until: performance.now() + inputWindow };
 }

 app.addEventListener('wheel', event => {
  if (!event.ctrlKey && !event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) rememberInput(event);
 }, { passive: true });
 app.addEventListener('touchmove', event => {
  if (event.touches.length === 1) rememberInput(event);
 }, { passive: true });
 app.addEventListener('keydown', event => {
  if (scrollKeys.has(event.key) && !event.defaultPrevented &&
   !event.target.closest?.('textarea, input, select, [contenteditable]')) rememberInput(event);
 });

 app.addEventListener('scroll', event => {
  const area = event.target;
  if (!area.matches?.(scrollAreas)) return;
  const previous = positions.get(area);
  const top = area.scrollTop;
  positions.set(area, top);
  if (top === previous) return;
  if (top <= 0 || area.scrollHeight - area.clientHeight <= 1) {
   if (active?.area === area) stop();
   return;
  }
  const shell = area.closest('.shell');
  if (!shell || !['app', 'chat'].includes(shell.dataset.topbar)) return;
  const hasInput = input && input.until >= performance.now() && area.contains(input.target);
  if (!hasInput && active?.area !== area) return;
  active = { area, shell };
  shell.dataset.topbarScrolling = 'true';
  clearTimeout(timer);
  timer = setTimeout(stop, idleDelay);
 }, { capture: true, passive: true });

 return function reset() {
  stop();
  // A replaced page enters with a clear top edge, even during an outgoing fade.
  app.querySelector(':scope > .shell > .shell-top-glass')?.getAnimations().forEach(animation => animation.cancel());
 };
}
