// The report on its own page: one season, one game.
import { unpackSeason } from './pack.mjs';
import { openReport } from './report.mjs';

const season = unpackSeason(JSON.parse(document.getElementById('season').textContent));
window.sf = openReport(season);
document.title = `${season.real ? 'Private trial' : 'Sample report'}: ${season.teams[season.us].name}, sfsports.ai`;
if (season.real) document.getElementById('sample').textContent = season.real.top;
