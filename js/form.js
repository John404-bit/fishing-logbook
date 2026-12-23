import { getCatch, getPhoto, listCatches, patchCatch, saveCatch } from './db.js';
import { blobUrl, h, toast } from './dom.js';
import { DEFAULT_BAITS, DEFAULT_SPECIES, parseNumber, suggestions, toLocalInput, validateForm } from './logic.js';
import { preparePhoto } from './photo.js';
import { createRuler } from './ruler.js';
import { announceNew } from './screens.js';
import { fillMissingWeather } from './sync.js';

const GPS_ERRORS = {
  1: 'Kein Zugriff auf den Standort. Erlaube ihn in den Einstellungen deines Handys.',
  2: 'Kein GPS-Signal. Der Fang lässt sich trotzdem speichern.',
  3: 'GPS dauert zu lange. Der Fang lässt sich trotzdem speichern.',
};

function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject({ code: 2 }); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, accuracy: Math.round(coords.accuracy) }),
      reject, { enableHighAccuracy: true, timeout: 30_000, maximumAge: 60_000 });
  });
}

/** Chips for the usual values. The text field only opens for something else. */
function picker(input, options, otherLabel) {
  const buttons = options.map((name) => h('button', {
    type: 'button', class: 'chip', onclick: () => {
      input.value = input.value === name ? '' : name;
      input.hidden = true;
      input.dispatchEvent(new Event('input'));
    },
  }, name));
  const other = h('button', {
    type: 'button', class: 'chip', onclick: () => {
      input.value = '';
      input.hidden = false;
      input.dispatchEvent(new Event('input'));
      input.focus();
    },
  }, otherLabel);
  const mark = () => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === input.value.trim())));
    other.setAttribute('aria-pressed', String(!input.hidden));
  };
  input.hidden = !input.value || options.includes(input.value);
  input.addEventListener('input', mark);
  mark();
  return h('div', { class: 'picker' }, h('div', { class: 'chips' }, buttons, other), input);
}

export async function formScreen(id) {
  const old = id ? await getCatch(id) : null;
  if (id && !old) return { el: h('p', {}, 'Diesen Fang gibt es nicht mehr.') };
  const all = await listCatches();
  const entryId = id ?? crypto.randomUUID();

  // --- photo ---
  let photo; // undefined = unchanged, null = removed
  let thumb = old?.thumb ?? null;
  let photoBusy = null;
  const oldPhoto = old?.hasPhoto ? await getPhoto(id) : null;
  const preview = h('div', { class: 'preview' });
  const showPhoto = (blob) => {
    preview.replaceChildren(...(blob ? [
      h('img', { src: blobUrl(blob), alt: 'Foto vom Fang' }),
      h('button', { type: 'button', class: 'button small', onclick: () => { photo = null; thumb = null; fileInput.value = ''; showPhoto(null); } }, 'Foto entfernen'),
    ] : []));
    pickLabel.textContent = blob ? 'Anderes Foto' : 'Foto hinzufügen';
  };
  const pickLabel = h('span');
  const fileInput = h('input', {
    type: 'file', accept: 'image/*', class: 'visually-hidden',
    onchange: () => {
      const file = fileInput.files[0];
      if (!file) return;
      pickLabel.textContent = 'Foto wird verkleinert …';
      photoBusy = preparePhoto(file)
        .then((result) => { ({ photo, thumb } = result); showPhoto(photo); })
        .catch(() => { showPhoto(photo === undefined ? oldPhoto : photo); toast('Dieses Foto lässt sich nicht öffnen. Nimm ein anderes.'); });
    },
  });
  showPhoto(oldPhoto);

  // --- position ---
  let position = old?.position ?? null;
  let wantPosition = !old;
  let saved = false;
  const gps = h('div', { class: 'gps', 'aria-live': 'polite' });
  const showGps = (message, button, action) => gps.replaceChildren(
    h('p', {}, message), h('button', { type: 'button', class: 'button small', onclick: action }, button));
  const showPosition = () => {
    if (position) {
      showGps(`Position gespeichert${position.accuracy ? ` (auf ${position.accuracy} m genau)` : ''}.`, 'Entfernen',
        () => { position = null; wantPosition = false; showPosition(); });
    } else showGps('Keine Position.', 'Standort nehmen', locate);
  };
  async function locate() {
    wantPosition = true;
    showGps('Position wird gesucht. Du kannst schon speichern.', 'Ohne Position', () => { wantPosition = false; showPosition(); });
    try {
      const found = await currentPosition();
      if (!wantPosition) return;
      position = found;
      if (saved) { // the fix arrived after saving
        await patchCatch(entryId, (c) => (c.position ? null : { position: found }));
        fillMissingWeather();
      } else showPosition();
    } catch (err) {
      if (wantPosition && !saved) showGps(GPS_ERRORS[err.code] ?? GPS_ERRORS[2], 'Nochmal versuchen', locate);
    }
  }

  // --- fields ---
  const species = h('input', { id: 'species', autocomplete: 'off', maxlength: '60', 'aria-label': 'Andere Fischart', placeholder: 'Welche Art?', value: old?.species ?? '' });
  const bait = h('input', { id: 'bait', autocomplete: 'off', maxlength: '60', 'aria-label': 'Anderer Köder', placeholder: 'Welcher Köder?', value: old?.bait ?? '' });
  const caughtAt = h('input', { id: 'caughtAt', type: 'datetime-local', value: toLocalInput(old ? new Date(old.caughtAt) : new Date()) });
  const weight = h('input', { id: 'weight', inputmode: 'numeric', autocomplete: 'off', placeholder: 'z. B. 1800', value: old?.weightG == null ? '' : String(old.weightG).replace('.', ',') });
  const note = h('textarea', { id: 'note', rows: '3', maxlength: '2000' }, old?.note ?? '');
  const released = h('input', { type: 'checkbox', id: 'released', checked: old?.released });
  const ruler = createRuler(old?.lengthCm);
  const inputs = { species, caughtAt, length: ruler.input, weight };
  const errorEls = Object.fromEntries(Object.keys(inputs).map((k) => [k, h('p', { class: 'error', id: `${k}-error` })]));

  const showErrors = (errors) => {
    for (const [key, input] of Object.entries(inputs)) {
      errorEls[key].textContent = errors[key] ?? '';
      input.toggleAttribute('aria-invalid', Boolean(errors[key]));
      if (errors[key]) input.setAttribute('aria-describedby', `${key}-error`);
    }
    const first = Object.keys(inputs).find((k) => errors[k]);
    if (first) { 
      const target = inputs[first].hidden ? inputs[first].parentElement.querySelector('.chip') : inputs[first];
      target.scrollIntoView({ block: 'center' });
      target.focus({ preventScroll: true });
    }
    return !first;
  };

  for (const [key, input] of Object.entries(inputs)) {
    input.addEventListener('input', () => { errorEls[key].textContent = ''; input.removeAttribute('aria-invalid'); });
  }

  const submit = h('button', { class: 'button primary' }, old ? 'Änderungen speichern' : 'Fang speichern');
  async function save(event) {
    event.preventDefault();
    if (submit.disabled) return;
    const values = { species: species.value, caughtAt: caughtAt.value, length: ruler.input.value, weight: weight.value };
    if (!showErrors(validateForm(values))) return;
    submit.disabled = true;
    await photoBusy;
    const now = new Date().toISOString();
    // Keep the exact old timestamp if the minute was not edited.
    const sameTime = old && toLocalInput(new Date(old.caughtAt)) === caughtAt.value;
    const time = sameTime ? old.caughtAt : new Date(caughtAt.value).toISOString();
    const samePlace = old?.position?.lat === position?.lat && old?.position?.lon === position?.lon;
    const entry = {
      id: entryId,
      species: species.value.trim(),
      caughtAt: time,
      lengthCm: parseNumber(ruler.input.value) || null,
      weightG: parseNumber(weight.value) || null,
      bait: bait.value.trim(),
      note: note.value.trim(),
      released: released.checked,
      position,
      weather: sameTime && samePlace ? old.weather : null, // loaded again for a new time or place
      hasPhoto: photo === undefined ? Boolean(old?.hasPhoto) : Boolean(photo),
      thumb,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
    try {
      await saveCatch(entry, photo);
    } catch (err) {
      console.error(err);
      submit.disabled = false;
      toast(err?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Entferne das Foto oder mach Platz auf dem Handy.' : 'Speichern hat nicht geklappt. Versuch es nochmal.');
      return;
    }
    saved = true;
    // The GPS fix may have arrived while the transaction was running.
    if (position && !entry.position) await patchCatch(entryId, () => ({ position }));
    if (!old) announceNew(entryId);
    toast(old ? 'Änderungen gespeichert.' : 'Fang gespeichert.');
    navigator.storage?.persist?.();
    fillMissingWeather();
    location.replace(old ? `#/fang/${id}` : '#/');
  }

  const el = h('form', { class: 'form', novalidate: true, onsubmit: save },
    h('header', { class: 'band' },
      h('div', { class: 'bar' },
        h('h1', {}, old ? 'Fang bearbeiten' : 'Neuer Fang'),
        h('button', { type: 'button', class: 'button small', onclick: () => location.replace(old ? `#/fang/${id}` : '#/') }, 'Abbrechen')),
      gps),
    h('div', { class: 'field', role: 'group', 'aria-label': 'Fischart' }, h('p', { class: 'label' }, 'Fischart'), picker(species, suggestions(all, 'species', DEFAULT_SPECIES), 'Andere'), errorEls.species),
    h('div', { class: 'field' }, h('label', { for: 'length' }, 'Länge'), ruler.el, errorEls.length),
    h('div', { class: 'field' }, preview, h('label', { class: 'button pick' }, fileInput, pickLabel)),
    h('div', { class: 'field', role: 'group', 'aria-label': 'Köder' }, h('p', { class: 'label' }, 'Köder'), picker(bait, suggestions(all, 'bait', DEFAULT_BAITS), 'Anderer')),
    h('div', { class: 'field' }, h('label', { for: 'weight' }, 'Gewicht in Gramm'), weight, errorEls.weight),
    h('label', { class: 'check' }, released, 'Zurückgesetzt'),
    h('div', { class: 'field' }, h('label', { for: 'caughtAt' }, 'Gefangen am'), caughtAt, errorEls.caughtAt),
    h('div', { class: 'field' }, h('label', { for: 'note' }, 'Notiz'), note),
    h('div', { class: 'savebar' }, submit));

  if (old) showPosition(); else locate();
  return { el, mounted: ruler.mounted, fullscreen: true };
}
