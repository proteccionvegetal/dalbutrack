(() => {
 'use strict';
 const panel = document.getElementById('programa');
 const motion = matchMedia('(prefers-reduced-motion: reduce)');
 // The existing session bridge alone decides whether the program is visible.
 if (!panel || window === window.parent || motion.matches || typeof HTMLDialogElement !== 'function' ||
     typeof HTMLDialogElement.prototype.showModal !== 'function') return;
 let retryVisible;
 const launch = () => {
  if (panel.hidden || !panel.isConnected) return;
  if (document.hidden) {
   if (!retryVisible) {
    retryVisible = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', retryVisible); retryVisible = null; launch(); } };
    document.addEventListener('visibilitychange', retryVisible);
   }
   return;
  }
  gate.disconnect();
  if (motion.matches) return;
  const intro = document.createElement('dialog');
  intro.id = 'mam-intro';
  intro.className = 'cidex-intro';
  intro.setAttribute('aria-label', 'Presentación de DalbuCidex');
  const mark = 'M9 53l5.2-31.8c1-6 4.1-9.5 9.9-9.5h10.5c14.5 0 22.9 7.5 22.9 18.2 0 13.6-11.5 23.1-26.5 23.1H9Zm15.7-10.9h7.6c8.3 0 14.3-5 14.3-11.6 0-5.1-4-7.9-11-7.9h-7.7l-3.2 19.5Z';
  const leaf = 'M42.5 46.5c4.3-5.3 8.5-7.8 14.8-8.7-.8 8.4-5.2 14-13.5 15.2-2.6.4-4.4-.1-5.7-.8l4.4-5.7Z';
  intro.innerHTML = `<div class="mi-depth" aria-hidden="true"></div><div class="mi-stage" tabindex="-1" autofocus>
   <svg class="cidex-intro-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <defs><linearGradient id="cidex-intro-lime" x2=".7" y2="1"><stop stop-color="#ddff75"/><stop offset=".52" stop-color="#a4ee42"/><stop offset="1" stop-color="#43c95f"/></linearGradient></defs>
    <g class="mi-solid"><path fill="url(#cidex-intro-lime)" fill-rule="evenodd" d="${mark}"/><path fill="#66da60" d="${leaf}"/></g>
    <g class="mi-outline"><path pathLength="100" class="mi-trace" d="${mark}"/><path pathLength="100" class="mi-spark" d="${mark}"/></g>
    <g class="mi-outline mi-secondary"><path pathLength="100" class="mi-trace" d="${leaf}"/><path pathLength="100" class="mi-spark" d="${leaf}"/></g>
   </svg><p class="cidex-intro-name">Dalbu<span>Cidex</span></p></div>`;
  let timeout;
  const finish = () => {
   clearTimeout(timeout);
   validity.disconnect();
   window.removeEventListener('pagehide', finish);
   motion.removeEventListener('change', motionChange);
   if (intro.open) intro.close();
   intro.remove();
  };
  const motionChange = (event) => { if (event.matches) finish(); };
  const validity = new MutationObserver(() => { if (panel.hidden || !panel.isConnected) finish(); });
  validity.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  intro.addEventListener('close', finish, { once: true });
  intro.addEventListener('animationend', (event) => { if (event.target === intro) finish(); });
  window.addEventListener('pagehide', finish, { once: true });
  motion.addEventListener('change', motionChange);
  document.body.append(intro);
  try { intro.showModal(); timeout = setTimeout(finish, 3050); }
  catch { finish(); }
 };
 const gate = new MutationObserver(launch);
 gate.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
 launch();
})();
