// Reproduce the ordering for this build without exposing scores to the client.
import fs from 'node:fs';
import { editorialScore } from './field-reviews.mjs';
import { readingOrder } from './reading-order.mjs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const notes = read('app/data/field-reviews.json');
const edition = read('app/data/screening.json');
const channels = ['agent-cn','agent-global','human-cn','human-global'];
const library = channels.flatMap(key => read('public/data/library/' + key + '.json'));
const eligible = library.filter(r => r.spotlight_order).map(({ id, name, spotlight_order }) => ({
  id, name, spotlight_order, score: editorialScore(notes[id]), checked: notes[id].checked_at,
}));
const report = readingOrder(eligible).map((row, index) => {
  if (row.spotlight_order !== index + 1) throw Error('Order mismatch: ' + row.id);
  return {...row,criteria:notes[row.id].feature};
});
for (const {id,name} of library.filter(r => !r.spotlight_order)) {
  const row = edition.selected[id];
  const reason = row.placement === 'risk'
    ? '仅作风险提示' : row.placement === 'home' ? '未通过当期精选校验' : '仅列机会库';
  report.push({id,name,reason,gate:notes[id].gate,checked:notes[id].checked_at});
}
console.log(JSON.stringify(report,null,2));
