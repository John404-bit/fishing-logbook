import { buildBackup, parseBackup, selectImports } from './backup.js';
import { deleteCatch, getCatch, getMeta, getPhoto, listCatches, saveCatch, setMeta } from './db.js';
import { band, blobUrl, confirmDialog, h, toast } from './dom.js';
import { backupReminder, buildStats, formatNumber, headline, lengthScale } from './logic.js';
import { fillMissingWeather } from './sync.js';

const dateTime = (iso) => new Date(iso).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const count = (n) => (n === 1 ? '1 Fang' : `${n} Fänge`);

// --- installation ---
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function installHint() {
  if (isInstalled()) return null;
  const steps = /iPhone|iPad/.test(navigator.userAgent)
    ? 'Tippe in Safari auf Teilen, dann auf „Zum Home-Bildschirm“.'
    : 'Öffne das Browsermenü und tippe auf „Installieren“ oder „Zum Startbildschirm hinzufügen“.';
  const box = h('aside', { class: 'notice' }, h('p', {}, h('strong', {}, 'Installiere die App, bevor du Fänge einträgst.'), ` ${steps}`));
  const button = h('button', {
    class: 'button small', onclick: async () => {
      if (!installPrompt) { toast('Nutze dafür das Menü deines Browsers.'); return; }
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      installPrompt = null;
      if (outcome === 'accepted') box.remove();
    },
  }, 'Installieren');
  if ('onbeforeinstallprompt' in window) box.append(button);
  return box;
}

// --- list ---
let newest = null; // the catch that was just saved, its tape is pulled out once
export const announceNew = (id) => { newest = id; };

export async function listScreen() {
  const catches = await listCatches();
  const { due, unsaved } = backupReminder(catches, await getMeta('lastBackupAt'));
  const scale = lengthScale(catches);
  const measured = catches.filter((c) => c.lengthCm);
  const record = measured.reduce((best, c) => (c.lengthCm > (best?.lengthCm ?? 0) ? c : best), null);
  const fresh = newest;
  newest = null;

  return { el: h('section', {},
    band('Fänge',
      record && h('a', { class: 'record', href: `#/fang/${record.id}` }, `Längster Fisch: ${record.species}, ${formatNumber(record.lengthCm)} cm`),
      !catches.length && h('p', {}, 'Noch kein Fisch auf dem Messbrett.'),
      h('div', { class: 'pins', 'aria-hidden': 'true' }, measured.map((c) => h('i', { class: c === record && 'top', style: { left: `${(c.lengthCm / scale) * 100}%` } })))),
    axis(scale),
    !catches.length && h('a', { class: 'button primary wide', href: '#/neu' }, 'Ersten Fang eintragen'),
    installHint(),
    due && h('a', { class: 'notice', href: '#/backup' }, h('strong', {}, 'Zeit für ein Backup.'), ` ${unsaved === 1 ? '1 Fang ist' : `${unsaved} Fänge sind`} nur auf diesem Handy gespeichert.`),
    [...groupBy(catches, monthOf)].map(([month, items]) => [h('h2', {}, month), h('ul', { class: 'catches' }, items.map((c) => row(c, scale, c.id === fresh)))])
      .flat()) };
}

const monthOf = (c) => new Date(c.caughtAt).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
function groupBy(items, keyOf) {
  const map = new Map();
  for (const item of items) map.set(keyOf(item), [...(map.get(keyOf(item)) ?? []), item]);
  return map;
}

/** Measuring tape across the screen. It stays on top while scrolling and is the axis for every fish below. */
function axis(scale) {
  const step = scale > 120 ? 20 : 10;
  const marks = Array.from({ length: Math.ceil(scale / step) - 1 }, (_, i) => (i + 1) * step);
  return h('div', { class: 'axis', 'aria-hidden': 'true', style: { '--ten': `${1000 / scale}%`, '--five': `${500 / scale}%` } },
    marks.map((cm) => h('span', { style: { left: `${(cm / scale) * 100}%` } }, String(cm))));
}

function strip(c, scale, isNew) {
  return c.lengthCm && h('div', { class: 'measure' },
    h('div', { class: `strip${isNew ? ' new' : ''}`, style: { width: `${(c.lengthCm / scale) * 100}%`, '--ten': `${1000 / c.lengthCm}%` } }),
    h('span', {}, `${formatNumber(c.lengthCm)} cm`));
}

function row(c, scale, isNew) {
  const day = new Date(c.caughtAt).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  return h('li', {}, h('a', { href: `#/fang/${c.id}` },
    h('div', { class: 'info' },
      h('div', {}, h('strong', {}, c.species), h('span', { class: 'muted' }, [day, c.bait].filter(Boolean).join(', '))),
      c.thumb && h('img', { src: blobUrl(c.thumb), alt: '', loading: 'lazy' })),
    strip(c, scale, isNew)));
}

// --- detail ---
export async function detailScreen(id) {
  const c = await getCatch(id);
  if (!c) return { el: h('section', {}, h('p', {}, 'Diesen Fang gibt es nicht mehr.'), h('a', { class: 'button', href: '#/' }, 'Zu den Fängen')) };
  const photo = c.hasPhoto ? await getPhoto(id) : null;
  const w = c.weather;
  const facts = [
    ['Gewicht', c.weightG && (c.weightG >= 1000 ? `${formatNumber(c.weightG / 1000, 2)} kg` : `${formatNumber(c.weightG)} g`)],
    ['Köder', c.bait],
    ['Verbleib', c.released && 'Zurückgesetzt'],
  ];
  const conditions = [
    ['Temperatur', w && `${formatNumber(w.tempC)} °C`],
    ['Wind', w?.windMs != null && `${formatNumber(w.windMs)} m/s`],
    ['Luftdruck', w?.pressureHpa != null && `${formatNumber(w.pressureHpa, 0)} hPa`],
    ['Bewölkung', w?.cloudPct != null && `${formatNumber(w.cloudPct, 0)} %`],
  ];
  const table = (rows) => {
    const known = rows.filter(([, value]) => value);
    return known.length > 0 && h('dl', {}, known.map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))));
  };

  const remove = async () => {
    if (!(await confirmDialog(`${c.species} vom ${new Date(c.caughtAt).toLocaleDateString('de-DE')} löschen? Das lässt sich nicht rückgängig machen.`, 'Löschen'))) return;
    await deleteCatch(id);
    toast('Fang gelöscht.');
    location.replace('#/');
  };

  return { el: h('section', { class: 'detail' },
    h('header', { class: 'band' },
      h('a', { class: 'back', href: '#/' }, 'Alle Fänge'),
      h('h1', {}, c.species),
      h('p', {}, `${dateTime(c.caughtAt)} Uhr`)),
    photo && h('img', { class: 'photo', src: blobUrl(photo), alt: `Foto: ${c.species}` }),
    strip(c, Math.max(100, c.lengthCm * 1.7)), // leaves room for the large number
    table(facts),
    w && h('h2', {}, 'Wetter beim Fang'),
    table(conditions),
    c.position && !w && h('p', { class: 'muted' }, 'Das Wetter wird nachgeladen, sobald du Netz hast.'),
    c.note && h('p', { class: 'note' }, c.note),
    h('div', { class: 'row' },
      c.position && h('a', { class: 'button', href: `#/karte/${id}` }, 'Auf der Karte'),
      h('a', { class: 'button', href: `#/fang/${id}/bearbeiten` }, 'Bearbeiten'),
      h('button', { class: 'button danger', onclick: remove }, 'Löschen'))) };
}

// --- statistics ---
export async function statsScreen() {
  const all = await listCatches();
  const box = h('div');
  const summary = h('p');
  const names = [...new Set(all.map((c) => c.species))].sort((a, b) => a.localeCompare(b, 'de'));
  const filter = h('select', { id: 'filter', onchange: () => draw() },
    h('option', { value: '' }, 'Alle Fischarten'), names.map((n) => h('option', { value: n }, n)));

  const draw = () => {
    const catches = filter.value ? all.filter((c) => c.species === filter.value) : all;
    const s = buildStats(catches);
    const sections = [['Fischart', filter.value ? [] : s.species], ['Köder', s.bait], ['Stelle', s.spot], ['Tageszeit', s.time],
      ['Luftdruck', s.pressure], ['Wind', s.wind], ['Bewölkung', s.cloud], ['Lufttemperatur', s.temp]];
    summary.textContent = headline(s) ?? 'Noch kein klarer Favorit bei Köder oder Tageszeit.';
    box.replaceChildren(...sections.filter(([, groups]) => groups.length).map(([title, groups]) => chart(title, groups)));
  };
  draw();

  return { el: h('section', {}, band('Statistik', all.length > 0 && summary),
    all.length === 0
      ? h('p', { class: 'empty' }, 'Trag ein paar Fänge ein, dann siehst du hier, wann, wo und womit es gut lief.')
      : [h('label', { class: 'visually-hidden', for: 'filter' }, 'Fischart filtern'), filter,
        h('p', { class: 'muted' }, 'Gezählt werden nur Fänge. Wie oft du ohne Fisch nach Hause gehst, weiß die App nicht.'), box]) };
}

function chart(title, groups) {
  const max = Math.max(...groups.map((g) => g.count));
  return h('section', { class: 'chart' }, h('h2', {}, title), h('ul', {}, groups.map((g) => h('li', {},
    h('div', { class: 'legend' }, h('span', {}, g.label), g.longest && h('span', { class: 'muted' }, `bis ${formatNumber(g.longest)} cm`)),
    h('div', { class: 'track' }, h('div', { style: { width: `${(g.count / max) * 100}%` } })),
    h('strong', { 'aria-label': count(g.count) }, String(g.count))))));
}

// --- backup ---
export async function backupScreen(refresh) {
  const catches = await listCatches();
  const last = await getMeta('lastBackupAt');
  const { unsaved } = backupReminder(catches, last);
  const actions = h('div', { class: 'stack' });

  const done = async (startedAt) => { await setMeta('lastBackupAt', startedAt); toast('Backup gesichert.'); refresh(); };

  // Two steps, because sharing must follow a tap directly and building the file can take a while.
  const prepare = h('button', {
    class: 'button primary', disabled: !catches.length, onclick: async () => {
      prepare.disabled = true;
      prepare.textContent = 'Backup wird erstellt …';
      const startedAt = new Date();
      let file;
      try {
        file = await buildBackup(await listCatches(), getPhoto, startedAt);
      } catch (err) {
        console.error(err);
        toast('Das Backup hat nicht geklappt. Versuch es nochmal.');
        refresh();
        return;
      }
      const iso = startedAt.toISOString();
      const download = h('button', {
        class: 'button', onclick: () => { h('a', { href: blobUrl(file), download: file.name }).click(); setTimeout(() => done(iso), 1500); },
      }, 'Auf dem Handy speichern');
      const share = navigator.canShare?.({ files: [file] }) && h('button', {
        class: 'button primary', onclick: async () => {
          try { await navigator.share({ files: [file] }); } catch (err) {
            if (err.name !== 'AbortError') toast('Teilen geht hier nicht. Nimm „Auf dem Handy speichern“.');
            return;
          }
          await done(iso);
        },
      }, 'In Cloud oder App sichern');
      actions.replaceChildren(h('p', {}, `Fertig: ${count(catches.length)}, ${formatNumber(Math.max(file.size / 1e6, 0.1))} MB.`), ...[share, download].filter(Boolean));
    },
  }, 'Backup erstellen');
  actions.append(prepare);

  const fileInput = h('input', {
    type: 'file', class: 'visually-hidden', onchange: async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        const items = parseBackup(await file.text());
        const chosen = selectImports(items, await listCatches());
        for (const { entry, photo } of chosen) await saveCatch(entry, photo);
        toast(`${count(chosen.length)} importiert${items.length > chosen.length ? `, ${items.length - chosen.length} schon vorhanden` : ''}.`);
        fillMissingWeather();
        refresh();
      } catch (err) {
        console.error(err);
        toast(err.message);
        fileInput.value = '';
      }
    },
  });

  const status = !catches.length ? 'Sobald du Fänge eingetragen hast, kannst du sie hier sichern.'
    : !last ? 'Du hast noch kein Backup.'
      : `Letztes Backup: ${dateTime(last)} Uhr. ${unsaved ? `Seitdem neu oder geändert: ${count(unsaved)}.` : 'Alles ist gesichert.'}`;

  return { el: h('section', {}, band('Backup', h('p', {}, status)),
    h('p', {}, 'Deine Fänge liegen nur auf diesem Handy. Speichere ab und zu eine Backup-Datei in deiner Cloud.'), actions,
    h('h2', {}, 'Wiederherstellen'),
    h('p', {}, 'Lies eine Backup-Datei ein. Vorhandene Fänge bleiben erhalten.'),
    h('label', { class: 'button pick' }, fileInput, 'Backup-Datei wählen'),
    h('h2', {}, 'Datenschutz'),
    h('p', { class: 'muted' }, 'Fürs Wetter geht die Position auf etwa 1 km gerundet an Open-Meteo. Die Karte lädt Bilder von OpenStreetMap, dort ist der gezeigte Ausschnitt sichtbar. Die Backup-Datei enthält deine genauen Angelstellen.'),
    h('p', { class: 'muted' }, 'Wetterdaten von ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo.com'), ' (CC BY 4.0).')) };
}
