/** h('p', { class: 'x', onclick: fn }, 'text', child). Strings always become text, never HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

/** Dark header across the full width, the same on every screen. */
export const band = (title, ...children) => h('header', { class: 'band' }, h('h1', {}, title), ...children);

/** Object URLs of the current screen, released when the screen changes. */
const urls = [];
export function blobUrl(blob) {
  const url = URL.createObjectURL(blob);
  urls.push(url);
  return url;
}
export function releaseUrls() {
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

export function confirmDialog(question, action) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { onclose: () => { dialog.remove(); resolve(dialog.returnValue === 'yes'); } },
      h('form', { method: 'dialog' },
        h('p', {}, question),
        h('div', { class: 'row' },
          h('button', { class: 'button', value: 'no' }, 'Abbrechen'),
          h('button', { class: 'button danger', value: 'yes' }, action))));
    document.body.append(dialog);
    dialog.showModal();
  });
}
