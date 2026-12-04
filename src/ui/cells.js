import { editDialog } from './editDialog.js';
import { saveWithRev } from '../lib/actions.js';

export function editCellDialog(caseDoc, station, cell, personId) {
  return editDialog({
    title: `Case ${caseDoc.n} at ${station.short}`, subtitle: `${caseDoc.dx} · station ${station.n}`, doc: cell,
    fields: [
      { key: 'short', label: 'Short label', maxLength: 200, help: 'A few words shown on the map.' },
      { key: 'piece', label: 'What this station shows of the case', type: 'textarea', rows: 5, maxLength: 2000 },
    ],
    save: (patch, opts) => saveWithRev('cells', cell.id, opts?.baseRev ?? cell.rev, patch, personId),
  });
}
