// A short walkthrough, shown once after the first-time questions and any time from "My page".
// Each step shows the page it describes behind the window, and the walkthrough ends back on the home page.
import { h } from '../lib/dom.js';
import { openDialog } from './dialog.js';
import { markTourDone } from '../lib/actions.js';

const STEPS = [
  { route: '#/', title: 'Home is the starting point', text: 'It shows the five cases, the five stations and the map between them, with a count of what is still empty. Our main job right now is settling those three things. The buttons along the bottom of the screen (along the top on a computer) take you to each part.' },
  { route: '#/cases', title: 'Cases', text: 'Open a case to see the story, the answer and the piece it shows at each station. Tap Edit to change anything. Notes at the bottom are for the team to talk it through.' },
  { route: '#/stations', title: 'Stations', text: 'Each station lists what students see and do, what to prepare and who leads it. It also shows the piece of every case that is revealed there.' },
  { route: '#/map', title: 'The map', text: 'The grid has a case on every row and a station in every column. A star marks the piece that comes closest to giving the answer away. Tap any square to edit it.' },
  { route: '#/plan', title: 'Plan and team', text: 'The Plan page holds the dates, the shape of the day and the deadlines. The Team page lists everyone. Planners can also see who can join which Saturday.' },
];

/** Closing in any way (Start, Skip, Close, Escape, clicking outside) counts as done when markDone is set. */
export function openTour({ uid, markDone = true } = {}) {
  let i = 0;
  const body = h('div', { class: 'tour' });
  const dlg = openDialog({ title: 'A quick look around', content: body });
  let recorded = false;
  dlg.el.addEventListener('close', () => {
    if (location.hash !== '#/' && location.hash !== '') location.replace('#/');
    if (!markDone || !uid || recorded) return;
    recorded = true;
    markTourDone(uid).catch(console.error);
  });
  const draw = () => {
    const step = STEPS[i];
    const last = i === STEPS.length - 1;
    if (location.hash !== step.route && !(step.route === '#/' && location.hash === '')) location.replace(step.route); // show the page being described, behind this window; the Back button is not filled with these steps
    body.replaceChildren(
      h('p', { class: 'help' }, `${i + 1} of ${STEPS.length}`), h('h3', {}, step.title), h('p', {}, step.text),
      h('div', { class: 'row end' },
        i > 0 ? h('button', { type: 'button', class: 'btn ghost', onClick: () => { i -= 1; draw(); } }, 'Back') : h('button', { type: 'button', class: 'btn ghost', onClick: dlg.close }, 'Skip'),
        h('button', { type: 'button', class: 'btn primary', onClick: () => { if (last) dlg.close(); else { i += 1; draw(); } } }, last ? 'Start' : 'Next')));
  };
  draw();
  return dlg;
}
