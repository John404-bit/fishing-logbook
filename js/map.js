import { listCatches } from './db.js';
import { band, h } from './dom.js';
import { formatNumber } from './logic.js';

const START = { center: [56.1, 10.2], zoom: 7 }; // Denmark, until there are catches

/** focus: optional catch id to zoom to */
export async function mapScreen(focus) {
  const catches = (await listCatches()).filter((c) => c.position);
  const canvas = h('div', { class: 'map' });
  const offline = h('p', { class: 'notice', hidden: true }, 'Die Karte braucht Netz. Deine Fänge sind trotzdem gespeichert.');
  const el = h('section', { class: 'mapscreen' }, band('Karte'),
    !catches.length && h('p', { class: 'notice' }, 'Hier erscheinen Fänge, die du mit Position speicherst.'), offline, canvas);

  let map;
  const mounted = () => {
    const L = window.L;
    map = L.map(canvas).setView(START.center, START.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).on('tileerror', () => { offline.hidden = false; }).on('tileload', () => { offline.hidden = true; }).addTo(map);
    const icon = L.divIcon({ className: 'bobber', iconSize: [22, 22] });
    for (const c of catches) {
      const popup = h('a', { href: `#/fang/${c.id}` }, [c.species, c.lengthCm && `${formatNumber(c.lengthCm)} cm`].filter(Boolean).join(', '));
      const marker = L.marker([c.position.lat, c.position.lon], { icon, title: c.species })
        .bindPopup(h('div', {}, popup, h('br'), new Date(c.caughtAt).toLocaleDateString('de-DE'))).addTo(map);
      if (c.id === focus) { map.setView(marker.getLatLng(), 15); marker.openPopup(); }
    }
    if (catches.length && !catches.some((c) => c.id === focus)) {
      map.fitBounds(catches.map((c) => [c.position.lat, c.position.lon]), { paddingTopLeft: [40, 40], paddingBottomRight: [40, 96], maxZoom: 14 });
    }
  };
  return { el, mounted, unmounted: () => map?.remove() };
}
