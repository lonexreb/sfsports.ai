// How a measure's value is written next to its bar. The engine does the counting.
const per100 = new Set(['M01', 'M04', 'M06', 'M07', 'M11', 'M13', 'M16', 'M17']);
const UNIT = {
  M01: 'Points per 100 possessions', M04: 'Free throws tried per 100 shots', M06: 'Turnovers per 100 possessions',
  M07: 'Turnovers lost to a steal, per 100 possessions', M08: 'Points given up per turnover', M03: 'Layups as a share of our twos',
  M09: 'Share of our misses we rebounded', M10: 'Share of their misses we rebounded', M11: 'Second-chance points allowed per 100 possessions',
  M13: 'Points per 100 possessions with a shot. Quick means a first shot within 8 seconds',
  M14: 'Share of baskets off a pass', M16: 'Points allowed per 100 possessions', M17: 'Free throws given up per 100 possessions',
};
// Counts on tonight's number of chances, for measures that are not shares.
const COUNT = {
  M04: ['Free throws tried', 'shots'], M06: ['Turnovers', 'possessions'], M07: ['Turnovers lost to a steal', 'possessions'], M08: ['Points given up right after turnovers', 'turnovers'],
  M11: ['Second-chance points allowed', 'opponent possessions'], M13: ['Points', 'possessions'], M17: ['Free throws given up', 'opponent possessions'],
};
export const denWord = m => COUNT[m][1];
export const isShare = m => !COUNT[m];
export const countWords = (m, den) => den === undefined ? `${COUNT[m][0]}, in how many ${COUNT[m][1]}` : `${COUNT[m][0]}, in ${den} ${COUNT[m][1]}`;
export const unitWords = m => UNIT[m] || 'Rate';
export function valueText(m, v) {
  if (v == null) return 'none';
  if (m === 'M08') return v.toFixed(2);
  return per100.has(m) ? String(Math.round(v * 100)) : Math.round(v * 100) + '%';
}
