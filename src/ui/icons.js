// The small line icons above the labels in the section bar. Drawn here once, so they share one stroke, one size and one corner style.
const SVG_NS = 'http://www.w3.org/2000/svg';

const SHAPES = {
  home: ['M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z'],
  cases: ['M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M14 3v4h4', 'M9 12h6', 'M9 16h6'],
  stations: ['M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21z', 'M12 12.5a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z'],
  map: ['M4 4h16v16H4z', 'M4 9.33h16', 'M4 14.67h16', 'M9.33 4v16', 'M14.67 4v16'],
  plan: ['M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  team: ['M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M3.5 20v-1a5.5 5.5 0 0 1 11 0v1', 'M16 5.2a3 3 0 0 1 0 5.6', 'M17.5 14a5.5 5.5 0 0 1 3 5v1'],
};

const FRAME = {
  viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor',
  'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
};

/** A decorative icon: the label next to it says what it means, so screen readers skip it. */
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries(FRAME)) svg.setAttribute(key, value);
  for (const d of SHAPES[name] ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
