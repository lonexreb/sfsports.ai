// The full-screen clip player. It shows a drawing of the play, never film.
import { drawPlay, spotKnown } from './court.mjs';
import { describe, when, wrongChoices, correctionWords, esc } from './plays.mjs';

export function makePlayer(box, x) {
  box.innerHTML = `<div class="p-in">
<div class="p-top"><p id="p-claim"></p><button class="btn" data-act="close">Close</button></div>
<div class="p-groups" role="group" aria-label="Which plays"><button data-act="group-for"></button><button data-act="group-against"></button></div>
<div class="p-stage"><p class="p-label">Drawn play, not film</p><div class="p-court"></div><div class="p-msg" role="status"></div></div>
<div class="p-cap"><p class="p-pos"></p><p class="p-what"></p><p class="p-who"></p><p class="p-when"></p><p class="p-note"></p></div>
<div class="p-nav"><button class="btn" data-act="prev">Previous</button><button class="btn" data-act="replay">Replay</button><button class="btn light" data-act="next">Next</button></div>
<div class="p-acts"><button class="btn" data-act="list"></button><button class="btn wrong" data-act="wrong">This one is wrong</button></div>
<div class="p-wrong"></div></div>`;
  const $ = s => box.querySelector(s), court = $('.p-court'), msg = $('.p-msg');
  let cur = null, anim = null, timers = [], ignoreUntil = 0;
  const ids = () => cur.group[cur.side].ids, id = () => ids()[cur.at];
  const clear = () => { timers.forEach(clearTimeout); timers = []; anim?.stop(); anim = null; };

  function open(key, side, at, from, sim) {
    const group = x.group(key); if (!group || !group[side].ids.length) return;
    cur = { group, side, at, from, sim, simAt: at, wrong: false, player: false };
    $('#p-claim').textContent = group.title;
    if (!box.open) { box.setAttribute('data-player', ''); box.showModal(); document.documentElement.classList.add('locked'); history.pushState({ sfPlayer: 1 }, ''); }
    show(); $('[data-act="next"]').disabled ? $('[data-act="close"]').focus() : $('[data-act="next"]').focus();
    $('.p-in').scrollTop = 0;
  }
  function close(fromBack) {
    if (!cur) return;
    clear(); const k = cur.from; cur = null; box.close(); court.textContent = '';
    for (const a of ['data-count', 'data-index', 'data-event-id']) box.removeAttribute(a);
    document.documentElement.classList.remove('locked');
    if (!fromBack) { ignoreUntil = performance.now() + 600; history.back(); }
    x.focusBack(k);
  }
  addEventListener('popstate', () => {
    if (performance.now() < ignoreUntil) { ignoreUntil = 0; if (cur) history.pushState({ sfPlayer: 1 }, ''); return; }
    close(true);
  });
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });

  function show() {
    clear();
    const { g, e, link, q, removed } = x.playOf(id()), n = ids().length, d = describe(x.season, g, e);
    box.setAttribute('data-count', n); box.setAttribute('data-index', cur.at + 1); box.setAttribute('data-event-id', id());
    for (const s of ['for', 'against']) { const b = $(`[data-act="group-${s}"]`), k = cur.group[s].ids.length; b.hidden = !k; b.disabled = !k; b.innerHTML = '<b></b> <span></span>'; b.firstChild.textContent = k; b.lastChild.textContent = cur.group[s].label; b.setAttribute('aria-pressed', cur.side === s); }
    $('.p-pos').textContent = `${cur.at + 1} of ${n}`;
    $('.p-what').textContent = d.what; $('.p-who').textContent = d.who;
    $('.p-when').textContent = `${when(e, g)}. ${x.gameName(g)}`;
    const notes = [];
    if (removed) notes.push('You removed this play. It no longer counts.');
    if (x.season.real) {} else if (!spotKnown(e)) notes.push('The record does not say where on the court this was. The spot is a guess.');
    else if (e.assist) notes.push('The shot spot is recorded. The passer\'s spot is a guess.');
    $('.p-note').textContent = notes.join(' ');
    $('[data-act="prev"]').disabled = cur.at === 0; $('[data-act="next"]').disabled = cur.at === n - 1;
    const on = x.listed(id()), l = $('[data-act="list"]'); l.textContent = on ? 'On practice list. Remove' : 'Add to practice list'; l.setAttribute('aria-pressed', on);
    wrongPanel(e, q);
    if (link?.file && link.status !== 'not_found') return film(link, g, e);
    if (x.season.real) return around(g, e);
    const state = cur.sim && cur.simAt === cur.at ? cur.sim : !g.links?.length ? 'nofilm' : !link || link.status === 'not_found' ? 'missing' : link.status === 'weak' ? 'weak' : 'ok';
    stage(state, e, g, d);
  }
  // Real film: one short file for each play. The next one is fetched early so that it starts at once.
  function film(link, g, e) {
    $('.p-stage').classList.remove('off', 'text'); $('.p-label').textContent = 'Real film'; $('[data-act="replay"]').hidden = false; $('[data-act="replay"]').disabled = false;
    message(link.status === 'weak' ? `<p>Weak clip match: ${esc(link.why || 'the film may show a different play')}.</p>` : '', false);
    const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, controls: true, autoplay: true, preload: 'auto', src: link.file }); v.setAttribute('playsinline', '');
    v.addEventListener('error', () => { if (v.isConnected) { around(g, e); message('<p><b>This clip did not load.</b> The play still counts. Here is the record around it.</p>', false); } });
    court.textContent = ''; court.append(v);
    anim = { stop() { v.pause(); v.removeAttribute('src'); v.load(); }, replay() { v.currentTime = 0; v.play(); } };
    const next = ids()[cur.at + 1], file = next && x.playOf(next).link?.file;
    if (file) { const p = document.createElement('video'); p.muted = true; p.preload = 'auto'; p.src = file; }
  }
  // A real game with no film: show the plays before and after, as the official record has them. Nothing is drawn, because no spot is known.
  function around(g, e) {
    const seen = g.events.filter(v => ['shot', 'ft', 'rebound', 'turnover', 'foul'].includes(v.type) && v.period === e.period), i = seen.findIndex(v => v.id === e.id);
    $('.p-label').textContent = g.scoringOnly ? 'From the score list' : 'From the official play-by-play. No film.'; $('[data-act="replay"]').hidden = true; $('.p-stage').classList.add('text');
    const ol = document.createElement('ol'); ol.className = 'p-log'; court.textContent = ''; court.append(ol);
    for (const v of seen.slice(Math.max(0, i - 3), i + 3)) {
      const d = describe(x.season, g, v), li = document.createElement('li'), t = document.createElement('span'), b = document.createElement('span');
      if (v.id === e.id) li.setAttribute('aria-current', 'true');
      t.textContent = (v.noClock ? 'about ' : '') + String(v.clock).replace(/^0(\d)/, '$1'); b.textContent = `${d.what}. ${d.who}`; li.append(t, b); ol.append(li);
    }
    message('', false);
    if (/^https:\/\//.test(g.source?.url || '')) { const a = document.createElement('a'); a.href = g.source.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Open the official box score'; msg.append(a); }
  }
  function draw(e, g, d) {
    $('.p-stage').classList.remove('off');
    anim = drawPlay(court, e, e.team === g.us, `Drawing of the play: ${d.what}. ${d.who}`); $('[data-act="replay"]').disabled = false;
  }
  function message(html, off = true) { msg.innerHTML = html; $('.p-stage').classList.toggle('off', off); if (off) { court.textContent = ''; $('[data-act="replay"]').disabled = true; } }
  function stage(state, e, g, d) {
    const btn = (t, f) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t; b.onclick = f; msg.append(b); };
    const play = () => { cur.sim = null; message('', false); draw(e, g, d); };
    if (state === 'ok') play();
    else if (state === 'weak') { message('<p>Weak clip match. The film may show a different play.</p>', false); draw(e, g, d); }
    else if (state === 'nofilm') { message('<p>No film is linked to this game. Drawn from the record.</p>', false); draw(e, g, d); }
    else if (state === 'missing') { message('<p><b>Clip not found</b></p><p>The play is in the official record and still counts. We could not find it on film.</p>'); btn('Draw it from the record', () => { message('<p>Clip not found. Drawn from the record.</p>', false); draw(e, g, d); $('[data-act="replay"]').focus(); }); }
    else if (state === 'expired') { message('<p><b>This clip link has expired</b></p><p>Links stop working after a while to keep film private.</p>'); btn('Get a new link', () => { play(); x.say('New link. Playing.'); $('[data-act="replay"]').focus(); }); }
    else if (state === 'slow') {
      message('<p><b>Loading the clip</b></p>');
      timers.push(setTimeout(() => { message('<p><b>Still loading</b></p><p>The connection is slow. You can wait or go to the next play.</p>'); btn('Try again', () => { play(); $('[data-act="replay"]').focus(); }); }, 1500), setTimeout(play, 9000));
    }
  }
  function wrongPanel(e, q) {
    const p = $('.p-wrong'); p.textContent = ''; $('[data-act="wrong"]').textContent = q ? 'Marked as wrong' : 'This one is wrong'; $('[data-act="wrong"]').setAttribute('aria-pressed', !!q);
    if (!q) return;
    const t = document.createElement('p'); t.innerHTML = '<b>Sent to your review list.</b> No number changes until you accept it there. What was wrong?'; p.append(t);
    const row = document.createElement('div'); row.className = 'choices'; p.append(row);
    const chip = (host, label, on, f) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = label; b.setAttribute('aria-pressed', on); b.onclick = f; host.append(b); return b; };
    const keep = (box2, label) => [...p.querySelectorAll('button')].find(b => b.textContent === label)?.focus({ preventScroll: true });
    for (const c of wrongChoices(e)) {
      const on = cur.player ? c.id === 'player' : c.field === q.field;
      chip(row, c.label, on, () => { cur.player = c.id === 'player'; if (!cur.player) x.question(e.id, c); update(); keep(p, c.label); });
    }
    if (cur.player || q.field === 'player') {
      const s = document.createElement('p'); s.textContent = 'Who was it?'; p.append(s);
      const r = document.createElement('div'); r.className = 'choices'; p.append(r);
      for (const m of x.season.teams[e.team].roster || []) if (m.no !== e.player) chip(r, '#' + m.no, q.field === 'player' && q.to === m.no, () => { x.question(e.id, { field: 'player', to: m.no }); cur.player = true; update(); keep(r, '#' + m.no); });
    }
    const s = document.createElement('p'); s.className = 'saved'; s.textContent = `Saved: ${correctionWords(x.season, e, q)}.`; p.append(s);
    chip(p, 'It was right after all', false, () => { cur.player = false; x.takeBack(e.id); update(); x.say('Taken off the review list.'); $('[data-act="wrong"]').focus(); }).className = 'btn';
  }
  const update = () => { const { e, q } = x.playOf(id()); wrongPanel(e, q); };
  const step = n => { const t = cur.at + n; if (t < 0 || t >= ids().length) return; cur.at = t; cur.player = false; show(); $('.p-in').scrollTop = 0; x.say(`Play ${t + 1} of ${ids().length}. ${$('.p-what').textContent}`); if (document.activeElement === document.body || document.activeElement === box || document.activeElement.disabled) (n > 0 ? $('[data-act="prev"]') : $('[data-act="next"]')).focus(); };
  const acts = {
    close: () => close(), next: () => step(1), prev: () => step(-1), replay: () => anim?.replay(),
    'group-for': () => swap('for'), 'group-against': () => swap('against'),
    list: () => { x.toggleList(id()); const on = x.listed(id()), l = $('[data-act="list"]'); l.textContent = on ? 'On practice list. Remove' : 'Add to practice list'; l.setAttribute('aria-pressed', on); },
    wrong: () => { if (!x.playOf(id()).q) { x.question(id()); x.say('Sent to your review list.'); } update(); $('.p-wrong').scrollIntoView({ block: 'nearest' }); },
  };
  function swap(side) { if (!cur.group[side].ids.length) return; cur.side = side; cur.at = 0; cur.simAt = -1; cur.player = false; show(); }
  box.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b && cur && !b.disabled) acts[b.dataset.act](); });
  box.addEventListener('keydown', ev => { if (ev.key === 'ArrowRight') step(1); else if (ev.key === 'ArrowLeft') step(-1); });
  let down = null; const st = $('.p-stage');
  st.addEventListener('pointerdown', ev => { down = ev.target.closest('button') ? null : { x: ev.clientX, y: ev.clientY }; });
  st.addEventListener('pointerup', ev => { if (!down) return; const dx = ev.clientX - down.x, dy = ev.clientY - down.y; down = null; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 10) anim?.replay(); });
  st.addEventListener('pointercancel', () => { down = null; });
  return { open, close };
}
