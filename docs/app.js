import * as L from './logic.js';
import * as store from './store.js';
import * as cloud from './cloud.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROLE = ['Principal', 'Alternativa 1', 'Alternativa 2'];
let P, logs = {}, states = {}, meta = {}, view = null, undo = null, toastTimer = null, focusValue = false;

const gyms = () => (meta.gyms && meta.gyms.length ? meta.gyms : L.DEFAULT_GYMS);
const curGym = () => { const g = gyms(); return g.some(x => x.id === meta.gym) ? meta.gym : (g.some(x => x.id === L.DEFAULT_GYM) ? L.DEFAULT_GYM : g[0].id); };
const gymName = id => (gyms().find(g => g.id === id) || { name: 'Outra academia' }).name;
const now = () => new Date().toISOString();
const wo = () => L.getWorkout(P, view.week, view.type);
const lineOf = () => L.getLine(wo(), view.lineId);
const stOf = line => L.lineState(states, P.id, line);
const exName = (line, o) => P.exercises[line.options[o].ex];
// Mobilidade antes do treino e alongamento opcional depois: lista para marcar, sem carga nem reps.
const MOB = '__mob', STR = '__str';
const special = id => id === MOB || id === STR;
const mobItems = kind => ((P.mobility || {})[kind === MOB ? 'pre' : 'post'] || {})[view.type] || [];
const mobKey = kind => `${view.week}|${view.type}|${kind === MOB ? 'pre' : 'post'}`;
const mobDone = kind => (meta.mob || {})[mobKey(kind)] || [];
const startMob = () => mobItems(MOB).length > 0 && L.progress(wo(), logs, states, P.id).done === 0 && mobDone(MOB).length < mobItems(MOB).length;
const fullSeq = () => [...(mobItems(MOB).length ? [{ lineId: MOB, set: 1 }] : []), ...L.sequence(wo(), states, P.id), ...(mobItems(STR).length ? [{ lineId: STR, set: 1 }] : [])];
let openMob = null;
const doneCount = () => Object.values(logs).filter(r => r.status === 'done' && !r.deleted).length;

async function init() {
  P = await (await fetch('program.json')).json();
  const s = await store.load();
  logs = s.logs; states = s.states; meta = s.meta;
  const t = L.resumeTarget(P, logs, states, meta.position);
  view = { week: t.week, type: t.type, lineId: null, set: 1 };
  const w = wo(); const step = t.step || { lineId: w.lines[0].id, set: 1 };
  view.lineId = step.lineId; view.set = step.set;
  if (startMob()) { view.lineId = MOB; view.set = 1; }
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  wake();
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && cloudTimer) cloudPush(); });
  addEventListener('online', () => scheduleCloud(2000));
  scheduleCloud(5000);
  if (window.visualViewport) {
    const f = () => document.documentElement.style.setProperty('--kb', Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px');
    visualViewport.addEventListener('resize', f); visualViewport.addEventListener('scroll', f);
  }
}
async function wake() { try { if (document.visibilityState === 'visible' && navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch { } }

function persistState(line) { const k = L.stateKey(P.id, line.id); return store.put('states', k, states[k]); }
function setMeta(k, v) { meta[k] = v; return store.put('meta', k, v); }
function saveLog(r) {
  const was = logs[r.id];
  logs[r.id] = r;
  if (r.status === 'done' || (was && was.status === 'done')) scheduleCloud();
  return store.put('logs', r.id, r);
}

// ---- Backup automático no GitHub ----
let cloudTimer = null, cloudBusy = false;
const cloudCfg = () => { const c = meta.cloud; return c && c.on && c.token && c.owner && c.repo ? c : null; };
function scheduleCloud(delay = 15000) {
  if (!cloudCfg()) return;
  clearTimeout(cloudTimer); cloudTimer = setTimeout(() => cloudPush(), delay);
}
async function cloudPush(force = false) {
  const c = cloudCfg(); if (!c || cloudBusy) return null;
  clearTimeout(cloudTimer); cloudTimer = null;
  const text = JSON.stringify(backupData()), fp = cloud.fingerprint(text);
  if (!force && fp === c.lastFp) return { ok: true, same: true };
  cloudBusy = true;
  const r = await cloud.push(c, text);
  cloudBusy = false;
  const cur = meta.cloud || c;
  if (r.ok) {
    await setMeta('cloud', { ...cur, lastFp: fp, lastAt: now(), lastCount: doneCount(), lastError: null });
    await setMeta('lastBackup', { at: now(), count: doneCount(), auto: true });
  } else {
    await setMeta('cloud', { ...cur, lastError: r.error, errorAt: now(), offline: r.status === 0 });
    if (r.status === 0) scheduleCloud(60000);
  }
  renderBanners();
  return r;
}

function toast(text, undoFn) {
  const t = $('toast'); clearTimeout(toastTimer);
  t.innerHTML = `<span>${esc(text)}</span>${undoFn ? '<button data-act="undo">Desfazer</button>' : ''}`;
  t.classList.add('show'); undo = undoFn || null;
  toastTimer = setTimeout(() => { t.classList.remove('show'); undo = null; }, undoFn ? 7000 : 3500);
}

function go(week, type, lineId, set) {
  view.week = week; view.type = type;
  const w = wo();
  if (!lineId) {
    const step = L.nextPending(w, logs, states, P.id, null) || L.sequence(w, states, P.id)[0];
    lineId = step.lineId; set = step.set;
    if (startMob()) { lineId = MOB; set = 1; }
  }
  view.lineId = lineId; view.set = set; render(); scrollTo(0, 0);
}
function goLine(lineId) {
  if (special(lineId)) { view.lineId = lineId; view.set = 1; openMob = null; render(); return; }
  const line = L.getLine(wo(), lineId), n = L.totalSets(line, stOf(line));
  let s = 1; for (let i = 1; i <= line.sets; i++) if (!L.positionDone(logs, P.id, line, i)) { s = i; break; }
  view.lineId = lineId; view.set = s; render();
}
function move(d) {
  const seq = fullSeq();
  let i = seq.findIndex(s => s.lineId === view.lineId && s.set === view.set);
  if (i < 0) i = 0;
  const t = seq[Math.min(seq.length - 1, Math.max(0, i + d))];
  view.lineId = t.lineId; view.set = t.set; openMob = null; render(); scrollTo(0, 0);
}

function currentRecord(line, opt, set) { return logs[L.logId(P.id, line.id, opt, set)]; }

function readFields() {
  const load = $('load'), val = $('val');
  const usedSug = load.dataset.sug && load.classList.contains('sug');
  const pc = L.isPC(load.value);
  return { loadText: usedSug ? load.dataset.sug : (pc ? '' : load.value), valueText: val.value };
}
function baseRecord(line, opt, set) {
  return {
    id: L.logId(P.id, line.id, opt, set), programId: P.id, week: view.week, workout: view.type, lineId: line.id, pos: line.pos,
    opt, gym: curGym(), exId: line.options[opt].ex, exName: exName(line, opt), origName: exName(line, 0), set, optional: L.isOptionalSet(line, set),
    load: null, value: null, unit: line.unit, status: 'draft', doneAt: null, updatedAt: now(), deleted: false, pass: 1
  };
}
function saveDraft() {
  const line = lineOf(), st = stOf(line), cur = currentRecord(line, st.opt, view.set);
  const load = $('load'); if (load.classList.contains('sug') && document.activeElement === load) { /* usuário digitando */ }
  const loadText = load.classList.contains('sug') || L.isPC(load.value) ? '' : load.value, valueText = $('val').value;
  const empty = loadText.trim() === '' && valueText.trim() === '';
  if (cur && cur.status === 'done') {
    saveLog({ ...cur, load: L.parseNum(loadText), value: L.parseNum(valueText), updatedAt: now() }); return;
  }
  if (empty) { if (cur && !cur.deleted) saveLog({ ...cur, deleted: true, updatedAt: now() }); return; }
  saveLog({ ...(cur || baseRecord(line, st.opt, view.set)), load: L.parseNum(loadText), value: L.parseNum(valueText), deleted: false, status: 'draft', updatedAt: now() });
}

function register() {
  const line = lineOf(), st = stOf(line), set = view.set;
  const { loadText, valueText } = readFields();
  const value = L.parseNum(valueText), load = L.parseNum(loadText);
  if (value == null) { $('valf').classList.add('err'); $('val').focus(); toast(line.unit === 's' ? 'Informe os segundos.' : 'Informe as repetições.'); return; }
  if (loadText.trim() !== '' && load == null) { $('loadf').classList.add('err'); toast('Carga inválida.'); return; }
  const prev = currentRecord(line, st.opt, set);
  const wasDone = prev && prev.status === 'done' && !prev.deleted;
  const rec = { ...(prev || baseRecord(line, st.opt, set)), load, value, deleted: false, status: 'done', updatedAt: now(), doneAt: wasDone ? prev.doneAt : now() };
  saveLog(rec);
  if (wasDone) { toast('Alteração salva.'); render(); return; }
  setMeta('position', { week: view.week, type: view.type, lineId: line.id, set });
  const next = L.nextPending(wo(), logs, states, P.id, { lineId: line.id, set });
  if (next) { view.lineId = next.lineId; view.set = next.set; focusValue = true; }
  else { toast('Treino concluído!'); if (mobItems(STR).length) { view.lineId = STR; view.set = 1; openMob = null; } }
  render(); scrollTo(0, 0);
}
function unmark() {
  const line = lineOf(), st = stOf(line), cur = currentRecord(line, st.opt, view.set);
  if (cur && cur.status === 'done') { saveLog({ ...cur, status: 'draft', doneAt: null, updatedAt: now() }); toast('Conclusão removida; valores mantidos como rascunho.'); render(); }
}

function warmupHtml(line) {
  const g = P.general.sections[0].items, w = line.warm;
  if (w === '0') return '<p>Sem aquecimento: o músculo já foi aquecido por um exercício anterior do mesmo dia.</p>';
  const nums = w.includes('-') ? w.split('-').map(Number).filter(Boolean) : [Number(w)];
  const plural = n => n === 1 ? '1 série' : `${n} séries`;
  const items = nums.map(n => g.find(i => i.label === plural(n))).filter(Boolean);
  return `<p><b>${esc(w)} ${w === '1' ? 'série' : 'séries'} de aquecimento.</b></p>` + items.map(i => `<p>${esc(i.label)}: ${esc(i.text)}</p>`).join('') +
    `<p>${esc(g.find(i => i.label === 'Descanso do aquecimento')?.text || '')}</p>`;
}

let openWarm = false, openNotes = false, openHow = false, lastLine = null;

function techMark(line, st, set) {
  if (!line.tech || line.tech === 'N/A' || !L.isLastSet(line, st, set)) return '';
  return line.tech.startsWith('Parciais') ? 'LLP' : line.tech;
}

function render() {
  const sp = special(view.lineId);
  const w = wo(), line = sp ? null : lineOf(), st = sp ? null : stOf(line), n = sp ? 1 : L.totalSets(line, st);
  if (view.set > n) view.set = n;
  if (lastLine !== view.lineId) { openWarm = false; openNotes = false; openHow = false; lastLine = view.lineId; }
  const pr = L.progress(w, logs, states, P.id);
  const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const typeLabel = Object.fromEntries(L.WORKOUT_ORDER.map(t => [t, `${t} (${L.WORKOUT_DAYS[t]})`]));
  const lineItems = w.lines.map((l, i) => {
    const lp = L.lineProgress(l, logs, states, P.id), o = L.lineState(states, P.id, l).opt;
    return [l.id, `${i + 1}. ${exName(l, o)} · ${lp.done}/${lp.total}${lp.done === lp.total ? ' ✓' : ''}${l.ss ? ' ⇄' : ''}`];
  });
  const mobLabel = (k, t) => { const n_ = mobItems(k).length, d = mobDone(k).length; return [k, `${t} · ${d}/${n_}${d === n_ ? ' ✓' : ''}`]; };
  if (mobItems(MOB).length) lineItems.unshift(mobLabel(MOB, 'Mobilidade'));
  if (mobItems(STR).length) lineItems.push(mobLabel(STR, 'Alongamento (opcional)'));
  $('top').innerHTML =
    `<div class="head"><h1>Meu treino · PPL</h1><span class="prog${pr.done === pr.total ? ' full' : ''}" aria-label="Séries concluídas">${pr.done}/${pr.total} séries</span><button class="menu" data-act="menu" aria-label="Menu">☰</button></div>` +
    `<div class="row2"><select id="selWeek" aria-label="Semana">${opts(P.weeks.map(x => [x.n, 'Sem. ' + x.n]), view.week)}</select>` +
    `<select id="selType" aria-label="Treino">${opts(L.WORKOUT_ORDER.map(t => [t, typeLabel[t] || t]), view.type)}</select>` +
    `<select id="selGym" aria-label="Academia"${L.doneToday(logs, L.localDay(now())) ? '' : ' class="hl" title="Confira a academia antes de começar"'}>${opts([...gyms().map(g => [g.id, g.name]), ['__manage', 'Gerenciar academias…']], curGym())}</select></div>` +
    `<div class="bar"><i style="width:${pr.total ? Math.round(pr.done / pr.total * 100) : 0}%"></i></div>` +
    `<div class="exrow"><label class="exsel"><span>${esc((lineItems.find(x => x[0] === view.lineId) || ['', ''])[1])}</span><select id="selLine" aria-label="Exercícios do dia">${opts(lineItems, view.lineId)}</select></label>` +
    (line && line.options.length > 1 ? `<button class="swap${st.opt ? ' on' : ''}" data-act="swap" aria-label="Trocar exercício (${st.opt ? 'alternativa ' + st.opt : 'principal'})">⇄</button>` : '') + `</div>`;

  renderBanners();
  if (sp) { $('card').innerHTML = mobHtml(view.lineId); $('bar').innerHTML = ''; return; }

  const opt = st.opt, ex = line.options[opt], cur = currentRecord(line, opt, view.set);
  const isDone = cur && cur.status === 'done' && !cur.deleted;
  const last = L.isLastSet(line, st, view.set);
  const rpeVal = L.rpeFor(line, st, view.set);
  const other = line.options.some((_, o) => o !== opt && L.doneInOption(logs, P.id, line, o, view.set));
  const setsHtml = Array.from({ length: n }, (_, i) => {
    const s = i + 1, d = L.doneInOption(logs, P.id, line, opt, s), od = !d && L.positionDone(logs, P.id, line, s);
    return `<button data-act="set" data-set="${s}" class="${d ? 'done ' : ''}${od ? 'other ' : ''}${s === view.set ? 'sel' : ''}" aria-label="Série ${s}${d ? ' concluída' : ''}">${s}${(() => { const t = techMark(line, st, s), o = L.isOptionalSet(line, s); return t || o ? `<small>${o ? (t ? 'opc·' + t : 'opcional') : t}</small>` : ''; })()}</button>`;
  }).join('');

  const sug = !cur || cur.deleted ? L.suggestedLoad(P, logs, view.week, view.type, line, opt, view.set, curGym()) : null;
  const loadVal = cur && !cur.deleted ? L.fmtNum(cur.load) : '';
  const valVal = cur && !cur.deleted ? L.fmtNum(cur.value) : '';
  const wc = L.weekComparison(P, logs, view.week, view.type, ex.ex, view.set, curGym(), L.logId(P.id, line.id, opt, view.set), L.localDay(now()));
  const lg = wc && wc.rec;
  const cmpHtml = `<div class="cmp${lg ? '' : ' none'}"><strong>${wc && wc.kind === 'prev' ? 'Semana anterior' : 'Última vez'} · série ${view.set}</strong>` + (lg
    ? `<button class="t" data-act="copy" data-load="${lg.load ?? ''}">Sem. ${lg.week}${lg.workout !== view.type ? ` · ${esc(lg.workout)}` : ''} · série ${lg.set}${lg.set !== view.set ? ` (sem a série ${view.set})` : ''}: <b>${esc(L.fmtResult(lg))}</b></button>`
    : `<span class="sub">Sem registro anterior deste exercício nesta academia.</span>`) + `</div>`;

  let optNote = '';
  if (line.opt) {
    const hist = [view.week - 2, view.week - 1].filter(x => x >= 1).map(wk => {
      const rs = L.weekResults(P, logs, wk, view.type, ex.ex);
      return `Sem. ${wk}: ${rs.length ? esc(rs.map(L.fmtResult).join(', ')) : 'sem registro'}`;
    }).join(' · ');
    optNote = `<h3>Série opcional</h3><p>Só faça a série opcional se o exercício progrediu (carga ou repetições) nas 2 semanas anteriores e a recuperação está boa. ${hist}</p>`;
  }

  const partner = L.partnerOf(w, line);
  const techItem = P.general.sections[1].items.find(i => i.label === line.tech);
  const hasTech = line.tech && line.tech !== 'N/A';
  let notes = '';
  if (hasTech) notes += `<h3>Técnica da última série</h3><div class="${last ? 'hl' : ''}"><p><b>${esc(line.tech)}</b></p><p>${esc(techItem?.text || '')}</p></div>`;
  notes += optNote;
  if (partner) notes += `<h3>Supersérie</h3><p>Com <b>${esc(exName(partner, L.lineState(states, P.id, partner).opt))}</b>. Descanso: ${esc(line.rest)}.</p>`;
  notes += `<h3>Por que está no treino${opt ? ` (escrito para ${esc(exName(line, 0))})` : ''}</h3><p>${esc(line.notes)}</p>`;
  notes += `<h3>Vídeo</h3><a href="${esc(ex.url)}" target="_blank" rel="noopener">${ex.link === 'search' ? 'Buscar no YouTube' : 'Ver vídeo'}: ${esc(exName(line, opt))}</a>`;
  notes += `<button class="linkbtn" data-act="general">Orientações gerais do programa</button>`;
  const warm = `<h3>Aquecimento</h3>${warmupHtml(line)}`.replace('<h3>Aquecimento</h3>', '');

  const dsc = (P.desc || {})[ex.ex];
  const how = dsc ? `<h3>Posição</h3><p>${esc(dsc.pos)}</p><h3>Movimento</h3><p>${esc(dsc.mov)}</p><h3>Cuidados</h3><p>${esc(dsc.cuid)}</p>` : '';
  const altTag = opt ? `<div class="tag alt">Alternativa selecionada. A prescrição e as orientações abaixo são da linha original (${esc(exName(line, 0))}).</div>` : '';
  const otherTag = other ? `<div class="tag">Esta série já foi registrada em outra opção desta linha.</div>` : '';
  const unit = line.unit === 's' ? 'Segundos' : 'Repetições';

  const seq = fullSeq();
  const idx = seq.findIndex(s => s.lineId === line.id && s.set === view.set);
  const nxt = !isDone ? L.nextPending(w, logs, states, P.id, { lineId: line.id, set: view.set }) : null;
  const nxtLine = nxt && L.getLine(w, nxt.lineId);
  const sub = nxtLine ? (nxtLine.id !== line.id ? `→ ${esc(exName(nxtLine, L.lineState(states, P.id, nxtLine).opt))}` : `→ série ${nxt.set}`) : '';
  const rt = L.resumeTarget(P, logs, states, meta.position);
  const away = meta.position && !(rt.week === view.week && rt.type === view.type && rt.step && rt.step.lineId === view.lineId && rt.step.set === view.set);

  $('card').innerHTML =
    `<section class="card">` +
    `<div class="chips"><span class="chip">Reps<b>${esc(line.reps)}</b></span><span class="chip">Rest<b class="${line.rest.length > 10 ? 'sm' : ''}">${esc(line.rest)}</b></span><span class="chip">RPE ${view.set}<b>${esc(rpeVal || '—')}</b></span></div>` +
    `<div class="sets">${setsHtml}</div>` + otherTag +
    `<div class="fields"><div class="field" id="loadf"><label for="load">Carga (kg)</label><input id="load" inputmode="decimal" autocomplete="off" placeholder="—" value="${esc(loadVal !== '' ? loadVal : (sug != null ? L.fmtNum(sug) : (L.isBodyweight(ex.ex) ? 'PC' : '')))}" class="${loadVal === '' && (sug != null || L.isBodyweight(ex.ex)) ? 'sug' : ''}" data-sug="${sug == null ? '' : esc(String(sug))}"></div>` +
    `<div class="field" id="valf"><label for="val">${unit}</label><input id="val" inputmode="numeric" autocomplete="off" placeholder="—" value="${esc(valVal)}"></div></div>` +
    cmpHtml + (isDone ? `<button class="unmark" data-act="unmark">Remover conclusão desta série</button>` : '') +
    `<button class="reg" data-act="register">${isDone ? 'Salvar alteração' : 'Registrar série e avançar'}${sub ? `<small>${sub}</small>` : ''}</button>` +
    `</section>` +
    `<div class="nav"><button data-act="prev" ${idx <= 0 ? 'disabled' : ''}>← Anterior</button><button data-act="next" ${idx >= seq.length - 1 ? 'disabled' : ''}>Próxima →</button>` +
    (away && rt.step ? `<button class="back" data-act="current">Voltar para a série atual</button>` : '') + `</div>` +
    `<button class="fold${openWarm ? ' open' : ''}" data-act="toggle" data-k="warm" aria-expanded="${openWarm}"><span>Aquecimento</span><i>▸</i></button>` +
    (openWarm ? `<div class="panel">${warm}</div>` : '') +
    (how ? `<button class="fold${openHow ? ' open' : ''}" data-act="toggle" data-k="how" aria-expanded="${openHow}"><span>Como fazer<span class="s dim">${esc(dsc.pt)}</span></span><i>▸</i></button>` + (openHow ? `<div class="panel">${how}</div>` : '') : '') +
    `<button class="fold${openNotes ? ' open' : ''}" data-act="toggle" data-k="notes" aria-expanded="${openNotes}"><span>Observações e vídeo${hasTech && last ? '<span class="s">Técnica da última série</span>' : ''}</span><i>▸</i></button>` +
    (openNotes ? `<div class="panel">${altTag}${notes}</div>` : '');
  $('bar').innerHTML = '';

  if (focusValue) { focusValue = false; try { $('val').focus(); } catch { } }
}

function mobHtml(kind) {
  const items = mobItems(kind), done = new Set(mobDone(kind)), pre = kind === MOB;
  const rows = items.map(i => {
    const d = done.has(i.id), open = openMob === i.id;
    return `<div class="mob${d ? ' done' : ''}"><button class="tick" data-act="mobTick" data-id="${esc(i.id)}" aria-pressed="${d}" aria-label="${d ? 'Desmarcar' : 'Marcar'} ${esc(i.nome)}">${d ? '✓' : ''}</button>` +
      `<button class="mname${open ? ' open' : ''}" data-act="mobHow" data-id="${esc(i.id)}" aria-expanded="${open}"><span>${esc(i.nome)}</span><small>${esc(i.dose)}</small></button></div>` +
      (open ? `<div class="panel mobhow"><h3>Posição</h3><p>${esc(i.pos)}</p><h3>Movimento</h3><p>${esc(i.mov)}</p><h3>Cuidados</h3><p>${esc(i.cuid)}</p></div>` : '');
  }).join('');
  const seq = fullSeq(), idx = seq.findIndex(s => s.lineId === kind);
  return `<section class="card"><h2 class="mobt">${pre ? 'Mobilidade' : 'Alongamento (opcional)'}</h2>` +
    `<p class="mobsub">${pre ? 'Antes do 1º exercício · ~8 min · não conta no tempo do treino.' : 'Depois do treino · ~5 min.'} Toque no nome para ver como fazer.</p>${rows}` +
    `<button class="reg" data-act="${pre ? 'mobStart' : 'mobEnd'}">${pre ? 'Começar o treino' : 'Concluir'}<small>${done.size}/${items.length} feitos</small></button></section>` +
    `<div class="nav"><button data-act="prev" ${idx <= 0 ? 'disabled' : ''}>← Anterior</button><button data-act="next" ${idx >= seq.length - 1 ? 'disabled' : ''}>Próxima →</button></div>`;
}
function mobTick(id) {
  const k = mobKey(view.lineId), cur = new Set(mobDone(view.lineId));
  cur.has(id) ? cur.delete(id) : cur.add(id);
  setMeta('mob', { ...(meta.mob || {}), [k]: [...cur] }); render();
}

function renderBanners() {
  let b = '';
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone && !meta.hideInstall) b += `<div class="banner info"><span>Para os dados ficarem seguros, adicione à Tela de Início e use sempre pelo ícone. Aberto no Safari, os dados ficam separados.</span><button data-act="hideInstall">Entendi</button></div>`;
  if (!store.available) b += `<div class="banner"><span>Este navegador não deixou guardar dados. Os registros se perdem ao fechar. Faça backup.</span></div>`;
  const cc = cloudCfg();
  if (cc && cc.lastError && !cc.offline) b += `<div class="banner"><span>O backup automático falhou: ${esc(cc.lastError)}</span><button data-act="cloud">Ver</button></div>`;
  const lb = meta.lastBackup, dc = doneCount();
  if (!cc && dc > 0 && (!lb ? dc >= 12 : dc > lb.count && Date.now() - Date.parse(lb.at) > 7 * 864e5))
    b += `<div class="banner"><span>${lb ? 'Há registros novos há mais de 7 dias sem backup.' : 'Você ainda não fez backup.'}</span><button data-act="backup">Fazer backup</button></div>`;
  $('banners').innerHTML = b;
}

// Trocou de academia no meio do treino: oferece passar as séries de hoje para a nova.
function movable(to) { return L.todayLogs(logs, L.localDay(now())).filter(r => L.gymOf(r) !== to); }
function offerMoveToday(from, to) {
  const rs = movable(to), n = rs.filter(r => r.status === 'done').length;
  if (!n) return;
  const names = [...new Set(rs.map(r => gymName(L.gymOf(r))))].join(' e ');
  const d = $('sheet');
  d.innerHTML = `<h2>Trocar academia</h2><p>Hoje você já registrou ${n} ${n === 1 ? 'série' : 'séries'} em <b>${esc(names)}</b>. Passar ${n === 1 ? 'essa série' : 'essas séries'} para <b>${esc(gymName(to))}</b>?</p>` +
    `<button class="reg" data-act="moveToday" data-to="${esc(to)}">Passar para ${esc(gymName(to))}</button>` +
    `<button class="close" data-act="closeSheet">Manter em ${esc(names)}</button>`;
  if (!d.open) d.showModal();
}
function moveToday(to) {
  const rs = movable(to), n = rs.filter(r => r.status === 'done').length;
  Promise.all(rs.map(r => saveLog({ ...r, gym: to, updatedAt: now() }))).then(() => {
    $('sheet').close(); render(); toast(`${n} ${n === 1 ? 'série passada' : 'séries passadas'} para ${gymName(to)}.`);
  });
}

function sheet(html) { const d = $('sheet'); d.innerHTML = html + `<button class="close" data-act="closeSheet">Fechar</button>`; if (!d.open) d.showModal(); }

function menuSheet() {
  const lb = meta.lastBackup;
  sheet(`<h2>Menu</h2>` +
    `<button class="item" data-act="general">Orientações gerais do programa</button>` +
    (P.changes && P.changes.length ? `<button class="item" data-act="changes">Sobre o plano atual<small>O que mudou em relação à planilha</small></button>` : '') +
    `<button class="item" data-act="gyms">Academias<small>${gyms().map(g => esc(g.name)).join(' · ')}</small></button>` +
    `<button class="item" data-act="cloud">Backup automático (GitHub)<small>${cloudStatus()}</small></button>` +
    `<button class="item" data-act="backup">Fazer backup<small>${lb ? `Último: ${new Date(lb.at).toLocaleString('pt-BR')} (${lb.count} séries)` : 'Nenhum backup feito ainda'}</small></button>` +
    `<button class="item" data-act="restore">Restaurar backup<small>Junta com os registros atuais; vale o mais recente.</small></button>` +
    `<button class="item" data-act="csv">Exportar CSV<small>${doneCount()} séries concluídas</small></button>` +
    `<h3>Dados</h3><p>${doneCount()} séries concluídas neste aparelho. Armazenamento ${store.persistent ? 'protegido pelo navegador' : 'padrão do navegador (faça backup)'}.</p>` +
    `<p>Programa: ${esc(P.sourceFile)} · ${esc(P.id)}</p>`);
}
function gymsSheet() {
  sheet(`<h2>Academias</h2><p>Cada série registrada guarda a academia escolhida no topo. A comparação mostra a mesma série do mesmo treino na semana anterior, na academia selecionada; se não houver, a última vez em um dia anterior.</p>` +
    gyms().map(g => `<div class="gymrow"><input data-gym="${esc(g.id)}" value="${esc(g.name)}" maxlength="30" aria-label="Nome da academia"><button data-act="gymSave" data-id="${esc(g.id)}">Salvar</button></div>`).join('') +
    `<h3>Nova academia</h3><div class="gymrow"><input id="newGym" maxlength="30" placeholder="Nome" aria-label="Nova academia"><button data-act="gymAdd">Adicionar</button></div>` +
    `<p>Registros feitos antes desta função ficam na primeira academia da lista.</p>`);
}
async function saveGyms(list, cur) { await setMeta('gyms', list); if (cur) await setMeta('gym', cur); }
function generalSheet() {
  const g = P.general;
  const lines = g.notes.split('\n').map(x => x.trim()).filter(Boolean);
  const head = lines.filter(x => !x.startsWith('•')).join(' ');
  const topics = lines.filter(x => x.startsWith('•')).map(x => {
    const t = x.replace(/^•\s*/, ''), m = t.match(/^([^:]{1,60}):\s*([\s\S]*)$/);
    return m ? `<li><b>${esc(m[1])}:</b> ${esc(m[2])}</li>` : `<li>${esc(t)}</li>`;
  }).join('');
  sheet(`<h2>Orientações gerais</h2>${head ? `<p>${esc(head)}</p>` : ''}<ul class="topics">${topics}</ul>` + g.sections.map(s => `<h3>${esc(s.title)}</h3><dl>${s.items.map(i => `<dt>${esc(i.label)}</dt><dd>${esc(i.text)}</dd>`).join('')}</dl>`).join('') +
    P.blocks.map(b => `<h3>${esc(b.title)}</h3><p>${esc(b.text)}</p>`).join(''));
}

async function deliver(name, mime, text) {
  const file = new File([text], name, { type: mime });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; } } catch (e) { if (e && e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
function backupData() {
  return { format: 'lcs-workout-backup', version: 1, createdAt: now(), programs: [{ id: P.id, name: P.name, sourceFile: P.sourceFile, sha256: P.sha256 }],
    logs: Object.values(logs), states: Object.entries(states).map(([key, v]) => ({ key, ...v })), position: meta.position || null, gyms: gyms(), gym: curGym() };
}
async function backup() {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'), data = backupData();
  if (await deliver(`treino-backup-${stamp}.json`, 'application/json', JSON.stringify(data))) { await setMeta('lastBackup', { at: now(), count: doneCount() }); toast('Backup gerado.'); render(); }
}
function cloudStatus() {
  const c = cloudCfg();
  if (!c) return 'Desligado. Toque para configurar.';
  if (c.lastError && !c.offline) return 'Com erro: toque para ver.';
  return c.lastAt ? `Ativo · último envio ${new Date(c.lastAt).toLocaleString('pt-BR')} (${c.lastCount} séries)` : 'Ativo · nenhum envio ainda';
}
function cloudSheet(msg) {
  const c = meta.cloud || {}, on = !!cloudCfg();
  const typedRepo = $('cRepo') ? $('cRepo').value : null, typedTok = $('cTok') ? $('cTok').value : '';
  sheet(`<h2>Backup automático</h2>` +
    `<p>Depois de cada série registrada, o app envia o backup para um repositório privado seu no GitHub (com internet). O token fica guardado só neste aparelho e não vai no arquivo de backup.</p>` +
    (msg ? `<div class="msg${msg.bad ? ' bad' : ''}">${esc(msg.text)}</div>` : '') +
    (on ? `<p><b>${esc(c.owner)}/${esc(c.repo)}</b> · ${esc(cloudStatus())}</p>` +
      (c.lastError && !msg ? `<div class="msg${c.offline ? '' : ' bad'}">${esc(c.lastError)}</div>` : '') +
      `<button class="item" data-act="cloudNow">Enviar agora</button>` +
      `<button class="item" data-act="cloudRestore">Restaurar do GitHub<small>Junta com os registros deste aparelho; vale o mais recente.</small></button>` +
      `<h3>Trocar repositório ou token</h3>` : '') +
    `<label class="lbl" for="cRepo">Repositório (dono/nome)</label><input id="cRepo" class="txt" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="lcsmac/treino-backup" value="${esc(typedRepo != null ? typedRepo : (c.owner ? c.owner + '/' + c.repo : ''))}">` +
    `<label class="lbl" for="cTok">Token de acesso</label><input id="cTok" class="txt" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${c.token ? 'Token salvo (cole outro para trocar)' : 'github_pat_…'}" value="${esc(msg && msg.bad ? typedTok : '')}">` +
    `<button class="item" data-act="cloudSave">Salvar e testar</button>` +
    (on ? `<button class="item" data-act="cloudOff">Desligar backup automático<small>Apaga o token deste aparelho. Os backups no GitHub continuam lá.</small></button>` : ''));
}
async function cloudSave() {
  const r = cloud.parseRepo($('cRepo').value), tokIn = $('cTok').value.trim(), old = meta.cloud || {};
  const token = tokIn || old.token;
  if (!r) return cloudSheet({ bad: true, text: `Não entendi o repositório "${$('cRepo').value}". Escreva no formato dono/nome, por exemplo lcsmac/treino-backup, ou cole o endereço do repositório.` });
  if (!token) return cloudSheet({ bad: true, text: 'Cole o token de acesso.' });
  cloudSheet({ text: 'Testando…' });
  // Antes de enviar, junta o que já estiver no GitHub (aparelho novo ou reinstalado): nunca sobrescreve um backup com menos dados.
  const got = await cloud.pull({ ...r, token });
  if (!got.ok) return cloudSheet({ bad: true, text: got.error });
  let merged = null;
  if (got.text) { merged = await mergeBackup(got.text); if (merged.error) return cloudSheet({ bad: true, text: 'O arquivo no GitHub não é um backup deste app: ' + merged.error }); }
  await setMeta('cloud', { ...r, token, on: true, lastFp: null, lastError: null, lastAt: old.owner === r.owner && old.repo === r.repo ? old.lastAt : null, lastCount: old.lastCount });
  const res = await cloudPush(true);
  const joined = merged ? ` O backup que já estava lá foi juntado a este aparelho (${merged.added} registros novos).` : '';
  cloudSheet(res && res.ok ? { text: 'Pronto: backup enviado. A partir de agora o envio é automático.' + joined } : { bad: true, text: (res && res.error) || 'Não foi possível enviar.' });
  goResume(); render();
}
async function cloudRestore() {
  const c = cloudCfg(); if (!c) return;
  cloudSheet({ text: 'Baixando…' });
  const r = await cloud.pull(c);
  if (!r.ok) return cloudSheet({ bad: true, text: r.error });
  if (!r.text) return cloudSheet({ bad: true, text: 'Ainda não há backup nesse repositório.' });
  await restoreText(r.text);
}
async function restoreFile(file) { return restoreText(await file.text()); }
async function mergeBackup(text) {
  let obj; try { obj = JSON.parse(text); } catch { obj = null; }
  const err = L.validateBackup(obj);
  if (err) return { error: err };
  const m = L.mergeLogs(logs, obj.logs);
  logs = m.logs; await store.putMany('logs', Object.entries(logs));
  const sts = (obj.states || []).filter(s => !states[s.key]);
  for (const s of sts) { const { key, ...v } = s; states[key] = v; }
  await store.putMany('states', Object.entries(states));
  if (Array.isArray(obj.gyms)) {
    const mine = gyms(), add = obj.gyms.filter(g => g && g.id && g.name && !mine.some(x => x.id === g.id));
    if (add.length) await setMeta('gyms', [...mine, ...add]);
  }
  if (!meta.position && obj.position) await setMeta('position', obj.position);
  return m;
}
function goResume() {
  const t = L.resumeTarget(P, logs, states, meta.position);
  if (t.step) { view.week = t.week; view.type = t.type; view.lineId = t.step.lineId; view.set = t.step.set; }
}
async function restoreText(text) {
  const m = await mergeBackup(text);
  if (m.error) { sheet(`<h2>Restaurar backup</h2><div class="msg bad">${esc(m.error)} Nada foi alterado.</div>`); return; }
  scheduleCloud();
  sheet(`<h2>Backup restaurado</h2><div class="msg">${m.added} registros novos, ${m.updated} atualizados, ${m.ignored} já estavam iguais ou mais recentes.</div>`);
  goResume(); render();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, line = view && lineOf && wo() ? lineOf() : null;
  switch (a) {
    case 'register': register(); break;
    case 'prev': move(-1); break;
    case 'next': move(1); break;
    case 'set': view.set = Number(el.dataset.set); render(); break;
    case 'swap': {
      const line = lineOf(), k = L.stateKey(P.id, line.id), o = (stOf(line).opt + 1) % line.options.length;
      states[k] = { ...(states[k] || { optionalOn: false }), opt: o }; persistState(line); render(); break;
    }
    case 'unmark': unmark(); break;
    case 'mobTick': mobTick(el.dataset.id); break;
    case 'mobHow': openMob = openMob === el.dataset.id ? null : el.dataset.id; render(); break;
    case 'mobStart': { openMob = null; const w = wo(), s = L.nextPending(w, logs, states, P.id, null) || L.sequence(w, states, P.id)[0]; view.lineId = s.lineId; view.set = s.set; render(); scrollTo(0, 0); break; }
    case 'mobEnd': toast(mobDone(STR).length ? 'Alongamento concluído. Bom descanso!' : 'Treino concluído!'); break;
    case 'undo': { const u = undo; $('toast').classList.remove('show'); undo = null; u && u(); break; }
    case 'menu': menuSheet(); break;
    case 'toggle': if (el.dataset.k === 'warm') openWarm = !openWarm; else if (el.dataset.k === 'how') openHow = !openHow; else openNotes = !openNotes; render(); break;
    case 'changes': sheet(`<h2>Sobre o plano atual</h2><ul class="topics">${P.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>`); break;
    case 'general': generalSheet(); break;
    case 'gyms': gymsSheet(); break;
    case 'gymSave': {
      const inp = document.querySelector(`[data-gym="${CSS.escape(el.dataset.id)}"]`), name = inp.value.trim();
      if (!name) { toast('Informe o nome.'); break; }
      saveGyms(gyms().map(g => g.id === el.dataset.id ? { ...g, name } : g)).then(() => { gymsSheet(); render(); toast('Nome salvo.'); }); break;
    }
    case 'gymAdd': {
      const name = $('newGym').value.trim();
      if (!name) { toast('Informe o nome.'); break; }
      const id = 'g' + Date.now().toString(36);
      saveGyms([...gyms(), { id, name }], id).then(() => { gymsSheet(); render(); toast('Academia adicionada e selecionada.'); }); break;
    }
    case 'closeSheet': $('sheet').close(); break;
    case 'moveToday': moveToday(el.dataset.to); break;
    case 'hideInstall': setMeta('hideInstall', true); render(); break;
    case 'backup': backup(); break;
    case 'cloud': $('sheet').innerHTML = ''; cloudSheet(); break;
    case 'cloudSave': cloudSave(); break;
    case 'cloudNow': cloudSheet({ text: 'Enviando…' }); cloudPush(true).then(r => { cloudSheet(r && r.ok ? { text: 'Backup enviado.' } : { bad: true, text: (r && r.error) || 'Não foi possível enviar.' }); render(); }); break;
    case 'cloudRestore': cloudRestore(); break;
    case 'cloudOff': { const c = meta.cloud || {}; setMeta('cloud', { owner: c.owner, repo: c.repo, on: false }).then(() => { cloudSheet({ text: 'Backup automático desligado.' }); render(); }); break; }
    case 'restore': $('file').value = ''; $('file').click(); break;
    case 'csv': deliver(`treino-registros-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv', L.toCsv(logs, gyms())); break;
    case 'current': { const t = L.resumeTarget(P, logs, states, meta.position); if (t.step) go(t.week, t.type, t.step.lineId, t.step.set); break; }
    case 'copy': { const l = el.dataset.load; if (l !== '') { const f = $('load'); f.value = L.fmtNum(Number(l)); f.classList.remove('sug'); saveDraft(); } break; }
    case 'adj': {
      const f = $('load'), base = L.parseNum(f.value) ?? L.parseNum(f.dataset.sug) ?? 0, d = Number(el.dataset.d);
      f.value = L.fmtNum(Math.max(0, Math.round((base + d) * 100) / 100)); f.classList.remove('sug'); saveDraft(); break;
    }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'selWeek') go(Number(t.value), view.type);
  else if (t.id === 'selType') go(view.week, t.value);
  else if (t.id === 'selLine') goLine(t.value);
  else if (t.id === 'selGym') { if (t.value === '__manage') { render(); gymsSheet(); } else { const from = curGym(); setMeta('gym', t.value).then(() => { render(); offerMoveToday(from, t.value); }); } }
  else if (t.id === 'file' && t.files[0]) restoreFile(t.files[0]);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'load' || t.id === 'val') {
    if (t.id === 'load') t.classList.remove('sug');
    t.parentElement.classList.remove('err'); saveDraft();
  }
});
document.addEventListener('focusin', e => { if (e.target.id === 'load' && e.target.classList.contains('sug')) e.target.select(); });

init().catch(err => { document.body.insertAdjacentHTML('afterbegin', `<div class="banner">Erro ao iniciar: ${esc(err.message)}</div>`); console.error(err); });

// Reforço contra o zoom por toque duplo no iOS (o zoom por pinça não é afetado).
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
  const t = Date.now();
  if (t - lastTouchEnd < 350 && !(e.target.closest && e.target.closest('input,select,textarea'))) e.preventDefault();
  lastTouchEnd = t;
}, { passive: false });

// A janela do menu/orientações só fecha pelo botão "Fechar" (tocar fora não fecha).
$('sheet').addEventListener('cancel', e => e.preventDefault());
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) e.stopPropagation(); });
