// A made-up stats page in the shape of a real one. Invented teams and names only.
export const A = ['Alder, Ann', 'Birch, Bea', 'Cedar, Cat', 'Dale, Dee', 'Elm, Eve', 'Fern, Flo'], H = ['Moss, May', 'Nettle, Nan', 'Oak, Ola', 'Pine, Pam', 'Quill, Quinn', 'Reed, Ros'];
const zero = { points: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, to: 0, stl: 0 };

// plays: one list per period of "A|clock|text" or "H|clock|text"
export function page({ plays, box, names = [A, H], score = {}, teams = [['EXC', 'Example College'], ['SMP', 'Sample State']], raw = x => x, sport = 'womens' }) {
  const tot = [0, 1].map(i => ({ ...zero, ...box[i] }));
  const cell = (l, v) => `<td class="text-center" data-label="${l}">${v}</td>`;
  const figures = t => cell('FG', `${t.fgm}-${t.fga}`) + cell('3PT', `${t.tpm}-${t.tpa}`) + cell('FT', `${t.ftm}-${t.fta}`) + cell('ORB-DRB', `${t.oreb}-${t.dreb}`) + cell('REB', t.oreb + t.dreb) + cell('A', t.ast) + cell('TO', t.to) + cell('STL', t.stl) + cell('PTS', t.points);
  const box1 = i => `<table class="sidearm-table overall-stats"><caption class="hide">${teams[i][1]} ${tot[i].points}</caption><thead><tr>${['##', 'Player', 'GS', 'FG', '3PT', 'FT', 'ORB-DRB', 'REB', 'A', 'TO', 'STL', 'PTS'].map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>
    ${names[i].map((n, k) => `<tr><td>${k + 1}</td><td><span class="hide-on-large mobile-jersey-number">${k + 1}</span> <a href='/x'>${n}</a></td><td>${k < 5 ? '*' : ''}</td>${figures(zero)}</tr>`).join('')}
    <tr><td>TM</td><td><span class="mobile-jersey-number">TM</span> TEAM</td><td></td>${figures(zero)}</tr></tbody><tfoot><tr><td></td><td>Totals</td><td>-</td>${figures(tot[i])}</tr></tfoot></table>`;
  const sheet = (ls, i) => `<div id="period-${i + 1}"><table class="sidearm-table play-by-play"><caption class="hide">Play By Play</caption><thead><tr>${['Time Remaining', teams[0][0], 'Away Team Score', 'Play Team Indicator', 'Home Team Score', teams[1][0], 'Game Score', 'Team Indicator', 'Play'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>
    ${ls.map(l => { const [s, c, ...t] = l.split('|'); const x = t.join('|'); return `<tr><td>${c}</td><td>${s === 'A' ? x : ''}</td><td>&nbsp;</td><td><img alt="a > b"></td><td></td><td>${s === 'H' ? x : ''}</td><td></td><td></td><td>${x}</td></tr>` }).join('\n')}</tbody></table></div>`;
  return raw(`<!doctype html><html><head><meta property="og:title" content="${sport === 'mens' ? 'Men' : 'Women'}&#39;s Basketball vs X on 1/2/2026"><script>var t="<table class='play-by-play'></table>"</script></head><body><!-- <table class="play-by-play"><tr><td>1</td></tr></table> -->
    <table><caption>Team Score By Half</caption><thead><tr><th>Team</th><th>1</th><th><span>Total</span> <span>F</span></th></tr></thead><tbody>
    ${[0, 1].map(i => `<tr><td><span class="boxscore-winner"><span class="sr-only">Winner</span></span><span class="hide-on-medium">${teams[i][0]}</span> <span class="hide-on-small-down">${teams[i][1]}</span></td><td>0</td><td>${score[i] ?? tot[i].points}</td></tr>`).join('')}</tbody></table>
    <dl><dt>Date</dt> <dd>01/02/26</dd></dl>${box1(0)}${box1(1)}${plays.map(sheet).join('')}</body></html>`);
}
