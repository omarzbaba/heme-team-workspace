// A thin bar at the top of the page while the computer has no connection. Changes made meanwhile are kept only until the page is closed.
import { h } from '../lib/dom.js';

export function watchConnection() {
  const bar = h('p', { class: 'offline', role: 'status', hidden: true }, 'You are offline. Changes cannot be saved until the connection is back.');
  document.body.prepend(bar);
  const show = () => { bar.hidden = navigator.onLine; };
  window.addEventListener('online', show);
  window.addEventListener('offline', show);
  show();
}
