import { h, releaseUrls, toast } from './dom.js';
import { formScreen } from './form.js';
import { mapScreen } from './map.js';
import { backupScreen, detailScreen, listScreen, statsScreen } from './screens.js';
import { fillMissingWeather } from './sync.js';

const main = document.getElementById('screen');
const tabs = document.getElementById('tabs');
let current = {};
let renderId = 0;

function route() {
  const [page = '', id, action] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'neu') return formScreen();
  if (page === 'fang' && action === 'bearbeiten') return formScreen(id);
  if (page === 'fang') return detailScreen(id);
  if (page === 'karte') return mapScreen(id);
  if (page === 'statistik') return statsScreen();
  if (page === 'backup') return backupScreen(render);
  return listScreen();
}

async function render() {
  const mine = ++renderId;
  current.unmounted?.();
  current = {};
  releaseUrls();
  let screen;
  try {
    screen = await route();
  } catch (err) {
    console.error(err);
    screen = { el: h('section', {}, h('h1', {}, 'Das Logbuch lässt sich nicht öffnen'), h('p', {}, 'Schließ die App und öffne sie neu. Im privaten Modus des Browsers kann sie nichts speichern.')) };
  }
  if (mine !== renderId) return; // the user already moved on
  current = screen;
  main.replaceChildren(screen.el);
  tabs.hidden = Boolean(screen.fullscreen);
  const page = location.hash.split('/')[1] ?? '';
  for (const a of tabs.children) {
    if (a.getAttribute('href') === `#/${page === 'fang' ? '' : page}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  screen.mounted?.();
}

async function loadWeather() {
  const filled = await fillMissingWeather();
  // Refresh screens that show weather, but never a form someone is typing in.
  if (filled && /^#\/(fang\/[^/]+|statistik)$/.test(location.hash)) render();
}

window.addEventListener('hashchange', render);
window.addEventListener('online', loadWeather);
render().then(loadWeather);

// On localhost the cache would hide code changes. Open with ?sw to test offline mode there.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!isLocal || location.search === '?sw')) {
  const updating = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && updating) toast('Neue Version geladen. Sie startet, wenn du die App schließt und wieder öffnest.');
      });
    });
  }).catch((err) => console.warn('Offline mode is not available.', err));
}
