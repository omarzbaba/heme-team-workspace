// Hash routes: #/ , #/cases , #/cases/3 , #/stations , #/stations/2 , #/map , #/plan , #/team , #/me
export function parseRoute(hash = '') {
  const [a, b] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (a) {
    case 'cases': return b ? { name: 'case', id: b } : { name: 'cases' };
    case 'stations': return b ? { name: 'station', id: b } : { name: 'stations' };
    case 'map': case 'plan': case 'team': case 'me': return { name: a };
    default: return { name: 'home' };
  }
}
export const hrefFor = (name, id) => (name === 'home' ? '#/' : `#/${name}${id != null ? `/${id}` : ''}`);
