// A small, forgiving HTML table reader. One pass from left to right, no DOM, nothing from the page is ever run.
const LATIN = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ');
const ENTITY = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['lsquo', '‘'], ['rsquo', '’'], ['ldquo', '“'], ['rdquo', '”'],
  ['ndash', '–'], ['mdash', '—'], ['hellip', '…'], ['Scaron', 'Š'], ['scaron', 'š'], ['Zcaron', 'Ž'], ['zcaron', 'ž'], ['cacute', 'ć'], ['Cacute', 'Ć'], ['ccaron', 'č'], ['Ccaron', 'Č'],
  ...LATIN.map((n, i) => [n, String.fromCharCode(160 + i)])]);
const WINDOWS = { 130: '‚', 133: '…', 138: 'Š', 142: 'Ž', 145: '‘', 146: '’', 147: '“', 148: '”', 150: '–', 151: '—', 154: 'š', 158: 'ž' };

// Decodes once only: "&amp;lt;" is the text "&lt;".
export const decode = s => s.indexOf('&') < 0 ? s : s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,9}));/g, (whole, dec, hex, name) => {
  if (name) return ENTITY.get(name) ?? whole;
  const n = dec ? +dec : parseInt(hex, 16);
  return WINDOWS[n] || (n > 0 && n < 0x110000 && (n < 0xD800 || n > 0xDFFF) ? String.fromCodePoint(n) : '\uFFFD');
});
export const tidy = s => s.replace(/\s+/g, ' ').trim();

function attributes(tag) {
  const out = new Map(), re = /([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
  for (const m of tag.matchAll(re)) { const k = m[1].toLowerCase(); if (!out.has(k)) out.set(k, decode(m[2] ?? m[3] ?? m[4] ?? '')) }
  return out;
}

// Calls open(name, attributeText), close(name) and text(raw).
function scan(html, { open, close, text }) {
  const end = html.length, gone = new Set();   // gone: marks known not to appear again, so no search is repeated
  const find = (mark, from) => { if (gone.has(mark)) return -1; const i = html.indexOf(mark, from); if (i < 0) gone.add(mark); return i };
  const tagEnd = from => {
    for (let i = from, before = ''; i < end; i++) {
      const c = html[i];
      if (c === '>') return i;
      if ((c === '"' || c === "'") && before === '=') { const j = find(c, i + 1); if (j < 0) { before = c; continue } i = j; before = c; continue }
      if (c !== ' ' && c !== '\n' && c !== '\t' && c !== '\r') before = c;
    }
    return -1;
  };
  let at = 0;
  while (at < end) {
    const lt = find('<', at);
    if (lt < 0) { text(html.slice(at)); return }
    if (lt > at) text(html.slice(at, lt));
    const next = html.charCodeAt(lt + 1), shut = next === 47, letter = shut ? html.charCodeAt(lt + 2) : next;
    if (next === 33 || next === 63) {   // comment, doctype, <?
      const comment = html.startsWith('<!--', lt), stop = comment ? find('-->', lt + 4) : find('>', lt);
      if (stop < 0) return;
      at = stop + (comment ? 3 : 1); continue;
    }
    if (!((letter >= 65 && letter <= 90) || (letter >= 97 && letter <= 122))) { text('<'); at = lt + 1; continue }
    const gt = tagEnd(lt + 2);
    if (gt < 0) return;
    let n = lt + (shut ? 2 : 1);
    const from = n;
    while (n < gt && n - from < 40 && !/[\s/>]/.test(html[n])) n++;
    const name = html.slice(from, n).toLowerCase();
    at = gt + 1;
    if (shut) { close(name); continue }
    open(name, () => attributes(html.slice(n, gt)));
    if (name === 'script' || name === 'style' || name === 'textarea') {
      const re = new RegExp(`</${name}`, 'gi'); re.lastIndex = at;
      const m = re.exec(html);
      if (!m) return;
      at = m.index;
    }
  }
}

const GAP = new Set(['br', 'p', 'div', 'li', 'dt', 'dd', 'td', 'th', 'tr']);

// { tables: [{cls, caption, rows:[{part:"head"|"body"|"foot", cells:[Cell]}]}], details: Map, address, title, kind }
// Cell: { col, th, label, text, pieces:[{cls, text}] }. pieces keep the class of the nearest <span>.
export function readTables(html) {
  const tables = [], stack = [], details = new Map();
  let address = '', title = '', kind = '', term = null, word = null;   // term, word: the open <dt> or <dd>
  const top = () => stack[stack.length - 1];
  const put = s => {
    const t = top();
    if (t?.cell) { t.cell.raw.push({ cls: t.spans.length ? t.spans[t.spans.length - 1] : '', s }); return }
    if (t?.inCaption) { t.caption.push(s); return }
    if (word) word.push(s);
  };
  const endCell = t => { t.cell = null; t.spans = [] };
  scan(html, {
    text: put,
    open(name, attrs) {
      const t = top();
      if (GAP.has(name)) put(' ');
      if (name === 'table') { const x = { cls: attrs().get('class') || '', caption: [], rows: [], part: 'body', row: null, cell: null, spans: [], inCaption: false }; tables.push(x); stack.push(x); return }
      if (name === 'html') kind = attrs().get('class') || '';
      else if (name === 'meta') { const a = attrs(), p = a.get('property'); if (p === 'og:url') address ||= a.get('content') || ''; if (p === 'og:title') title ||= a.get('content') || '' }
      else if (name === 'link') { const a = attrs(); if (a.get('rel') === 'canonical') address ||= a.get('href') || '' }
      if (name === 'dt') { word = []; term = word; return }
      if (name === 'dd') { const key = term ? tidy(decode(term.join(''))).toLowerCase() : ''; word = []; term = null; if (key && !details.has(key)) details.set(key, word); return }
      if (!t) return;
      if (name === 'caption') t.inCaption = true;
      else if (name === 'thead' || name === 'tbody' || name === 'tfoot') { endCell(t); t.row = null; t.part = name === 'thead' ? 'head' : name === 'tfoot' ? 'foot' : 'body' }
      else if (name === 'tr') { endCell(t); t.inCaption = false; t.row = { part: t.part, cells: [], width: 0 }; t.rows.push(t.row) }
      else if (name === 'td' || name === 'th') {
        endCell(t); t.inCaption = false;
        if (!t.row) t.rows.push(t.row = { part: t.part, cells: [], width: 0 });
        const a = attrs(), span = Math.min(50, Math.max(1, parseInt(a.get('colspan'), 10) || 1));
        t.cell = { col: t.row.width, th: name === 'th', label: tidy(a.get('data-label') || ''), raw: [] };
        t.row.width += span; t.row.cells.push(t.cell);
      } else if (name === 'span' && t.cell) t.spans.push(attrs().get('class') || '');
    },
    close(name) {
      const t = top();
      if (name === 'dt' || name === 'dd') { word = null; return }
      if (!t) return;
      if (name === 'table') { endCell(t); stack.pop() }
      else if (name === 'caption') t.inCaption = false;
      else if (name === 'td' || name === 'th') endCell(t);
      else if (name === 'tr') { endCell(t); t.row = null }
      else if (name === 'span' && t.cell) t.spans.pop();
    },
  });
  for (const t of tables) {
    t.caption = tidy(decode(t.caption.join('')));
    for (const r of t.rows) for (const c of r.cells) {
      c.pieces = c.raw.map(p => ({ cls: p.cls, text: decode(p.s) })); delete c.raw;
      c.text = tidy(c.pieces.map(p => p.text).join(''));
    }
  }
  for (const [k, v] of details) details.set(k, tidy(decode(v.join(''))));
  return { tables, details, address, title, kind };
}
