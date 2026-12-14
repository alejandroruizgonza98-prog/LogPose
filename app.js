/* Log Pose · la bitácora de la tripulación para torneos de One Piece Card Game. */
(function () {
  'use strict';
  var CFG = window.LP_CONFIG || {};
  var LEADERS = window.LP_LEADERS || [];
  var TABLES = ['players', 'events', 'matches', 'misplays', 'misplay_votes', 'awards', 'note_votes', 'badge_images'];
  var COLORS = [
    { id: 'red', name: 'Rojo', hex: '#c0392b' }, { id: 'green', name: 'Verde', hex: '#27894f' },
    { id: 'blue', name: 'Azul', hex: '#2463a8' }, { id: 'purple', name: 'Morado', hex: '#7b3fa6' },
    { id: 'black', name: 'Negro', hex: '#222' }, { id: 'yellow', name: 'Amarillo', hex: '#e0a800' },
  ];
  var STAGES = ['Top 256', 'Top 128', 'Top 64', 'Top 32', 'Top 16', 'Top 8', 'Top 4', 'Final'];
  var EMOJIS = ['🏴‍☠️', '⚓', '🗡️', '👒', '🍖', '🦈', '🐉', '🦁', '🦅', '🐙', '🍊', '🚬', '🎸', '🦌', '🤖', '💀', '🔥', '⚡', '👑', '🐍'];
  var PCOLORS = ['#c0392b', '#27894f', '#2463a8', '#7b3fa6', '#e0a800', '#d35400', '#16a085', '#8e44ad', '#2c3e50'];
  var MING = [
    { n: 1, t: 'Despiste' }, { n: 2, t: 'Minguito' }, { n: 3, t: 'Muy minguito' }, { n: 4, t: 'Minguitazo' }, { n: 5, t: 'Rey Minguito' },
  ];

  /* ---------- storage ---------- */
  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* lleno o bloqueado */ } }
  var S = read('lp.data', null) || {};
  TABLES.forEach(function (t) { if (!S[t] || typeof S[t] !== 'object') S[t] = {}; });
  var L = Object.assign({ crew: '', hash: '', me: '', ev: '', tab: 'home', scope: 'event', kit: {}, timerEnd: 0, pending: [] }, read('lp.local', {}));
  function save() { write('lp.data', S); write('lp.local', L); }

  var ONLINE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY);
  function synced() { return ONLINE && !!L.crew; }

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid(p) { var a = 'abcdefghijkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 12; i++) s += a[Math.floor(Math.random() * a.length)]; return p + '-' + s; }
  function list(t) { return Object.keys(S[t]).map(function (k) { return S[t][k]; }); }
  function byName(a, b) { return a.name.localeCompare(b.name, 'es'); }
  function players() { return list('players').sort(byName); }
  function events() { return list('events').sort(function (a, b) { return b.date.localeCompare(a.date); }); }
  function curEvent() { return S.events[L.ev] || events()[0] || null; }
  function me() { return S.players[L.me] || null; }
  function colorHex(id) { var c = COLORS.filter(function (x) { return x.id === id; })[0]; return c ? c.hex : '#999'; }
  // nombre oficial del líder por su código (los apodos de broma se quedan solo en el perfil)
  function realLeader(code, name) { var l = code && LEADERS.filter(function (x) { return x.code === code; })[0]; return l ? l.name : name; }
  function dots(cols) { return (cols || []).map(function (c) { return '<i class="dot" style="background:' + colorHex(c) + '"></i>'; }).join(''); }
  function berries(n) { return '฿ ' + n.toLocaleString('es-ES'); }
  function fmtDate(d) { try { return new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d; } }
  var EMB = window.LP_EMBLEMS || {};
  var EMB_IDS = Object.keys(EMB);
  // fondo: colores del líder (partido en dos si son dos) o el color del pirata
  function pbg(p) {
    var c = (p && p.leader_colors) || [];
    if (c.length >= 2) return 'linear-gradient(135deg,' + colorHex(c[0]) + ' 50%,' + colorHex(c[1]) + ' 50%)';
    if (c.length === 1) return colorHex(c[0]);
    return p ? p.color : '#999';
  }
  function emblemSvg(id) { var e = EMB[id]; return e ? '<svg viewBox="0 0 64 64" aria-hidden="true">' + e.d + '</svg>' : ''; }
  function face(p) {
    if (!p) return '❔';
    if (p.photo && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(p.photo)) return '<img src="' + p.photo + '" alt="">';
    if (/^em:/.test(p.emoji) && EMB[p.emoji.slice(3)]) return emblemSvg(p.emoji.slice(3));
    return esc(p.emoji);
  }
  function av(p, big) { return '<span class="av' + (big ? ' big' : '') + (p && p.photo ? ' photo' : '') + '" style="--pc:' + esc(pbg(p)) + '">' + face(p) + '</span>'; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function leaderLabel(code, name, cols) { return name ? dots(cols) + ' <b>' + esc(name) + '</b> <small class="muted">' + esc(code) + '</small>' : '<span class="muted">Sin líder</span>'; }
  function each(root, sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); }

  /* ---------- sync with Supabase ---------- */
  function sha256(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  function api(path, opts) {
    opts = opts || {};
    var h = { apikey: CFG.SUPABASE_KEY, Authorization: 'Bearer ' + CFG.SUPABASE_KEY, 'x-crew': L.crew, 'Content-Type': 'application/json' };
    if (L.adminPin) h['x-admin'] = L.adminPin;
    Object.assign(h, opts.headers || {});
    return fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/' + path, { method: opts.method || 'GET', headers: h, body: opts.body }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.status === 204 ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  function send(op) {
    if (op.kind === 'put') return api(op.table + '?on_conflict=id', { method: 'POST', body: JSON.stringify(op.row), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    return api(op.table + '?id=eq.' + encodeURIComponent(op.id), { method: 'DELETE' });
  }
  var flushing = false;
  function flush() {
    if (!synced() || flushing || !L.pending.length) return Promise.resolve();
    flushing = true;
    var op = L.pending[0];
    return send(op).then(function () { L.pending.shift(); save(); flushing = false; return flush(); })
      .catch(function (e) {
        flushing = false;
        // un 4xx que no es de red no se arreglará reintentando: se descarta para no bloquear la cola
        if (/^(400|401|403|409|422) /.test(e.message)) { L.pending.shift(); save(); toast('Un cambio no se pudo guardar: ' + e.message.slice(0, 60)); return flush(); }
        setSync('⚠️ Sin conexión: ' + L.pending.length + ' cambio(s) pendientes'); console.warn(e);
      });
  }
  function put(table, row) {
    row.crew = L.hash; row.updated_at = new Date().toISOString();
    S[table][row.id] = row; save();
    if (synced()) { L.pending.push({ kind: 'put', table: table, row: row }); save(); flush(); }
  }
  function del(table, id) {
    delete S[table][id];
    // los hijos se borran en cascada en la base de datos; aquí igual
    if (table === 'players' || table === 'events') {
      list('matches').forEach(function (m) { if (m.player_id === id || m.event_id === id) delete S.matches[m.id]; });
      list('misplays').forEach(function (m) { if (m.player_id === id) delete S.misplays[m.id]; });
    }
    if (table === 'players' || table === 'events') list('awards').forEach(function (a) { if (a.player_id === id || a.event_id === id) delete S.awards[a.id]; });
    if (table === 'matches' || table === 'players' || table === 'events') list('note_votes').forEach(function (v) { var m = S.matches[v.match_id]; if (v.match_id === id || v.voter_id === id || !m) delete S.note_votes[v.id]; });
    if (table === 'misplays' || table === 'players') list('misplay_votes').forEach(function (v) { if (v.misplay_id === id || v.voter_id === id) delete S.misplay_votes[v.id]; });
    save();
    if (synced()) { L.pending.push({ kind: 'del', table: table, id: id }); save(); flush(); }
  }
  function setSync(t) { var el = $('#sync'); if (el) el.textContent = t; L.syncText = t; }
  var pulling = false;
  function pull(quiet) {
    if (!synced() || pulling) return Promise.resolve();
    pulling = true;
    return flush().then(function () {
      return Promise.all(TABLES.map(function (t) { return api(t + '?select=*'); }));
    }).then(function (res) {
      pulling = false;
      if (L.pending.length) return; // no pisar cambios locales sin subir
      TABLES.forEach(function (t, i) { var o = {}; (res[i] || []).forEach(function (r) { o[r.id] = r; }); S[t] = o; });
      ensureDefaultEvent(); if (!L.autoDone) { L.autoDone = 1; autoSunday(); } save(); setSync('☁️ Sincronizado ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }));
      if (!document.querySelector('.sheet')) render();
    }).catch(function (e) { pulling = false; console.warn('pull', e); setSync('⚠️ No se pudo sincronizar'); if (!quiet) toast('No se pudo sincronizar: ' + e.message); });
  }
  function ensureDefaultEvent() {
    // el id lleva parte del hash: los id son únicos en toda la base de datos, no solo en la tripulación
    if (!list('events').length && CFG.DEFAULT_EVENT) put('events', Object.assign({}, CFG.DEFAULT_EVENT, { id: CFG.DEFAULT_EVENT.id + '-' + (L.hash ? L.hash.slice(0, 10) : 'local') }));
    if (!S.events[L.ev]) L.ev = (events()[0] || {}).id || '';
  }

  /* ---------- stats ---------- */
  function scopeMatches() {
    var ev = curEvent();
    return list('matches').filter(function (m) { return L.scope === 'all' || (ev && m.event_id === ev.id); });
  }
  function record(ms) {
    var r = { W: 0, L: 0, D: 0, n: ms.length };
    ms.forEach(function (m) { r[m.result]++; });
    r.wr = r.n ? Math.round(100 * r.W / r.n) : 0;
    return r;
  }
  function recStr(r) { return r.W + '-' + r.L + (r.D ? '-' + r.D : ''); }
  function byTime(a, b) { return (a.created_at || '').localeCompare(b.created_at || '') || a.round - b.round; }
  function streak(ms) {
    var best = 0, cur = 0;
    ms.slice().sort(byTime).forEach(function (m) { cur = m.result === 'W' ? cur + 1 : 0; best = Math.max(best, cur); });
    return best;
  }
  function bounty(pid, ms) {
    var mine = ms.filter(function (m) { return m.player_id === pid; });
    if (!mine.length) return 0;
    var r = record(mine), top = -1;
    mine.forEach(function (m) { top = Math.max(top, STAGES.indexOf(m.stage)); });
    var evs = {}; mine.forEach(function (m) { evs[m.event_id] = 1; });
    list('awards').forEach(function (a) { if (a.player_id === pid && evs[a.event_id]) top = Math.max(top, a.kind === 'win' ? STAGES.length - 1 : 0); });
    return 5e6 + r.W * 30e6 + r.D * 10e6 + (top >= 0 ? (top + 1) * 50e6 : 0) + streak(mine) * 5e6;
  }
  function title(b) {
    if (b >= 1e9) return 'Yonko'; if (b >= 6e8) return 'Comandante'; if (b >= 4e8) return 'Supernova';
    if (b >= 2e8) return 'Shichibukai'; if (b >= 1e8) return 'Capitán'; if (b > 0) return 'Grumete'; return 'Polizón';
  }
  function mingAvg(mid) {
    var vs = list('misplay_votes').filter(function (v) { return v.misplay_id === mid; });
    if (!vs.length) return { avg: 0, n: 0 };
    return { avg: vs.reduce(function (s, v) { return s + v.score; }, 0) / vs.length, n: vs.length };
  }
  function scopeMisplays() {
    var ev = curEvent();
    return list('misplays').filter(function (m) { return L.scope === 'all' || (ev && m.event_id === ev.id); });
  }
  function mingRanking() {
    var rows = {};
    scopeMisplays().forEach(function (m) {
      var a = mingAvg(m.id);
      var r = rows[m.player_id] = rows[m.player_id] || { pid: m.player_id, pts: 0, n: 0, worst: null, worstAvg: 0 };
      r.pts += a.avg; r.n++;
      if (a.avg > r.worstAvg) { r.worstAvg = a.avg; r.worst = m; }
    });
    return Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (r) { return S.players[r.pid]; }).sort(function (a, b) { return b.pts - a.pts || b.n - a.n; });
  }
  function perEvent(ms) { var o = {}; ms.forEach(function (m) { (o[m.event_id] = o[m.event_id] || []).push(m); }); return Object.keys(o).map(function (k) { return o[k]; }); }
  // fecha de una partida = fecha de su evento
  function mdate(m) { var e = S.events[m.event_id]; return e ? e.date : (m.created_at || '').slice(0, 10); }
  // nombre normalizado: sin tildes, sin mayúsculas y sin espacios de más ("Jóse  " = "jose")
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  // bye: victoria sin rival (no cuenta para rivales, cruces ni meta)
  function isBye(m) { return !m.opp_player_id && norm(m.opp_name) === 'bye'; }
  function okey(m) {
    if (isBye(m)) return '';
    if (m.opp_player_id) return m.opp_player_id;
    var n = norm(m.opp_name); if (!n) return '';
    // si el nombre escrito coincide con un jugador registrado, cuenta como él
    var p = players().filter(function (x) { return norm(x.name) === n; })[0];
    return p ? p.id : 'n:' + n;
  }
  // cómo se muestra un rival no registrado: la forma más escrita, con mayúscula inicial
  function oname(k) {
    if (!k) return '?';
    if (k.indexOf('n:') !== 0) { var p = S.players[k]; return p ? p.name : '?'; }
    var c = {};
    list('matches').forEach(function (m) { if (!m.opp_player_id && m.opp_name && 'n:' + norm(m.opp_name) === k) { var s = m.opp_name.trim().replace(/\s+/g, ' '); c[s] = (c[s] || 0) + 1; } });
    var best = Object.keys(c).sort(function (a, b) { return c[b] - c[a] || (/[\u00C0-\u017F]/.test(b) - /[\u00C0-\u017F]/.test(a)); })[0] || k.slice(2);
    return best.charAt(0).toUpperCase() + best.slice(1);
  }
  // rivales no registrados ya usados, para sugerirlos al escribir
  function knownOpps() { var o = {}; list('matches').forEach(function (m) { var k = okey(m); if (k.indexOf('n:') === 0) o[k] = 1; }); return Object.keys(o).map(oname).sort(); }
  function wins(ms) { return ms.filter(function (m) { return m.result === 'W'; }); }
  function leadersOf(ms) { var o = {}; ms.forEach(function (m) { var k = m.my_leader_code || m.my_leader_name; if (k) o[k] = 1; }); return Object.keys(o).length; }
  function vsCount(ms) { var o = {}; wins(ms).forEach(function (m) { var k = okey(m); if (k) o[k] = (o[k] || 0) + 1; }); return o; }
  function maxVal(o) { return Object.keys(o).reduce(function (mx, k) { return Math.max(mx, o[k]); }, 0); }
  // torneo de la tienda anterior a uno dado que tenga ganador
  function prevStoreWinner(evId) {
    var e = S.events[evId]; if (!e || !isStore(e)) return null;
    var prev = events().filter(function (x) { return isStore(x) && x.date < e.date && winnerOf(x.id); })[0];
    return prev ? winnerOf(prev.id) : null;
  }
  var BADGES = [
    { i: '⛵', n: 'Zarpamos', d: 'Registra tu primera partida', t: function (ms) { return ms.length > 0; } },
    { i: '🗡️', n: 'Primera sangre', d: 'Gana tu primera partida', t: function (ms) { return wins(ms).length >= 1; } },
    { i: '⚔️', n: 'Espadachín', d: '10 victorias', t: function (ms) { return wins(ms).length >= 10; } },
    { i: '🏴‍☠️', n: 'Supernova', d: '25 victorias', t: function (ms) { return wins(ms).length >= 25; } },
    { i: '👑', n: 'Yonko', d: '50 victorias', t: function (ms) { return wins(ms).length >= 50; } },
    { i: '🌟', n: 'Rey de los piratas', d: '100 victorias', t: function (ms) { return wins(ms).length >= 100; } },
    { i: '⚡', n: 'Racha Gomu Gomu', d: 'Gana 3 partidas seguidas', t: function (ms) { return streak(ms) >= 3; } },
    { i: '🔥', n: 'Imparable', d: 'Gana 6 partidas seguidas', t: function (ms) { return streak(ms) >= 6; } },
    { i: '🏆', n: 'Top cut', d: 'Entra en el top de un torneo', t: function (ms, pid) { return ms.some(function (m) { return !!m.stage; }) || list('awards').some(function (a) { return a.player_id === pid && (a.kind === 'top' || a.kind === 'win'); }); } },
    { i: '🏅', n: 'Campeón', d: 'Gana un torneo', t: function (ms, pid) { return list('awards').some(function (a) { return a.player_id === pid && a.kind === 'win'; }); } },
    { i: '💯', n: 'Invicto', d: 'Gana todas tus rondas de un torneo (mín. 3)', t: function (ms) { return perEvent(ms).some(function (e) { return e.length >= 3 && e.every(function (m) { return m.result === 'W'; }); }); } },
    { i: '🎭', n: 'Mil caras', d: 'Juega con 3 líderes distintos', t: function (ms) { return leadersOf(ms) >= 3; } },
    { i: '💋', n: 'Putero', d: 'Juega con 6 líderes distintos o más', hidden: true, t: function (ms) { return leadersOf(ms) >= 6; } },
    { i: '🎨', n: 'Paleta completa', d: 'Gana con líderes de 4 colores distintos', t: function (ms) { var s = {}; wins(ms).forEach(function (m) { (m.my_colors || []).forEach(function (c) { s[c] = 1; }); }); return Object.keys(s).length >= 4; } },
    { i: '🌈', n: 'Arcoíris', d: 'Gana a líderes de los seis colores', t: function (ms) { var s = {}; wins(ms).forEach(function (m) { (m.opp_colors || []).forEach(function (c) { s[c] = 1; }); }); return Object.keys(s).length >= 6; } },
    { i: '😈', n: 'Tu cliente favorito', d: 'Gana 5 veces a la misma persona', t: function (ms) { return maxVal(vsCount(ms)) >= 5; } },
    { i: '🦈', n: 'Depredador', d: 'Gana 10 veces a la misma persona', t: function (ms) { return maxVal(vsCount(ms)) >= 10; } },
    { i: '🗺️', n: 'Cazador de la tienda', d: 'Gana al menos una vez a 5 jugadores distintos', t: function (ms) { return Object.keys(vsCount(ms)).length >= 5; } },
    { i: '🩸', n: 'Venganza', d: 'Gana a alguien que te había ganado la vez anterior', t: function (ms) {
      var last = {}, ok = false;
      ms.slice().sort(function (a, b) { return (mdate(a) + a.round).localeCompare(mdate(b) + b.round); }).forEach(function (m) { var k = okey(m); if (!k) return; if (m.result === 'W' && last[k] === 'L') ok = true; last[k] = m.result; });
      return ok; } },
    { i: '🌊', n: 'Contra corriente', d: 'Gana 5 partidas habiendo perdido el dado', t: function (ms) { return wins(ms).filter(function (m) { return m.won_die === false; }).length >= 5; } },
    { i: '🎈', n: 'Remontada', d: 'Pierde la 1.ª ronda de un torneo y gana las 3 siguientes', t: function (ms) { return perEvent(ms).some(function (e) { e = e.filter(function (m) { return !m.stage; }).sort(function (a, b) { return a.round - b.round; }); return e.length >= 4 && e[0].result === 'L' && e[1].result === 'W' && e[2].result === 'W' && e[3].result === 'W'; }); } },
    { i: '🫠', n: 'Aquí no ha pasado nada', d: 'Márcate un 0-4, 1-4 o 0-5 en un torneo', hidden: true, t: function (ms) { return perEvent(ms).some(function (e) { var r = record(e.filter(function (m) { return !m.stage; })); return (r.W === 0 && (r.L === 4 || r.L === 5)) || (r.W === 1 && r.L === 4); }); } },
    { i: '👊', n: 'Ya no te veo por debajo de mí', d: 'Gana al que ganó el torneo de la semana anterior', hidden: true, t: function (ms) { return wins(ms).some(function (m) { var a = prevStoreWinner(m.event_id); return a && okey(m) && okey(m) === wkey(a); }); } },
    { i: '🐉', n: 'Kaidoneta is back?', d: 'Gana un torneo con un líder Kaido', hidden: true, t: function (ms, pid) { return list('awards').some(function (a) { return a.player_id === pid && a.kind === 'win' && norm(awardLeader(a).name).indexOf('kaido') >= 0; }); } },
    { i: '⛪', n: 'Fiel a la tienda', d: 'Juega 4 torneos', t: function (ms) { return perEvent(ms).length >= 4; } },
    { i: '🏯', n: 'Veterano de Lotus', d: 'Juega 15 torneos', t: function (ms) { return perEvent(ms).length >= 15; } },
    { i: '🥇', n: 'Rey del mes', d: 'Termina un mes con más victorias que nadie', t: function (ms, pid) { return monthKings().indexOf(pid) >= 0; } },
  ];

  // emblemas negativos: se ganan perdiendo
  function lostTo(ms, name) { return ms.filter(function (m) { return m.result === 'L' && norm(oname(okey(m))) === name; }).length; }
  var SHAME = [
    { i: '🥀', n: 'Víctima de Hiro', d: 'Has perdido contra Hiro', t: function (ms) { return lostTo(ms, 'hiro') > 0; }, c: function (ms) { return lostTo(ms, 'hiro'); } },
    { i: '🏜️', n: 'Secado por Sequera', d: 'Has perdido contra Sequera', t: function (ms) { return lostTo(ms, 'sequera') > 0; }, c: function (ms) { return lostTo(ms, 'sequera'); } },
  ];
  // «A llorar a la llorería»: en un torneo ya terminado registró menos rondas que el que más registró
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function cryEvents(pid) {
    var by = {}, td = today();
    list('matches').forEach(function (m) { var e = S.events[m.event_id]; if (!e || e.date >= td || !isStore(e)) return; var x = by[m.event_id] = by[m.event_id] || {}; x[m.player_id] = (x[m.player_id] || 0) + 1; });
    return Object.keys(by).filter(function (eid) {
      var x = by[eid], ids = Object.keys(x); if (ids.length < 2 || !x[pid]) return false;
      var mx = Math.max.apply(null, ids.map(function (k) { return x[k]; }));
      return x[pid] < mx;
    }).map(function (eid) { return S.events[eid]; });
  }
  SHAME.push({ img: 'lloreria.jpg', i: '😭', n: 'A llorar a la llorería', d: 'No registraste todas tus rondas de un torneo de la Lotus', t: function (ms, pid) { return cryEvents(pid).length > 0; }, c: function (ms, pid) { return cryEvents(pid).length; } });
  function shameOf(ms, pid) { return SHAME.filter(function (b) { return b.t(ms, pid); }); }
  function bkey(b) { return norm(b.n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function bimg(b) { var r = S.badge_images[(L.hash || 'local').slice(0, 10) + ':' + bkey(b)]; return r && /^data:image\/(jpeg|png|webp);base64,/.test(r.image) ? r.image : (b.img || ''); }
  function shameIcon(b, big) { var src = bimg(b); return src ? '<img class="shame-img' + (big ? ' big' : '') + '" src="' + src + '" alt="' + esc(b.n) + '">' : b.i; }
  function badgeIcon(b) { var src = bimg(b); return src ? '<img class="badge-img" src="' + src + '" alt="">' : b.i; }

  // ganadores de cada mes ya terminado (más victorias; empate → mejor %)
  function monthKings() {
    var cur = new Date().toISOString().slice(0, 7), byM = {};
    list('matches').forEach(function (m) { var mo = mdate(m).slice(0, 7); if (mo && mo < cur) (byM[mo] = byM[mo] || []).push(m); });
    return Object.keys(byM).map(function (mo) { var r = rankRows(byM[mo]); return r.length && r[0].r.W ? r[0].p.id : ''; });
  }
  function rankRows(ms) {
    return players().map(function (p) {
      var pm = ms.filter(function (m) { return m.player_id === p.id; });
      return { p: p, r: record(pm), ev: perEvent(pm).length, pts: 0, ms: pm };
    }).filter(function (x) { return x.r.n; }).map(function (x) { x.pts = x.r.W * 3 + x.r.D; return x; })
      .sort(function (a, b) { return b.r.W - a.r.W || b.r.wr - a.r.wr || a.r.L - b.r.L; });
  }
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function rkPeriod() {
    var now = new Date();
    L.rk = L.rk || { mode: 'month', y: now.getFullYear(), mo: now.getMonth() };
    return L.rk;
  }
  function rkMatches() {
    var k = rkPeriod(), pre = k.mode === 'month' ? k.y + '-' + ('0' + (k.mo + 1)).slice(-2) : k.mode === 'year' ? String(k.y) : '';
    return list('matches').filter(function (m) { return !pre || mdate(m).indexOf(pre) === 0; });
  }
  function rkLabel() { var k = rkPeriod(); return k.mode === 'month' ? MESES[k.mo] + ' ' + k.y : k.mode === 'year' ? 'año ' + k.y : 'siempre'; }
  // rivales contra los que más ha perdido un jugador
  function nemesis(pm) {
    var o = {};
    pm.forEach(function (m) { var k = okey(m); if (!k) return; var x = o[k] = o[k] || { k: k, W: 0, L: 0, D: 0, n: 0 }; x[m.result]++; x.n++; });
    return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.L - a.L || (a.W - a.L) - (b.W - b.L); });
  }
  function isStore(e) { return !!e && (e.kind === 'store' || e.city === 'War Lotus' || /^Torneo Lotus/.test(e.name)); }
  function winnerOf(evId) { return list('awards').filter(function (a) { return a.event_id === evId && a.kind === 'win'; })[0] || null; }
  function wkey(a) { return a.player_id && S.players[a.player_id] ? a.player_id : 'n:' + norm(a.winner_name); }
  function wname(a) { return a.player_id && S.players[a.player_id] ? S.players[a.player_id].name : (a.winner_name || '?'); }
  function inPeriod(date) { var k = rkPeriod(), pre = k.mode === 'month' ? k.y + '-' + ('0' + (k.mo + 1)).slice(-2) : k.mode === 'year' ? String(k.y) : ''; return !pre || (date || '').indexOf(pre) === 0; }
  // Palmarés: torneos ganados (los de la tienda aparte del resto)
  function trophyPage() {
    var evs = events().filter(function (e) { return inPeriod(e.date); });
    var store = evs.filter(isStore), other = evs.filter(function (e) { return !isStore(e); });
    function table(list2, title, empty) {
      var c = {};
      list2.forEach(function (e) { var a = winnerOf(e.id); if (!a) return; var k = wkey(a); var x = c[k] = c[k] || { k: k, a: a, n: 0, last: '' }; x.n++; if (e.date > x.last) x.last = e.date; });
      var rows = Object.keys(c).map(function (k) { return c[k]; }).sort(function (a, b) { return b.n - a.n || b.last.localeCompare(a.last); });
      if (!rows.length) return '<div class="sec"><h2>' + title + '</h2></div><p class="muted center small">' + empty + '</p>';
      return '<div class="sec"><h2>' + title + '</h2></div><div class="card"><table class="rk"><thead><tr><th>#</th><th>Jugador</th><th>🏆</th><th>Último</th></tr></thead><tbody>' + rows.map(function (x, i) {
        var p = S.players[x.k];
        return '<tr' + (p ? ' data-a="playerSheet" data-v="' + p.id + '"' : '') + '><td class="pos">' + (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1) + '</td><td>' + (p ? av(p) : '<span class="av">❔</span>') + ' <b>' + esc(wname(x.a)) + '</b>' + (p ? '' : ' <small>(invitado)</small>') + '</td><td><b>' + x.n + '</b></td><td><small>' + fmtDate(x.last) + '</small></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    var h = table(store, '🏯 Palmarés War Lotus', 'Sin ganadores apuntados en ' + rkLabel() + '.');
    h += '<button class="btn block" data-a="pastTournament">+ Añadir torneo pasado con su ganador</button>';
    // historial de torneos de la tienda
    if (store.length) h += '<div class="sec"><h2>Historial de la tienda</h2></div><div class="card">' + store.map(function (e) {
      var a = winnerOf(e.id), p = a && S.players[a.player_id];
      return '<button class="line" data-a="winner" data-v="' + e.id + '"><span class="big-emo">' + (a ? '🏆' : '⏳') + '</span><span class="grow"><b>' + esc(e.name) + '</b> <small class="muted">' + fmtDate(e.date) + '</small><br><small>' +
        (a ? (p ? av(p) + ' ' : '') + '<b>' + esc(wname(a)) + '</b>' + (a.leader_name ? ' · ' + dots(a.leader_colors) + ' ' + esc(a.leader_name) : '') : '<span class="muted">Sin ganador · toca para ponerlo</span>') + '</small></span>✏️</button>';
    }).join('') + '</div>';
    if (other.length) h += table(other, '🌍 Otros torneos (regionales, side events…)', '') +
      '<div class="card">' + other.map(function (e) { var a = winnerOf(e.id); return '<button class="line" data-a="winner" data-v="' + e.id + '"><span class="big-emo">' + (a ? '🏆' : '🏟️') + '</span><span class="grow"><b>' + esc(e.name) + '</b> <small class="muted">' + fmtDate(e.date) + '</small><br><small>' + (a ? '<b>' + esc(wname(a)) + '</b>' : '<span class="muted">Sin ganador del grupo</span>') + '</small></span>✏️</button>'; }).join('') + '</div>';
    return h;
  }
  function rankPage() {
    var k = rkPeriod();
    var h0 = '<div class="seg big rk-view"><button class="' + (L.rkView !== 't' ? 'on' : '') + '" data-a="rkView" data-v="m">⚔️ Partidas</button><button class="' + (L.rkView === 't' ? 'on' : '') + '" data-a="rkView" data-v="t">🏆 Torneos ganados</button></div>';
    var nav = '<div class="sec"><h2>' + (L.rkView === 't' ? 'Torneos ganados' : 'Ranking') + '</h2><div class="seg sm">' + ['month', 'year', 'all'].map(function (x) { return '<button class="' + (k.mode === x ? 'on' : '') + '" data-a="rkMode" data-v="' + x + '">' + { month: 'Mes', year: 'Año', all: 'Siempre' }[x] + '</button>'; }).join('') + '</div></div>' +
      (k.mode !== 'all' ? '<div class="rk-nav"><button class="chip" data-a="rkMove" data-v="-1">◀</button><b>' + rkLabel() + '</b><button class="chip" data-a="rkMove" data-v="1">▶</button></div>' : '');
    if (L.rkView === 't') return h0 + nav + trophyPage();
    return h0 + nav + matchRank();
  }
  function matchRank() {
    var k = rkPeriod(), ms = rkMatches(), rows = rankRows(ms);
    var h = '';
    if (false) h = '<div class="sec"><h2>Ranking</h2><div class="seg sm">' + ['month', 'year', 'all'].map(function (x) { return '<button class="' + (k.mode === x ? 'on' : '') + '" data-a="rkMode" data-v="' + x + '">' + { month: 'Mes', year: 'Año', all: 'Siempre' }[x] + '</button>'; }).join('') + '</div></div>';
    if (!rows.length) return h + '<p class="muted center">No hay partidas en ' + rkLabel() + '.</p>' + '<button class="btn primary block" data-a="newSunday">+ Torneo del domingo</button>';
    h += '<div class="card"><table class="rk"><thead><tr><th>#</th><th>Jugador</th><th>V</th><th>D</th><th>%</th><th>Torn.</th></tr></thead><tbody>' +
      rows.map(function (x, i) { return '<tr data-a="playerSheet" data-v="' + x.p.id + '"><td class="pos">' + (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1) + '</td><td>' + av(x.p) + ' <b>' + esc(x.p.name) + '</b></td><td><b>' + x.r.W + '</b></td><td>' + x.r.L + (x.r.D ? '<small>+' + x.r.D + 'E</small>' : '') + '</td><td>' + x.r.wr + '%</td><td>' + x.ev + '</td></tr>'; }).join('') +
      '</tbody></table><p class="small muted">Ordenado por victorias; a igualdad, mejor %. Toca un jugador para ver su ficha.</p></div>';
    // peores enfrentamientos
    var bad = rows.map(function (x) { var n = nemesis(x.ms).filter(function (r) { return r.L > 0; })[0]; return n ? { p: x.p, n: n } : null; }).filter(Boolean)
      .sort(function (a, b) { return b.n.L - a.n.L; });
    if (bad.length) h += '<div class="sec"><h2>Peores enfrentamientos</h2></div><div class="card">' + bad.map(function (x) {
      return '<div class="line">' + av(x.p) + '<span class="grow"><b>' + esc(x.p.name) + '</b> <small class="muted">sufre contra</small><br>' + (S.players[x.n.k] ? av(S.players[x.n.k]) + ' ' : '') + '<b>' + esc(oname(x.n.k)) + '</b></span><span class="rec bad">' + x.n.W + '-' + x.n.L + '</span></div>';
    }).join('') + '<p class="small muted">Para cada jugador, el rival contra el que más ha perdido en ' + rkLabel() + ' (sus victorias-derrotas contra él).</p></div>';
    // ranking de la llorería: torneos (del periodo) en los que registró menos rondas que el resto
    var cry = players().map(function (p) { return { p: p, ev: cryEvents(p.id).filter(function (e) { return inPeriod(e.date); }) }; }).filter(function (x) { return x.ev.length; }).sort(function (a, b) { return b.ev.length - a.ev.length; });
    h += '<div class="sec"><h2>😭 Ranking de la llorería</h2></div><div class="card cry"><img class="shame-img big" src="lloreria.jpg" alt="A llorar a la llorería">' +
      (cry.length ? cry.map(function (x, i) { return '<button class="line" data-a="playerSheet" data-v="' + x.p.id + '"><span class="pos">' + (i + 1) + '</span>' + av(x.p) + '<span class="grow"><b>' + esc(x.p.name) + '</b><br><small class="muted">' + x.ev.map(function (e) { return esc(e.name); }).join(', ') + '</small></span><span class="rec bad">' + x.ev.length + ' 😭</span></button>'; }).join('')
        : '<p class="small center muted">Nadie se ha dejado rondas sin apuntar en ' + rkLabel() + '. 👏</p>') +
      '<p class="small muted">Cuenta los torneos de la War Lotus ya terminados en los que alguien registró menos rondas que el que más registró.</p></div>';
    // rivalidades más jugadas entre jugadores de la tienda
    var pairs = {};
    ms.forEach(function (m) { if (!m.opp_player_id || !S.players[m.opp_player_id]) return; var a = m.player_id < m.opp_player_id ? m.player_id : m.opp_player_id, b = a === m.player_id ? m.opp_player_id : m.player_id, key = a + '|' + b; var x = pairs[key] = pairs[key] || { a: a, b: b, wa: 0, wb: 0, rows: {} }; var id = m.pair_id || m.id; if (x.rows[id]) return; x.rows[id] = 1; if (m.result === 'W') { if (m.player_id === a) x.wa++; else x.wb++; } else if (m.result === 'L') { if (m.player_id === a) x.wb++; else x.wa++; } });
    var pr = Object.keys(pairs).map(function (k) { return pairs[k]; }).sort(function (x, y) { return (y.wa + y.wb) - (x.wa + x.wb); }).slice(0, 6);
    if (pr.length) h += '<div class="sec"><h2>Rivalidades</h2></div><div class="card">' + pr.map(function (x) { var A = S.players[x.a], B = S.players[x.b]; return '<div class="line">' + av(A) + '<b>' + esc(A.name) + '</b><span class="grow center rec">' + x.wa + ' – ' + x.wb + '</span><b>' + esc(B.name) + '</b>' + av(B) + '</div>'; }).join('') + '</div>';
    // líderes jugados en el periodo
    var lead = {};
    ms.forEach(function (m) { var key = m.my_leader_code || m.my_leader_name; if (!key) return; var x = lead[key] = lead[key] || { name: realLeader(m.my_leader_code, m.my_leader_name), cols: m.my_colors, ms: [], who: {} }; x.ms.push(m); var p = S.players[m.player_id]; if (p) x.who[p.name] = 1; });
    var lr = Object.keys(lead).map(function (k) { return lead[k]; }).sort(function (a, b) { return b.ms.length - a.ms.length; });
    if (lr.length) h += '<div class="sec"><h2>Líderes jugados</h2></div><div class="card">' + lr.map(function (x) { var r = record(x.ms); return '<div class="line">' + dots(x.cols) + '<span class="grow"><b>' + esc(x.name) + '</b><br><small class="muted">' + esc(Object.keys(x.who).join(', ')) + '</small></span><span class="rec">' + recStr(r) + ' · ' + r.wr + '%</span></div>'; }).join('') + '</div>';
    h += '<details class="card"><summary><b>💰 Carteles de SE BUSCA</b></summary>' + bountyPage() + '</details>';
    return h;
  }

  /* ---------- UI shell ---------- */
  var TABS = [
    { id: 'home', i: '🧭', n: 'Inicio' }, { id: 'rounds', i: '📜', n: 'Rondas' }, { id: 'rank', i: '🏆', n: 'Ranking' },
    { id: 'ming', i: '🤡', n: 'Minguito' }, { id: 'notes', i: '💬', n: 'Comentarios' }, { id: 'mu', i: '⚔️', n: 'Cruces' }, { id: 'more', i: '⚓', n: 'Más' },
  ];
  function render() {
    var ev = curEvent();
    $('#top').innerHTML = '<div class="brand"><span class="logo">🧭</span><div><h1>Log Pose</h1><div class="sub">' + (ev ? esc(ev.name) + ' · ' + fmtDate(ev.date) : 'Sin evento') + '</div></div></div>' +
      '<button class="chip" data-a="pickEvent">Cambiar</button>';
    $('#tabs').innerHTML = TABS.map(function (t) { return '<button class="tab' + (L.tab === t.id ? ' on' : '') + '" data-a="tab" data-v="' + t.id + '"><span>' + t.i + '</span>' + t.n + '</button>'; }).join('');
    if (L.tab === 'bounty') L.tab = 'rank';
    if (L.tab === 'meta') L.tab = 'mu';
    var v = $('#view');
    if (!players().length && L.tab !== 'more') { v.innerHTML = welcome(); return; }
    v.innerHTML = ({ home: home, rounds: rounds, rank: rankPage, bounty: bountyPage, ming: mingPage, notes: notesPage, mu: function () { return matchups() + meta(); }, more: more })[L.tab]();
    if (L.tab === 'more') { tick(); if (L.syncText) setSync(L.syncText); }
    var tq = $('#turnq'); if (tq) tq.oninput = function () { L.turnQ = tq.value; save(); var pos = tq.selectionStart; render(); var n = $('#turnq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  }
  function scopeSwitch() {
    return '<div class="seg sm"><button class="' + (L.scope === 'event' ? 'on' : '') + '" data-a="scope" data-v="event">Este evento</button><button class="' + (L.scope === 'all' ? 'on' : '') + '" data-a="scope" data-v="all">Siempre</button></div>';
  }
  function welcome() {
    return '<div class="card poster center"><div class="big-ico">🏴‍☠️</div><h2>¡Bienvenido a bordo!</h2>' +
      '<p>Log Pose es la bitácora de tu tripulación para torneos de One Piece Card Game: rondas, recompensas, el meta y la Escala Minguito.</p>' +
      (ONLINE ? '<button class="btn primary block" data-a="crew">Crear o unirse a una tripulación</button><p class="small muted">o, para probar solo en este móvil</p>' : '') +
      '<button class="btn block" data-a="editPlayer">Añadir el primer pirata</button></div>';
  }

  /* ---------- pages ---------- */
  function home() {
    var ms = scopeMatches(), m = me();
    var h = '';
    if (!m) h += '<div class="card warn"><b>¿Quién eres?</b> Elige tu pirata para registrar rondas y votar minguitos.<div class="who">' +
      players().map(function (p) { return '<button class="pill" data-a="setMe" data-v="' + p.id + '">' + av(p) + esc(p.name) + '</button>'; }).join('') + '</div></div>';
    if (m) {
      var r = record(ms.filter(function (x) { return x.player_id === m.id; }));
      h += '<div class="card hero">' + av(m, true) + '<div class="grow"><div class="muted small">' + esc(m.name) + ' · ' + (L.scope === 'all' ? 'historial' : 'este evento') + '</div><div class="score">' + recStr(r) + '</div>' +
        '<div class="small">' + leaderLabel(m.leader_code, m.leader_name, m.leader_colors) + '</div></div></div>';
    }
    // torneos de esta semana (de ayer a dentro de 6 días): si hay más de uno, se eligen aquí
    var wk = weekEvents(), cur = curEvent();
    if (wk.length > 1) h += '<div class="sec"><h2>🗓️ Torneos de esta semana</h2></div><div class="week">' + wk.map(function (e) {
      var d = new Date(e.date + 'T12:00:00'), on = cur && cur.id === e.id;
      return '<button class="wk' + (on ? ' on' : '') + '" data-a="setEv" data-v="' + e.id + '"><small>' + ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()] + ' ' + d.getDate() + '</small><b>' + esc(e.name) + '</b>' + (on ? '<span>✔ apuntando aquí</span>' : '<span>tocar para elegir</span>') + '</button>';
    }).join('') + '</div>';
    else h += '<button class="btn block sunday" data-a="newSunday">🏯 Torneo del domingo</button>';
    h += '<div class="row2"><button class="btn primary block" data-a="logRound">📜 Registrar partida</button><button class="btn block ming" data-a="logMisplay">🤡 Apuntar minguito</button></div>';
    var crew = players().map(function (p) {
      var r = record(ms.filter(function (x) { return x.player_id === p.id; }));
      return '<button class="line" data-a="playerSheet" data-v="' + p.id + '">' + av(p) + '<span class="grow"><b>' + esc(p.name) + '</b><br><small>' + (p.leader_name ? dots(p.leader_colors) + ' ' + esc(p.leader_name) : '<span class="muted">sin líder</span>') + '</small></span><span class="rec">' + recStr(r) + '</span></button>';
    }).join('');
    h += '<div class="sec"><h2>La tripulación</h2>' + scopeSwitch() + '</div><div class="card">' + crew + '</div>';
    var last = ms.slice().sort(function (a, b) { return byTime(b, a); }).slice(0, 6);
    if (last.length) h += '<div class="sec"><h2>Últimas rondas</h2></div><div class="card">' + last.map(matchLine).join('') + '</div>';
    return h;
  }
  function matchLine(m) {
    var p = S.players[m.player_id];
    var res = { W: ['V', 'win'], L: ['D', 'loss'], D: ['E', 'draw'] }[m.result];
    return '<button class="line" data-a="logRound" data-v="' + m.id + '">' + av(p) + '<span class="grow"><b>' + esc(p ? p.name : '?') + '</b> <small class="muted">' + (m.stage ? esc(m.stage) : 'R' + m.round) + (m.went_first === true ? ' · 1.º' : m.went_first === false ? ' · 2.º' : '') + '</small><br><small>vs ' + (isBye(m) ? '🎟️ Bye' :
      (m.opp_leader_name ? dots(m.opp_colors) + ' ' + esc(m.opp_leader_name) : '?') +  (m.opp_name ? ' <span class="muted">(' + esc(m.opp_name) + ')</span>' : '')) + '</small></span><span class="res ' + res[1] + '">' + res[0] + '</span></button>';
  }
  function rounds() {
    var ms = scopeMatches().sort(function (a, b) { return byTime(b, a); });
    var h = '<div class="sec"><h2>Rondas</h2>' + scopeSwitch() + '</div><button class="btn primary block" data-a="logRound">+ Registrar ronda</button>';
    if (!ms.length) return h + '<p class="muted center">Aún no hay rondas. ¡A zarpar!</p>';
    players().forEach(function (p) {
      var pm = ms.filter(function (m) { return m.player_id === p.id; });
      if (!pm.length) return;
      h += '<div class="card"><div class="cardhead">' + av(p) + '<b class="grow">' + esc(p.name) + '</b><span class="rec">' + recStr(record(pm)) + '</span></div>' + pm.map(matchLine).join('') + '</div>';
    });
    return h;
  }
  function bountyPage() {
    var ms = scopeMatches();
    var rows = players().map(function (p) { return { p: p, b: bounty(p.id, ms), r: record(ms.filter(function (m) { return m.player_id === p.id; })) }; })
      .sort(function (a, b) { return b.b - a.b || b.r.wr - a.r.wr; });
    var h = '<div class="sec"><h2>Tablón de recompensas</h2>' + scopeSwitch() + '</div><div class="posters">';
    h += rows.map(function (x, i) {
      var pm = ms.filter(function (m) { return m.player_id === x.p.id; });
      var got = BADGES.filter(function (b) { return b.t(pm, x.p.id); }).map(function (b) { return bimg(b) ? Object.assign({}, b, { img: bimg(b) }) : b; }).concat(shameOf(pm, x.p.id)).map(function (b) { return shameIcon(b); }).join(' ');
      return '<button class="wanted' + (i === 0 && x.b ? ' first' : '') + '" data-a="playerSheet" data-v="' + x.p.id + '"><div class="w-title">SE BUSCA</div><div class="w-photo' + (x.p.photo ? ' photo' : '') + '" style="--pc:' + esc(pbg(x.p)) + '">' + face(x.p) + '</div>' +
        '<div class="w-sub">VIVO O MUERTO</div><div class="w-name">' + esc(x.p.name) + '</div><div class="w-bounty">' + berries(x.b) + '</div><div class="w-meta">' + title(x.b) + ' · ' + recStr(x.r) + '</div>' + (got ? '<div class="w-badges">' + got + '</div>' : '') + '</button>';
    }).join('');
    h += '</div><details class="card"><summary><b>¿Cómo se calcula?</b></summary><p class="small">Victoria 30M · Empate 10M · 5M por cada victoria de tu mejor racha · Top cut: 50M por cada fase alcanzada · 5M por zarpar.</p>' +
      '<p class="small"><b>Insignias:</b> hay ' + BADGES.length + ' por desbloquear. Se desvelan cuando alguien las consigue 🤫</p></details>';
    return h;
  }
  function mingPage() {
    var rank = mingRanking(), mps = scopeMisplays().sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || ''); });
    var h = '<div class="sec"><h2>Escala Minguito</h2>' + scopeSwitch() + '</div>';
    h += '<button class="btn block ming" data-a="logMisplay">🤡 Apuntar un minguito</button>';
    var top = rank.filter(function (r) { return r.pts > 0; });
    if (top.length) {
      var king = S.players[top[0].pid];
      h += '<div class="card crown center"><div class="small">' + (L.scope === 'all' ? 'Minguito de la historia' : 'Minguito del torneo') + '</div><div class="big-ico">👑</div>' + av(king, true) + '<h2>' + esc(king.name) + '</h2><div>' + top[0].pts.toFixed(1) + ' puntos minguito · ' + top[0].n + ' misplay(s)</div>' +
        (top[0].worst ? '<p class="small"><i>Su obra maestra: «' + esc(top[0].worst.text) + '»</i></p>' : '') + '</div>';
    }
    if (rank.length) h += '<div class="card">' + rank.map(function (r, i) {
      var p = S.players[r.pid];
      return '<div class="line"><span class="pos">' + (i + 1) + '</span>' + av(p) + '<span class="grow"><b>' + esc(p.name) + '</b><br><small class="muted">' + r.n + ' misplay(s)</small></span><span class="rec">' + r.pts.toFixed(1) + ' 🤡</span></div>';
    }).join('') + '</div>';
    if (!mps.length) return h + '<p class="muted center">Nadie ha hecho el minguito todavía… de momento.</p>';
    h += '<div class="sec"><h2>Misplays · vota del 1 al 5</h2></div>';
    h += mps.map(function (m) {
      var p = S.players[m.player_id], a = mingAvg(m.id), my = L.me ? S.misplay_votes[m.id + ':' + L.me] : null, rep = S.players[m.reported_by];
      var ev = S.events[m.event_id];
      return '<div class="card mp"><div class="cardhead">' + av(p) + '<span class="grow"><b>' + esc(p ? p.name : '?') + '</b><br><small class="muted">' + (ev ? esc(ev.name) : '') + (m.round ? ' · R' + m.round : '') + (rep ? ' · lo apuntó ' + esc(rep.name) : '') + '</small></span>' +
        '<span class="mscore">' + (a.n ? a.avg.toFixed(1) + ' 🤡<br><small>' + a.n + ' voto(s)</small>' : '<small class="muted">sin votos</small>') + '</span></div>' +
        '<p class="mtext">«' + esc(m.text) + '»</p><div class="votes">' + MING.map(function (x) {
          return '<button class="vote' + (my && my.score === x.n ? ' on' : '') + '" data-a="vote" data-v="' + m.id + '" data-s="' + x.n + '"><b>' + x.n + '</b><small>' + x.t + '</small></button>';
        }).join('') + '</div><div class="right"><button class="link" data-a="logMisplay" data-v="' + m.id + '">Editar</button></div></div>';
    }).join('');
    return h;
  }
  // Comentarios: las notas de las rondas, con reacciones del grupo
  var REACT = ['👍', '😂', '🔥', '🤡', '💀'];
  function noteVotes(mid) { return list('note_votes').filter(function (v) { return v.match_id === mid; }); }
  function notesPage() {
    var all = list('matches').filter(function (m) { return (m.notes || '').trim(); });
    var ms = L.scope === 'all' ? all : all.filter(function (m) { var e = curEvent(); return e && m.event_id === e.id; });
    var sort = L.noteSort || 'new';
    ms.sort(sort === 'top' ? function (a, b) { return noteVotes(b.id).length - noteVotes(a.id).length || (b.created_at || '').localeCompare(a.created_at || ''); } : function (a, b) { return (b.created_at || '').localeCompare(a.created_at || ''); });
    var h = '<div class="sec"><h2>💬 Comentarios</h2>' + scopeSwitch() + '</div>' +
      '<div class="seg sm" style="margin-bottom:8px"><button class="' + (sort === 'new' ? 'on' : '') + '" data-a="noteSort" data-v="new">Recientes</button><button class="' + (sort === 'top' ? 'on' : '') + '" data-a="noteSort" data-v="top">Más votados</button></div>';
    if (!ms.length) return h + '<p class="muted center">Aún no hay comentarios' + (L.scope === 'all' ? '' : ' en este torneo') + '. Se escriben en las notas al registrar una partida.</p>';
    return h + ms.map(function (m) {
      var p = S.players[m.player_id], e = S.events[m.event_id], vs = noteVotes(m.id), mine = L.me ? S.note_votes[m.id + ':' + L.me] : null;
      var cnt = {}; vs.forEach(function (v) { cnt[v.emoji] = (cnt[v.emoji] || 0) + 1; });
      var res = { W: ['V', 'win'], L: ['D', 'loss'], D: ['E', 'draw'] }[m.result];
      return '<div class="card note"><div class="cardhead">' + av(p) + '<span class="grow"><b>' + esc(p ? p.name : '?') + '</b> <small class="muted">vs ' + esc(m.opp_player_id && S.players[m.opp_player_id] ? S.players[m.opp_player_id].name : (m.opp_name || m.opp_leader_name || '?')) + '</small><br><small class="muted">' + (e ? esc(e.name) : '') + (m.stage ? ' · ' + esc(m.stage) : m.round ? ' · R' + m.round : '') + '</small></span><span class="res ' + res[1] + '">' + res[0] + '</span></div>' +
        '<p class="mtext">' + esc(m.notes) + '</p><div class="reacts">' + REACT.map(function (r) { return '<button class="react' + (mine && mine.emoji === r ? ' on' : '') + '" data-a="noteVote" data-v="' + m.id + '" data-e="' + r + '">' + r + (cnt[r] ? ' <b>' + cnt[r] + '</b>' : '') + '</button>'; }).join('') + '</div></div>';
    }).join('');
  }
  function meta() {
    var ms = scopeMatches().filter(function (m) { return !isBye(m); });
    var h = '<div class="sec"><h2>Meta</h2>' + scopeSwitch() + '</div>';
    if (!ms.length) return h + '<p class="muted center">Registra rondas para ver el meta.</p>';
    var r = record(ms);
    var first = record(ms.filter(function (m) { return m.went_first === true; })), second = record(ms.filter(function (m) { return m.went_first === false; }));
    h += '<div class="stats"><div class="stat"><b>' + r.n + '</b><small>rondas</small></div><div class="stat"><b>' + r.wr + '%</b><small>victorias</small></div><div class="stat"><b>' + (first.n ? first.wr + '%' : '—') + '</b><small>yendo 1.º (' + first.n + ')</small></div><div class="stat"><b>' + (second.n ? second.wr + '%' : '—') + '</b><small>yendo 2.º (' + second.n + ')</small></div></div>';
    var opp = {};
    ms.forEach(function (m) { var k = m.opp_leader_code || m.opp_leader_name || '?'; (opp[k] = opp[k] || { name: m.opp_leader_name || 'Desconocido', code: m.opp_leader_code, cols: m.opp_colors, ms: [] }).ms.push(m); });
    var rows = Object.keys(opp).map(function (k) { return opp[k]; }).sort(function (a, b) { return b.ms.length - a.ms.length; });
    var max = rows[0].ms.length;
    h += '<div class="sec"><h2>Líderes rivales</h2></div><div class="card">' + rows.map(function (o) {
      var rr = record(o.ms);
      return '<div class="bar-row"><div class="grow">' + dots(o.cols) + ' <b>' + esc(o.name) + '</b> <small class="muted">' + esc(o.code || '') + '</small><div class="bar"><i style="width:' + Math.round(100 * o.ms.length / max) + '%"></i></div></div><div class="rec">' + o.ms.length + '× · ' + rr.wr + '%</div></div>';
    }).join('') + '<p class="small muted">% = victorias de la tripulación contra ese líder</p></div>';
    h += '<div class="sec"><h2>Por color rival</h2></div><div class="card colors">' + COLORS.map(function (c) {
      var cm = ms.filter(function (m) { return (m.opp_colors || []).indexOf(c.id) >= 0; }), cr = record(cm);
      return '<div class="colstat"><i class="dot lg" style="background:' + c.hex + '"></i><b>' + c.name + '</b><small>' + cm.length + ' rondas · ' + (cm.length ? cr.wr + '%' : '—') + '</small></div>';
    }).join('') + '</div>';
    var mine = {};
    ms.forEach(function (m) { var k = m.my_leader_code || m.my_leader_name; if (!k) return; (mine[k] = mine[k] || { name: realLeader(m.my_leader_code, m.my_leader_name), cols: m.my_colors, ms: [] }).ms.push(m); });
    var mrows = Object.keys(mine).map(function (k) { return mine[k]; }).sort(function (a, b) { return b.ms.length - a.ms.length; });
    if (mrows.length) h += '<div class="sec"><h2>Líderes de la tripulación</h2></div><div class="card">' + mrows.map(function (o) { var rr = record(o.ms); return '<div class="line">' + dots(o.cols) + '<span class="grow"><b>' + esc(o.name) + '</b></span><span class="rec">' + recStr(rr) + ' · ' + rr.wr + '%</span></div>'; }).join('') + '</div>';
    return h;
  }
  /* emparejamientos: mi líder contra cada líder rival, total y yendo 1.º / 2.º */
  function cell(ms) {
    if (!ms.length) return '<td class="mu-c empty">—</td>';
    var r = record(ms), hue = Math.round(r.wr * 1.2); // 0 % rojo → 100 % verde
    return '<td class="mu-c" style="--h:' + hue + '"><b>' + r.wr + '%</b><small>' + recStr(r) + '</small></td>';
  }
  function lkey(code, name) { return code || name || '?'; }
  function matchups() {
    var ms = scopeMatches().filter(function (m) { return !isBye(m); });
    var h = detailRef() + '<div class="sec"><h2>Vuestras rondas</h2>' + scopeSwitch() + '</div>';
    if (!ms.length) { var pm = me(); return h + '<p class="muted center">Aún no hay rondas registradas. Abajo tienes los cruces globales; los vuestros aparecerán al registrar rondas (con líder rival y turno).</p>' + globalRef(pm ? pm.leader_code : ''); }
    var mine = {};
    ms.forEach(function (m) { var k = lkey(m.my_leader_code, m.my_leader_name); if (!mine[k]) mine[k] = { k: k, name: realLeader(m.my_leader_code, m.my_leader_name) || 'Sin líder', code: m.my_leader_code, cols: m.my_colors, n: 0 }; mine[k].n++; });
    var mlist = Object.keys(mine).map(function (k) { return mine[k]; }).sort(function (a, b) { return b.n - a.n; });
    if (!L.muLeader || (L.muLeader !== '*' && !mine[L.muLeader])) L.muLeader = '*';
    h += '<div class="mu-pick"><button class="pill' + (L.muLeader === '*' ? ' on' : '') + '" data-a="muLeader" data-v="*">Toda la tripulación</button>' +
      mlist.map(function (l) { return '<button class="pill' + (L.muLeader === l.k ? ' on' : '') + '" data-a="muLeader" data-v="' + esc(l.k) + '">' + dots(l.cols) + ' ' + esc(l.name) + ' <small class="muted">' + l.n + '</small></button>'; }).join('') + '</div>';
    var sel = ms.filter(function (m) { return L.muLeader === '*' || lkey(m.my_leader_code, m.my_leader_name) === L.muLeader; });
    var opp = {};
    sel.forEach(function (m) { var k = lkey(m.opp_leader_code, m.opp_leader_name); (opp[k] = opp[k] || { name: m.opp_leader_name || 'Desconocido', code: m.opp_leader_code, cols: m.opp_colors, ms: [] }).ms.push(m); });
    var rows = Object.keys(opp).map(function (k) { return opp[k]; }).sort(function (a, b) { return b.ms.length - a.ms.length; });
    function first(x) { return x.filter(function (m) { return m.went_first === true; }); }
    function second(x) { return x.filter(function (m) { return m.went_first === false; }); }
    h += '<div class="card mu-wrap"><table class="mu"><thead><tr><th>Rival</th><th>Total</th><th>Yendo 1.º</th><th>Yendo 2.º</th></tr></thead><tbody>' +
      '<tr class="mu-all"><td><b>Todos</b><small>' + sel.length + ' rondas</small></td>' + cell(sel) + cell(first(sel)) + cell(second(sel)) + '</tr>' +
      rows.map(function (o) { return '<tr><td>' + dots(o.cols) + ' <b>' + esc(o.name) + '</b><small>' + esc(o.code || '') + ' · ' + o.ms.length + '×</small></td>' + cell(o.ms) + cell(first(o.ms)) + cell(second(o.ms)) + '</tr>'; }).join('') +
      '</tbody></table></div><p class="small muted center">% = victorias' + (L.muLeader === '*' ? ' de la tripulación' : ' con ese líder') + ' contra cada rival. Las rondas sin turno apuntado solo cuentan en Total.</p>';
    return h + globalRef(L.muLeader !== '*' && mine[L.muLeader] ? mine[L.muLeader].code : '');
  }
  // Referencia global (TCG Match Making): % del líder elegido contra cada líder top del formato
  function globalRef(hint) {
    var R = window.LP_REFERENCE;
    if (!R || !R.LEADERS) return '';
    return globalMatrix(hint);
  }
  function globalMatrix(hint) {
    var R = window.LP_REFERENCE;
    var idx = R.LEADERS.map(function (l) { return l.code; });
    if (idx.indexOf(L.refLeader) < 0) L.refLeader = idx.indexOf(hint) >= 0 ? hint : idx[0];
    var i = idx.indexOf(L.refLeader);
    var cols = function (code) { var l = LEADERS.filter(function (x) { return x.code === code; })[0]; return l ? l.colors : []; };
    var h = '<div class="sec"><h2>Meta global ' + esc(R.FORMAT) + '</h2></div><div class="card">' +
      '<div class="mu-pick">' + R.LEADERS.map(function (l) { return '<button class="pill' + (l.code === L.refLeader ? ' on' : '') + '" data-a="refLeader" data-v="' + l.code + '">' + dots(cols(l.code)) + ' ' + esc(l.name) + '</button>'; }).join('') + '</div>' +
      '<table class="mu"><thead><tr><th>Contra</th><th>% victorias</th></tr></thead><tbody>' +
      R.LEADERS.map(function (l, j) {
        var v = R.MATRIX[i][j];
        if (v == null) return '';
        return '<tr><td>' + dots(cols(l.code)) + ' <b>' + esc(l.name) + '</b><small>' + l.code + '</small></td><td class="mu-c" style="--h:' + Math.round(v * 1.2) + '"><b>' + v.toFixed(1).replace('.0', '') + '%</b></td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="small muted">Partidas ranked online de ' + esc(R.SOURCE) + ', ' + fmtDate(R.DATE) + ' (' + R.LEADERS[i].games.toLocaleString('es-ES') + ' partidas de ' + esc(R.LEADERS[i].name) + '). Solo los 8 líderes más jugados. <a href="' + esc(R.URL) + '" target="_blank" rel="noopener">Ver fuente</a></p></div>';
    return h + turnRef(hint);
  }
  // Fichas detalladas (cardkaizoku) para los líderes que usa la tripulación
  function detailRef() {
    var R = window.LP_REFERENCE;
    if (!R || !R.DETAIL) return '';
    var used = {};
    players().forEach(function (p) { if (p.leader_code && R.DETAIL[p.leader_code]) (used[p.leader_code] = used[p.leader_code] || []).push(p); });
    var codes = Object.keys(used);
    if (!codes.length) return '';
    var mine = me() && me().leader_code;
    codes.sort(function (a, b) { return (b === mine) - (a === mine); });
    var lc = function (code) { var l = LEADERS.filter(function (x) { return x.code === code; })[0]; return l ? l.colors : []; };
    function c(v, n, big) { var cls = v >= 55 ? 'good' : v <= 45 ? 'bad' : 'even'; return '<td class="' + cls + '"><b>' + v + '%</b><small>' + n.toLocaleString('es-ES') + '</small></td>'; }
    return codes.map(function (code) {
      var d = R.DETAIL[code];
      var who = used[code].map(function (p) { return av(p) + ' ' + esc(p.name); }).join(' · ');
      var fav = d.mu.filter(function (m) { return m[2] >= 55; }).length, unf = d.mu.filter(function (m) { return m[2] <= 45; }).length;
      return '<div class="sec"><h2>' + dots(lc(code)) + ' ' + esc(d.name) + ' · ficha</h2></div><div class="card"><div class="who-row">' + who + '</div>' +
        '<div class="stats three"><div class="stat"><b>' + d.first.toFixed(1) + '%</b><small>yendo 1.º</small></div><div class="stat"><b>' + d.second.toFixed(1) + '%</b><small>yendo 2.º</small></div><div class="stat"><b>' + d.games.toLocaleString('es-ES') + '</b><small>partidas</small></div></div>' +
        '<p class="small center"><span class="tag good">Favorables ' + fav + '</span> <span class="tag even">Igualados ' + (d.mu.length - fav - unf) + '</span> <span class="tag bad">Desfavorables ' + unf + '</span></p>' +
        '<table class="mu"><thead><tr><th>Rival</th><th>Total</th><th>1.º</th><th>2.º</th></tr></thead><tbody>' +
        d.mu.map(function (m) { return '<tr><td>' + dots(lc(m[0])) + ' <b>' + esc(m[1]) + '</b><small>' + esc(m[0] || '—') + '</small></td>' + c(m[2], m[3]) + c(m[4], m[5]) + c(m[6], m[7]) + '</tr>'; }).join('') +
        '</tbody></table><p class="small muted">% de victorias de ' + esc(d.name) + ' contra cada rival (debajo, nº de partidas). Verde ≥ 55 %, rojo ≤ 45 %. Datos de ' + esc(R.DETAIL_SOURCE) + ' del ' + fmtDate(d.date) + '. Con pocas partidas el % es orientativo.</p></div>';
    }).join('');
  }
  // Ir 1.º / 2.º para todos los líderes con datos
  function turnRef(hint) {
    var R = window.LP_REFERENCE;
    if (!R || !R.TURN) return '';
    var name = function (code) { var l = LEADERS.filter(function (x) { return x.code === code; })[0]; return l || { name: code, colors: [] }; };
    var q = (L.turnQ || '').toLowerCase();
    var rows = R.TURN.map(function (r) { var l = name(r[0]); return { code: r[0], name: l.name, cols: l.colors, f: r[1], fn: r[2], s: r[3], sn: r[4] }; })
      .filter(function (r) { return !q || (r.name + ' ' + r.code).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return (b.code === hint) - (a.code === hint) || (b.fn + b.sn) - (a.fn + a.sn); });
    function c(v, n) { return '<td class="mu-c" style="--h:' + Math.round(v * 1.2) + '"><b>' + v.toFixed(1).replace('.0', '') + '%</b><small>' + n.toLocaleString('es-ES') + '</small></td>'; }
    return '<div class="sec"><h2>Ir 1.º o 2.º · ' + R.TURN.length + ' líderes</h2></div><div class="card">' +
      '<input class="inp" id="turnq" placeholder="Busca un líder: Kaido, OP18…" value="' + esc(L.turnQ || '') + '" autocomplete="off">' +
      '<table class="mu"><thead><tr><th>Líder</th><th>Yendo 1.º</th><th>Yendo 2.º</th><th>Mejor</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var d = r.f - r.s, best = Math.abs(d) < 2 ? '≈' : d > 0 ? '1.º' : '2.º';
        return '<tr' + (r.code === hint ? ' class="mu-all"' : '') + '><td>' + dots(r.cols) + ' <b>' + esc(r.name) + '</b><small>' + r.code + '</small></td>' + c(r.f, r.fn) + c(r.s, r.sn) + '<td class="mu-best"><b>' + best + '</b><small>' + (d > 0 ? '+' : '') + d.toFixed(1) + '</small></td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="small muted">% de victorias yendo 1.º y 2.º (debajo, nº de partidas). Datos de ' + esc(R.TURN_SOURCE) + ' hasta ' + fmtDate(R.TURN_DATE) + '. Son partidas online, no de torneo. <a href="' + esc(R.TURN_URL) + '" target="_blank" rel="noopener">Ver fuente</a></p></div>';
  }
  function more() {
    var ev = curEvent();
    var h = '<div class="sec"><h2>Herramientas</h2></div><div class="tools">' +
      '<button class="tool" data-a="timer"><span>⏱️</span>Temporizador<small id="tmini"></small></button>' +
      '<button class="tool" data-a="dice"><span>🎲</span>¿Quién empieza?</button>' +
      '<button class="tool" data-a="kit"><span>🎒</span>Checklist</button>' +
      '<button class="tool" data-a="guide"><span>🌴</span>Guía Alicante</button></div>';
    h += '<div class="sec"><h2>Tripulación</h2></div><div class="card">' +
      (ONLINE ? (L.crew ? '<div class="line">☁️<span class="grow">Sincronizando con la tripulación<br><small class="muted" id="sync">…</small></span><button class="chip" data-a="crew">Código</button></div>' : '<div class="line">📴<span class="grow">Solo en este móvil</span><button class="chip" data-a="crew">Unirse</button></div>')
        : '<div class="line">📴<span class="grow">Modo local<br><small class="muted">Rellena config.js con tu Supabase para sincronizar</small></span></div>') +
      players().map(function (p) { return '<button class="line" data-a="editPlayer" data-v="' + p.id + '">' + av(p) + '<span class="grow"><b>' + esc(p.name) + '</b>' + (p.id === L.me ? ' <small class="tag">tú</small>' : '') + '<br><small>' + (p.leader_name ? dots(p.leader_colors) + ' ' + esc(p.leader_name) + ' <span class="muted">' + esc(p.leader_code) + '</span>' : '<span class="muted">sin líder</span>') + '</small></span>✏️</button>'; }).join('') +
      '<button class="btn block" data-a="editPlayer">+ Añadir pirata</button>' +
      (players().length ? '<button class="btn ghost block" data-a="whoAmI">Cambiar quién soy' + (me() ? ' (' + esc(me().name) + ')' : '') + '</button>' : '') + '</div>';
    h += '<div class="sec"><h2>Administración</h2></div><div class="card"><button class="line" data-a="admin"><span class="big-emo">🔐</span><span class="grow"><b>' + (L.isAdmin ? 'Modo administrador activo' : 'Modo administrador') + '</b><br><small class="muted">' + (L.isAdmin ? 'Puedes cambiar las imágenes de las insignias' : 'Solo con el PIN de administrador') + '</small></span></button>' +
      (L.isAdmin ? '<button class="line" data-a="badgeImgs"><span class="big-emo">🖼️</span><span class="grow"><b>Imágenes de insignias</b><br><small class="muted">Sube o quita la imagen de cualquier insignia (también las secretas)</small></span></button>' : '') + '</div>';
    h += '<div class="sec"><h2>Eventos</h2></div><div class="card"><button class="line" data-a="toggleAuto"><span class="big-emo">🏯</span><span class="grow"><b>Abrir en el torneo del domingo</b><br><small class="muted">Al abrir la app se elige solo el torneo del próximo domingo a las 17:00 (lo crea si no existe)</small></span><span class="switch' + (L.autoSunday === false ? '' : ' on') + '"></span></button></div><div class="card">' + events().map(function (e) { return '<button class="line" data-a="editEvent" data-v="' + e.id + '">🏯<span class="grow"><b>' + esc(e.name) + '</b>' + (ev && e.id === ev.id ? ' <small class="tag">activo</small>' : '') + '<br><small class="muted">' + fmtDate(e.date) + (e.city ? ' · ' + esc(e.city) : '') + '</small></span>✏️</button>'; }).join('') +
      '<button class="btn block" data-a="editEvent">+ Nuevo evento</button></div>';
    h += '<p class="small muted center">Log Pose · ' + LEADERS.length + ' líderes (hasta OP18)</p>';
    return h;
  }

  /* ---------- sheets ---------- */
  function sheet(html) {
    var wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = '<div class="sheet" role="dialog">' + html + '</div>';
    function close() { wrap.remove(); if (!document.querySelector('.sheet')) render(); }
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    wrap.close = close;
    $('#sheets').appendChild(wrap);
    each(wrap, '[data-close]', function (b) { b.onclick = close; });
    return wrap;
  }
  function head(t) { return '<div class="sheet-head"><h2>' + t + '</h2><button class="x" data-close aria-label="Cerrar">✕</button></div>'; }
  // Elegir un líder: busca por nombre o código
  function pickLeader(cb) {
    var w = sheet(head('Elegir líder') + '<input class="inp" id="lq" placeholder="Busca: Luffy, OP17, Kaido…" autocomplete="off"><div id="ll" class="leaders"></div>' +
      '<details class="small"><summary>¿No está? Escríbelo a mano</summary><input class="inp" id="lcustom" placeholder="Nombre del líder"><button class="btn block" id="lcok">Usar este</button></details>');
    function paint() {
      var q = $('#lq', w).value.toLowerCase().trim();
      var res = LEADERS.map(function (l, i) { return { l: l, i: i }; }).filter(function (x) { return !q || (x.l.name + ' ' + x.l.code).toLowerCase().indexOf(q) >= 0; }).reverse();
      $('#ll', w).innerHTML = res.slice(0, 80).map(function (x) { return '<button class="line" data-i="' + x.i + '">' + (dots(x.l.colors) || '<i class="dot" style="background:#bbb"></i>') + '<span class="grow"><b>' + esc(x.l.name) + '</b></span><small class="muted">' + x.l.code + '</small></button>'; }).join('') || '<p class="muted">Nada con eso.</p>';
      each($('#ll', w), '[data-i]', function (b) { b.onclick = function () { var l = LEADERS[+b.getAttribute('data-i')]; w.remove(); cb({ code: l.code, name: l.name, colors: l.colors.slice() }); }; });
    }
    $('#lq', w).oninput = paint; paint();
    $('#lcok', w).onclick = function () { var n = $('#lcustom', w).value.trim(); if (!n) return; w.remove(); cb({ code: '', name: n.slice(0, 40), colors: [] }); };
  }
  function leaderField(id) { return '<button type="button" class="leaderbtn" id="' + id + '"></button><div id="' + id + '-c"></div>'; }
  // ld = { code, name, colors }: se modifica en el sitio
  function bindLeader(w, id, ld) {
    var known = function () { return LEADERS.some(function (l) { return l.code && l.code === ld.code && l.colors.length; }); };
    function paint() {
      $('#' + id, w).innerHTML = ld.name ? leaderLabel(ld.code, ld.name, ld.colors) : '<span class="muted">Toca para elegir líder</span>';
      var box = $('#' + id + '-c', w);
      if (!ld.name || known()) { box.innerHTML = ''; return; }
      box.innerHTML = '<small class="muted">Colores de este líder:</small><div class="colpick">' + COLORS.map(function (c) { return '<button type="button" class="cp' + (ld.colors.indexOf(c.id) >= 0 ? ' on' : '') + '" data-c="' + c.id + '" style="--c:' + c.hex + '">' + c.name + '</button>'; }).join('') + '</div>';
      each(box, '.cp', function (b) {
        b.onclick = function () {
          var c = b.getAttribute('data-c'), i = ld.colors.indexOf(c);
          if (i >= 0) ld.colors.splice(i, 1); else if (ld.colors.length < 2) ld.colors.push(c); else { toast('Máximo 2 colores'); return; }
          paint();
        };
      });
    }
    $('#' + id, w).onclick = function () { pickLeader(function (l) { ld.code = l.code; ld.name = l.name; ld.colors.length = 0; Array.prototype.push.apply(ld.colors, l.colors); paint(); }); };
    paint();
    return paint;
  }
  function pills(sel, cur) { return players().map(function (p) { return '<button type="button" class="pill' + (p.id === cur ? ' on' : '') + '" data-v="' + p.id + '">' + av(p) + esc(p.name) + '</button>'; }).join(''); }
  function bindPills(w, sel, fn) { each(w, sel + ' .pill', function (b) { b.onclick = function () { each(w, sel + ' .pill', function (x) { x.classList.toggle('on', x === b); }); fn(b.getAttribute('data-v')); }; }); }

  // recorta la foto al centro, 192x192 en JPEG: cabe en la base de datos (≈10-20 KB)
  function shrink(file, cb) {
    var img = new Image(), r = new FileReader();
    r.onload = function () { img.src = r.result; };
    r.onerror = function () { cb(''); };
    img.onload = function () {
      var s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 192;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 192, 192);
      var q = 0.82, url = c.toDataURL('image/jpeg', q);
      while (url.length > 55000 && q > 0.3) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
      cb(url.length <= 60000 ? url : '');
    };
    img.onerror = function () { cb(''); };
    r.readAsDataURL(file);
  }

  var A = {};
  A.muLeader = function (v) { L.muLeader = v; save(); render(); };
  A.refLeader = function (v) { L.refLeader = v; save(); render(); };
  function weekEvents() {
    var a = new Date(); a.setDate(a.getDate() - 1); var b = new Date(); b.setDate(b.getDate() + 6);
    var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    var from = iso(a), to = iso(b);
    // en un mismo día, el semanal («Torneo Lotus…», 17:00) va después de los de la mañana
    return events().filter(function (e) { return e.date >= from && e.date <= to; })
      .sort(function (x, y) { return x.date.localeCompare(y.date) || (/^Torneo Lotus/.test(x.name) - /^Torneo Lotus/.test(y.name)); });
  }
  A.setEv = function (v) { L.ev = v; L.scope = 'event'; save(); render(); var e = S.events[v]; if (e) toast('Apuntando en ' + e.name); };
  A.admin = function () {
    if (L.isAdmin) { if (window.confirm('¿Salir del modo administrador en este móvil?')) { L.adminPin = ''; L.isAdmin = 0; save(); render(); } return; }
    if (!synced()) { toast('Primero únete a la tripulación online'); return; }
    var w = sheet(head('🔐 Modo administrador') + '<label>PIN</label><input class="inp" id="apin" type="password" autocomplete="off" autocapitalize="characters"><button class="btn primary block" data-ok>Entrar</button>');
    $('[data-ok]', w).onclick = function () {
      var pin = $('#apin', w).value.trim().toUpperCase(); if (!pin) return;
      var old = L.adminPin; L.adminPin = pin;
      api('rpc/is_crew_admin', { method: 'POST', body: '{}' }).then(function (ok) {
        if (ok === true) { L.isAdmin = 1; save(); w.close(); toast('🔐 Modo administrador activo'); }
        else { L.adminPin = old; toast('PIN incorrecto'); }
      }).catch(function () { L.adminPin = old; toast('No se pudo comprobar el PIN'); });
    };
  };
  A.badgeImgs = function () {
    if (!L.isAdmin) return;
    var all = BADGES.concat(SHAME);
    var w = sheet(head('🖼️ Imágenes de insignias') + '<p class="small muted" style="margin-top:0">Las ve todo el grupo. Solo se guardan en vuestra base de datos privada.</p><div class="card">' + all.map(function (b) {
      var k = bkey(b), has = !!S.badge_images[(L.hash || 'local').slice(0, 10) + ':' + k];
      return '<div class="line"><span class="badge-prev">' + (bimg(b) ? '<img class="badge-img" src="' + bimg(b) + '">' : b.i) + '</span><span class="grow"><b>' + esc(b.n) + '</b>' + (b.hidden ? ' <small class="tag">secreta</small>' : '') + '</span>' +
        '<button class="chip" data-up="' + k + '">📷</button>' + (has ? '<button class="chip" data-rm="' + k + '">✕</button>' : '') + '</div>';
    }).join('') + '</div><input type="file" accept="image/*" id="bif" class="vh">');
    var target = '';
    each(w, '[data-up]', function (b) { b.onclick = function () { target = b.getAttribute('data-up'); $('#bif', w).value = ''; $('#bif', w).click(); }; });
    each(w, '[data-rm]', function (b) { b.onclick = function () { del('badge_images', (L.hash || 'local').slice(0, 10) + ':' + b.getAttribute('data-rm')); w.remove(); A.badgeImgs(); }; });
    $('#bif', w).onchange = function () {
      var f = this.files && this.files[0]; if (!f || !target) return;
      shrink(f, function (url) {
        if (!url) { toast('No se pudo abrir esa imagen'); return; }
        put('badge_images', { id: (L.hash || 'local').slice(0, 10) + ':' + target, badge: target, image: url });
        w.remove(); A.badgeImgs(); toast('🖼️ Imagen guardada');
      });
    };
  };
  A.rkView = function (v) { L.rkView = v; save(); render(); };
  // ganador de un torneo: jugador del grupo o invitado, con su líder
  A.winner = function (evId) {
    var e = S.events[evId]; if (!e) return;
    var a = winnerOf(evId), pid = a ? (a.player_id || '') : '', ld = { code: a ? a.leader_code : '', name: a ? a.leader_name : '', colors: a ? (a.leader_colors || []).slice() : [] };
    var w = sheet(head('🏆 Ganador') + '<p class="small" style="margin-top:0"><b>' + esc(e.name) + '</b> · ' + fmtDate(e.date) + '</p>' +
      '<label>¿Quién ganó?</label><div class="who" id="wp">' + players().map(function (p) { return '<button type="button" class="pill' + (p.id === pid ? ' on' : '') + '" data-v="' + p.id + '">' + av(p) + esc(p.name) + '</button>'; }).join('') + '<button type="button" class="pill' + (a && !pid ? ' on' : '') + '" data-v="">Otro</button></div>' +
      '<input class="inp" id="wn" maxlength="40" placeholder="Nombre (si no es del grupo)" value="' + esc(a && !pid ? a.winner_name : '') + '"' + (pid || !a ? ' style="display:none"' : '') + '>' +
      '<label>Líder con el que ganó (opcional)</label>' + leaderField('wl') +
      '<label class="check"><input type="checkbox" id="wst"' + (isStore(e) ? ' checked' : '') + '> Torneo de la tienda (War Lotus)</label>' +
      '<div class="actions">' + (a ? '<button class="btn danger" data-del>Quitar ganador</button>' : '') + '<button class="btn primary grow" data-ok>Guardar</button></div>');
    each(w, '#wp .pill', function (b) { b.onclick = function () { pid = b.getAttribute('data-v'); each(w, '#wp .pill', function (x) { x.classList.toggle('on', x === b); }); $('#wn', w).style.display = pid ? 'none' : ''; if (pid && !ld.name) { var p = S.players[pid]; ld.code = p.leader_code; ld.name = p.leader_name; ld.colors.length = 0; Array.prototype.push.apply(ld.colors, p.leader_colors || []); paintL(); } }; });
    var paintL = bindLeader(w, 'wl', ld);
    $('[data-ok]', w).onclick = function () {
      var nm = $('#wn', w).value.trim();
      if (!pid && !nm) { toast('Elige quién ganó o escribe su nombre'); return; }
      var st = $('#wst', w).checked;
      if (st !== isStore(e)) put('events', Object.assign({}, e, { kind: st ? 'store' : 'other', city: st ? (e.city || 'War Lotus') : (e.city === 'War Lotus' ? '' : e.city) }));
      put('awards', { id: a ? a.id : 'aw-win-' + evId, player_id: pid || null, winner_name: pid ? '' : nm.slice(0, 40), event_id: evId, kind: 'win', text: '', leader_code: ld.code, leader_name: ld.name, leader_colors: ld.colors.slice(), created_at: a ? a.created_at : new Date().toISOString() });
      w.close(); toast('🏆 ' + (pid ? S.players[pid].name : nm) + ' gana ' + e.name);
    };
    var d = $('[data-del]', w); if (d) d.onclick = function () { if (window.confirm('¿Quitar el ganador de este torneo?')) { del('awards', a.id); w.close(); } };
  };
  // torneo antiguo de la tienda (sin partidas) con su ganador, para el historial
  A.pastTournament = function () {
    var w = sheet(head('Torneo pasado') + '<p class="small muted" style="margin-top:0">Para el historial: solo la fecha y quién ganó.</p>' +
      '<label>Fecha</label><input class="inp" type="date" id="pd" value="">' +
      '<label>Nombre (opcional)</label><input class="inp" id="pn" maxlength="60" placeholder="Torneo Lotus …">' +
      '<button class="btn primary block" data-ok>Siguiente: elegir ganador</button>');
    $('[data-ok]', w).onclick = function () {
      var d = $('#pd', w).value; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Pon la fecha'); return; }
      var dt = new Date(d + 'T12:00:00'), id = 'ev-lotus-' + d + '-' + (L.hash ? L.hash.slice(0, 6) : 'local');
      var name = $('#pn', w).value.trim() || 'Torneo Lotus ' + dt.getDate() + ' ' + MESES[dt.getMonth()].slice(0, 3) + ' ' + String(dt.getFullYear()).slice(2);
      if (!S.events[id]) put('events', { id: id, name: name.slice(0, 60), date: d, city: 'War Lotus', kind: 'store', rounds: 0, mins: 35 });
      w.remove(); A.winner(id);
    };
  };
  A.rkMode = function (v) { rkPeriod().mode = v; save(); render(); };
  A.rkMove = function (v) { var k = rkPeriod(); if (k.mode === 'year') k.y += +v; else { k.mo += +v; if (k.mo < 0) { k.mo = 11; k.y--; } if (k.mo > 11) { k.mo = 0; k.y++; } } save(); render(); };
  // crea (o abre) el torneo del domingo: hoy si es domingo, si no el último domingo
  function sundayDate() {
    var d = new Date(Date.now() - 6 * 3600e3 - 17 * 3600e3); // el torneo «de hoy» dura hasta las 23:00
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12);
    d.setDate(d.getDate() + (7 - d.getDay()) % 7);
    return d;
  }
  function sundayEvent(create) {
    var d = sundayDate(), iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var ex = events().filter(function (e) { return e.date === iso && /^Torneo Lotus/.test(e.name); })[0];
    if (ex || !create) return ex || null;
    var id = 'ev-lotus-' + iso + '-' + (L.hash ? L.hash.slice(0, 6) : 'local');
    put('events', { id: id, name: 'Torneo Lotus ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3), date: iso, city: 'War Lotus', kind: 'store', rounds: 0, mins: 35 });
    return S.events[id];
  }
  // con la opción activada, al abrir la app se elige solo el torneo del próximo domingo
  function autoSunday() {
    if (L.autoSunday === false || !players().length) return;
    var e = sundayEvent(true);
    if (e && L.ev !== e.id) { L.ev = e.id; L.scope = 'event'; save(); }
  }
  A.toggleAuto = function () { L.autoSunday = L.autoSunday === false; save(); if (L.autoSunday !== false) autoSunday(); render(); };
  A.newSunday = function () {
    var d = sundayDate();
    var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var ex = events().filter(function (e) { return e.date === iso && /^Torneo Lotus/.test(e.name); })[0];
    if (ex) { L.ev = ex.id; save(); render(); toast('Torneo del ' + fmtDate(iso) + ' activo'); return; }
    var id = 'ev-lotus-' + iso + '-' + (L.hash ? L.hash.slice(0, 6) : 'local');
    put('events', { id: id, name: 'Torneo Lotus ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3), date: iso, city: 'War Lotus', kind: 'store', rounds: 0, mins: 35 });
    L.ev = id; L.scope = 'event'; save(); render(); toast('🏯 Torneo del ' + fmtDate(iso) + ' creado');
  };
  A.tab = function (v) { L.tab = v; save(); render(); window.scrollTo(0, 0); };
  A.scope = function (v) { L.scope = v; save(); render(); };
  A.setMe = function (v) { L.me = v; save(); render(); };
  A.whoAmI = function () {
    var w = sheet(head('¿Quién eres?') + '<div class="who" id="wm">' + pills('#wm', L.me) + '</div>');
    bindPills(w, '#wm', function (v) { L.me = v; save(); w.close(); });
  };
  A.pickEvent = function () {
    var w = sheet(head('Evento activo') + '<div class="card">' + events().map(function (e) { return '<button class="line" data-v="' + e.id + '">🏯<span class="grow"><b>' + esc(e.name) + '</b><br><small class="muted">' + fmtDate(e.date) + '</small></span>' + (curEvent() && e.id === curEvent().id ? '✔️' : '') + '</button>'; }).join('') + '</div><button class="btn block" data-new>+ Nuevo evento</button>');
    each(w, '.line[data-v]', function (b) { b.onclick = function () { L.ev = b.getAttribute('data-v'); save(); w.close(); }; });
    $('[data-new]', w).onclick = function () { w.remove(); A.editEvent(); };
  };
  A.editPlayer = function (id) {
    var old = S.players[id];
    var p = old || { id: uid('p'), name: '', emoji: 'em:' + EMB_IDS[players().length % EMB_IDS.length], photo: '', color: PCOLORS[players().length % PCOLORS.length], leader_code: '', leader_name: '', leader_colors: [], deck: '' };
    var ld = { code: p.leader_code, name: p.leader_name, colors: (p.leader_colors || []).slice() }, emo = /^em:/.test(p.emoji) ? p.emoji : 'em:skull', col = p.color, photo = p.photo || '';
    var w = sheet(head(old ? 'Editar pirata' : 'Nuevo pirata') +
      '<label>Nombre</label><input class="inp" id="pn" maxlength="30" value="' + esc(p.name) + '" placeholder="Nombre o apodo">' +
      '<label>Foto</label><div class="photo-row"><span id="pprev"></span><button type="button" class="btn upl" id="pfb">📷 Subir foto</button><input type="file" accept="image/*" id="pf" class="vh"><button type="button" class="btn ghost" id="prm">Quitar</button></div>' +
      '<label>…o un emblema</label><div class="emojis">' + EMB_IDS.map(function (e) { return '<button type="button" class="em' + ('em:' + e === emo ? ' on' : '') + '" data-e="' + e + '" title="' + esc(EMB[e].n) + '">' + emblemSvg(e) + '</button>'; }).join('') + '</div>' +
      '<label>Color</label><div class="pcols">' + PCOLORS.map(function (c) { return '<button type="button" class="pc' + (c === col ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '"></button>'; }).join('') + '</div>' +
      '<label>Líder con el que juega</label>' + leaderField('pl') +
      '<label>Notas del mazo (opcional)</label><input class="inp" id="pd" maxlength="60" value="' + esc(p.deck) + '" placeholder="p. ej. versión aggro">' +
      '<div class="actions">' + (old ? '<button class="btn danger" data-del>Borrar</button>' : '') + '<button class="btn primary grow" data-ok>Guardar</button></div>');
    function prev() { $('#pprev', w).innerHTML = av({ emoji: emo, photo: photo, color: col, leader_colors: ld.colors }, true); $('#prm', w).style.display = photo ? '' : 'none'; }
    each(w, '.em', function (b) { b.onclick = function () { emo = 'em:' + b.getAttribute('data-e'); photo = ''; each(w, '.em', function (x) { x.classList.toggle('on', x === b); }); prev(); }; });
    each(w, '.pc', function (b) { b.onclick = function () { col = b.getAttribute('data-c'); each(w, '.pc', function (x) { x.classList.toggle('on', x === b); }); prev(); }; });
    $('#prm', w).onclick = function () { photo = ''; prev(); };
    $('#pfb', w).onclick = function () { $('#pf', w).value = ''; $('#pf', w).click(); };
    $('#pf', w).onchange = function () {
      var f = this.files && this.files[0]; if (!f) return;
      shrink(f, function (url) { if (!url) { toast('No se pudo abrir esa foto. Prueba con otra o con una captura de pantalla'); return; } photo = url; prev(); });
    };
    bindLeader(w, 'pl', ld);
    // el líder cambia el fondo del emblema: repinta la vista previa al volver del selector
    new MutationObserver(prev).observe($('#pl', w), { childList: true });
    prev();
    $('[data-ok]', w).onclick = function () {
      var n = $('#pn', w).value.trim();
      if (!n) { toast('Ponle un nombre'); return; }
      if (players().some(function (x) { return x.id !== p.id && x.name.toLowerCase() === n.toLowerCase(); })) { toast('Ya hay un pirata con ese nombre'); return; }
      put('players', { id: p.id, name: n.slice(0, 30), emoji: emo, photo: photo, color: col, leader_code: ld.code, leader_name: ld.name, leader_colors: ld.colors.slice(), deck: $('#pd', w).value.trim().slice(0, 60) });
      if (!old && !L.me) L.me = p.id;
      ensureDefaultEvent(); save(); w.close(); toast(old ? 'Guardado' : '¡' + n + ' se une a la tripulación!');
    };
    var d = $('[data-del]', w);
    if (d) d.onclick = function () { if (window.confirm('¿Borrar a ' + p.name + ' con todas sus rondas y minguitos?')) { del('players', p.id); if (L.me === p.id) L.me = ''; save(); w.close(); } };
  };
  A.editEvent = function (id) {
    var old = S.events[id];
    var e = old || { id: uid('ev'), name: '', date: new Date().toISOString().slice(0, 10), city: '', rounds: 0, mins: 35 };
    var w = sheet(head(old ? 'Editar evento' : 'Nuevo evento') +
      '<label>Nombre</label><input class="inp" id="en" maxlength="60" value="' + esc(e.name) + '" placeholder="Regional de…">' +
      '<div class="row2"><div><label>Fecha</label><input class="inp" type="date" id="ed" value="' + esc(e.date) + '"></div><div><label>Ciudad</label><input class="inp" id="ec" maxlength="40" value="' + esc(e.city) + '"></div></div>' +
      '<div class="row2"><div><label>Rondas suizas</label><input class="inp" type="number" min="0" max="20" id="er" value="' + e.rounds + '"></div><div><label>Minutos/ronda</label><input class="inp" type="number" min="5" max="120" id="em" value="' + e.mins + '"></div></div>' +
      (old ? '<button class="btn block" data-win>🏆 ' + (winnerOf(e.id) ? 'Cambiar ganador' : 'Poner ganador') + '</button>' : '') +
      '<div class="actions">' + (old ? '<button class="btn danger" data-del>Borrar</button>' : '') + '<button class="btn primary grow" data-ok>Guardar</button></div>');
    var wb = $('[data-win]', w); if (wb) wb.onclick = function () { w.remove(); A.winner(e.id); };
    $('[data-ok]', w).onclick = function () {
      var n = $('#en', w).value.trim(), d = $('#ed', w).value;
      if (!n || !/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Falta el nombre o la fecha'); return; }
      put('events', { id: e.id, kind: e.kind || 'other', name: n.slice(0, 60), date: d, city: $('#ec', w).value.trim().slice(0, 40), rounds: Math.max(0, Math.min(20, +$('#er', w).value || 0)), mins: Math.max(5, Math.min(120, +$('#em', w).value || 35)) });
      L.ev = e.id; save(); w.close();
    };
    var dl = $('[data-del]', w);
    if (dl) dl.onclick = function () { if (window.confirm('¿Borrar el evento con todas sus rondas?')) { del('events', e.id); L.ev = ''; ensureDefaultEvent(); save(); w.close(); } };
  };
  A.logRound = function (id) {
    if (!players().length) { A.editPlayer(); return; }
    var ev = curEvent();
    if (!ev) { A.editEvent(); return; }
    var m = S.matches[id];
    var pid = m ? m.player_id : (S.players[L.me] ? L.me : players()[0].id);
    function nextRound(p) { return 1 + list('matches').filter(function (x) { return x.player_id === p && x.event_id === ev.id && !x.stage; }).reduce(function (mx, x) { return Math.max(mx, x.round); }, 0); }
    // líder: el que ya usó en este torneo, o el de su perfil
    function fromPlayer(p) {
      var last = list('matches').filter(function (x) { return x.player_id === p && x.event_id === ev.id && (x.my_leader_code || x.my_leader_name); }).sort(byTime).pop();
      if (last) return { code: last.my_leader_code, name: last.my_leader_name, colors: (last.my_colors || []).slice() };
      p = S.players[p]; return { code: p.leader_code, name: p.leader_name, colors: (p.leader_colors || []).slice() };
    }
    var st = { pid: pid, res: m ? m.result : '', first: m ? m.went_first : null, opp: m ? (m.opp_player_id || '') : '', bye: !!(m && isBye(m)), die: m && m.won_die != null ? m.won_die : null };
    var my = m ? { code: m.my_leader_code, name: m.my_leader_name, colors: (m.my_colors || []).slice() } : fromPlayer(pid);
    var opp = { code: m ? m.opp_leader_code : '', name: m ? m.opp_leader_name : '', colors: ((m && m.opp_colors) || []).slice() };
    var w = sheet(head(m ? 'Editar ronda' : 'Registrar ronda') +
      '<label>Pirata</label><div class="who" id="rp">' + pills('#rp', pid) + '</div>' +
      '<div class="row2"><div><label>Ronda</label><input class="inp" type="number" min="0" max="20" id="rr" value="' + (m ? m.round : nextRound(pid)) + '"></div><div><label>Fase</label><select class="inp" id="rs"><option value="">Suizo</option>' + STAGES.map(function (s) { return '<option' + (m && s === m.stage ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div></div>' +
      '<label>Resultado</label><div class="seg big" id="rres"><button type="button" data-v="W" class="win">Victoria</button><button type="button" data-v="L" class="loss">Derrota</button><button type="button" data-v="D" class="draw">Empate</button></div>' +
      '<label>Dado</label><div class="seg" id="rdie"><button type="button" data-v="1">🎲 Gané el dado</button><button type="button" data-v="0">Perdí el dado</button><button type="button" data-v="">No sé</button></div>' +
      '<label>Turno</label><div class="seg" id="rf"><button type="button" data-v="1">Fui 1.º</button><button type="button" data-v="0">Fui 2.º</button><button type="button" data-v="">No sé</button></div>' +
      '<label>Rival</label><div class="who" id="rop">' + players().map(function (p) { return '<button type="button" class="pill' + (p.id === st.opp ? ' on' : '') + '" data-v="' + p.id + '">' + av(p) + esc(p.name) + '</button>'; }).join('') + '<button type="button" class="pill' + (!st.opp && !st.bye ? ' on' : '') + '" data-v="">Otro</button><button type="button" class="pill bye' + (st.bye ? ' on' : '') + '" data-v="__bye">🎟️ Bye</button></div>' +
      '<input class="inp" id="rn" maxlength="30" value="' + esc(m && !m.opp_player_id ? m.opp_name : '') + '" placeholder="Nombre del rival (si no es de la lista)" list="opp-names" autocomplete="off"' + (st.opp ? ' style="display:none"' : '') + '><datalist id="opp-names">' + knownOpps().map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>' +
      '<label>Líder rival</label>' + leaderField('ro') +
      '<label>Mi líder</label>' + leaderField('rm') +
      '<label>Notas</label><textarea class="inp" id="rt" maxlength="400" placeholder="Qué pasó, cartas clave…">' + esc(m ? m.notes : '') + '</textarea>' +
      '<div class="actions">' + (m ? '<button class="btn danger" data-del>Borrar</button>' : '') + '<button class="btn primary grow" data-ok>Guardar</button></div>');
    function paintSeg(sel, val) { each(w, sel + ' button', function (b) { b.classList.toggle('on', b.getAttribute('data-v') === val); }); }
    paintSeg('#rres', st.res); paintSeg('#rf', st.first === true ? '1' : st.first === false ? '0' : '');
    paintSeg('#rdie', st.die === true ? '1' : st.die === false ? '0' : '');
    each(w, '#rdie button', function (b) { b.onclick = function () { var v = b.getAttribute('data-v'); st.die = v === '1' ? true : v === '0' ? false : null; paintSeg('#rdie', v); }; });
    each(w, '#rres button', function (b) { b.onclick = function () { st.res = b.getAttribute('data-v'); paintSeg('#rres', st.res); }; });
    each(w, '#rf button', function (b) { b.onclick = function () { var v = b.getAttribute('data-v'); st.first = v === '1' ? true : v === '0' ? false : null; paintSeg('#rf', v); }; });
    var paintOpp = bindLeader(w, 'ro', opp);
    var paintMy = bindLeader(w, 'rm', my);
    each(w, '#rop .pill', function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-v');
        if (v && v === st.pid) { toast('No puedes jugar contra ti mismo 😅'); return; }
        st.bye = v === '__bye'; if (st.bye) v = '';
        st.opp = v; each(w, '#rop .pill', function (x) { x.classList.toggle('on', x === b); });
        $('#rn', w).style.display = v || st.bye ? 'none' : '';
        if (st.bye) { st.res = 'W'; paintSeg('#rres', 'W'); opp.code = ''; opp.name = ''; opp.colors.length = 0; paintOpp(); }
        if (v) { var f = fromPlayer(v); opp.code = f.code; opp.name = f.name; opp.colors.length = 0; Array.prototype.push.apply(opp.colors, f.colors); paintOpp(); }
      };
    });
    bindPills(w, '#rp', function (v) {
      st.pid = v;
      if (!m) { var f = fromPlayer(v); my.code = f.code; my.name = f.name; my.colors.length = 0; Array.prototype.push.apply(my.colors, f.colors); paintMy(); $('#rr', w).value = nextRound(v); }
    });
    $('[data-ok]', w).onclick = function () {
      if (st.bye) st.res = 'W';
      if (!st.res) { toast('Elige el resultado'); return; }
      if (st.opp === st.pid) { toast('El rival no puede ser el mismo jugador'); return; }
      var evId = m ? m.event_id : ev.id, rnd = Math.max(0, Math.min(20, +$('#rr', w).value || 0)), stage = $('#rs', w).value;
      var oppP = S.players[st.opp];
      // si el rival ya apuntó esta partida, se actualiza la suya en vez de duplicarla
      var dup = !m && oppP ? list('matches').filter(function (x) { return x.player_id === st.pid && x.event_id === evId && x.round === rnd && x.stage === stage && x.opp_player_id === st.opp; })[0] : null;
      var base = m || dup;
      var pair = (base && base.pair_id) || (oppP ? uid('pr') : '');
      var row = {
        id: base ? base.id : uid('m'), event_id: evId, player_id: st.pid, round: rnd, stage: stage,
        result: st.res, went_first: st.first, won_die: st.bye ? null : st.die, my_leader_code: my.code, my_leader_name: my.name, my_colors: my.colors.slice(),
        opp_leader_code: st.bye ? '' : opp.code, opp_leader_name: st.bye ? '' : opp.name, opp_colors: st.bye ? [] : opp.colors.slice(),
        opp_name: st.bye ? 'BYE' : oppP ? oppP.name : $('#rn', w).value.trim().slice(0, 30), opp_player_id: oppP ? oppP.id : null, pair_id: oppP ? pair : '',
        notes: $('#rt', w).value.trim().slice(0, 400), created_at: base ? base.created_at : new Date().toISOString(),
      };
      // si antes era contra otro jugador de la tienda, su copia ya no vale
      if (m && m.pair_id && m.opp_player_id && m.opp_player_id !== row.opp_player_id) list('matches').forEach(function (x) { if (x.pair_id === m.pair_id && x.id !== m.id) del('matches', x.id); });
      put('matches', row);
      if (oppP) {
        var me2 = S.players[st.pid];
        var mir = list('matches').filter(function (x) { return x.id !== row.id && x.player_id === oppP.id && (x.pair_id === pair || (x.event_id === evId && x.round === rnd && x.stage === stage && x.opp_player_id === st.pid)); })[0];
        put('matches', {
          id: mir ? mir.id : uid('m'), event_id: evId, player_id: oppP.id, round: rnd, stage: stage,
          result: { W: 'L', L: 'W', D: 'D' }[st.res], went_first: st.first == null ? null : !st.first, won_die: st.die == null ? null : !st.die,
          my_leader_code: opp.code, my_leader_name: opp.name, my_colors: opp.colors.slice(),
          opp_leader_code: my.code, opp_leader_name: my.name, opp_colors: my.colors.slice(),
          opp_name: me2 ? me2.name : '', opp_player_id: st.pid, pair_id: pair,
          notes: mir ? mir.notes : '', created_at: mir ? mir.created_at : row.created_at,
        });
      }
      w.close();
      toast(st.res === 'W' ? '¡Victoria! 🏴‍☠️' : st.res === 'L' ? 'Derrota… a por la siguiente ⚓' : 'Empate');
    };
    var dl = $('[data-del]', w);
    if (dl) dl.onclick = function () {
      if (!window.confirm(m.pair_id ? '¿Borrar esta partida? Se borra también de la ficha del rival.' : '¿Borrar esta ronda?')) return;
      if (m.pair_id) list('matches').forEach(function (x) { if (x.pair_id === m.pair_id && x.id !== m.id) del('matches', x.id); });
      del('matches', m.id); w.close();
    };
  };
  A.logMisplay = function (id) {
    if (!players().length) { A.editPlayer(); return; }
    var m = S.misplays[id], ev = curEvent();
    var pid = m ? m.player_id : '';
    var w = sheet(head(m ? 'Editar minguito' : 'Apuntar un minguito') +
      '<p class="small muted" style="margin-top:0">Se apunta el misplay y luego la tripulación vota del 1 al 5 lo minguito que fue. Gana (o pierde) quien más puntos acumule.</p>' +
      '<label>¿Quién hizo el minguito?</label><div class="who" id="mpp">' + pills('#mpp', pid) + '</div>' +
      '<label>¿Qué pasó?</label><textarea class="inp" id="mt" maxlength="400" placeholder="Se olvidó de atacar con el líder, puso el DON!! en el personaje equivocado…">' + esc(m ? m.text : '') + '</textarea>' +
      '<label>Ronda (opcional)</label><input class="inp" type="number" min="0" max="20" id="mr" value="' + (m && m.round ? m.round : '') + '">' +
      '<div class="actions">' + (m ? '<button class="btn danger" data-del>Borrar</button>' : '') + '<button class="btn ming grow" data-ok>Guardar</button></div>');
    bindPills(w, '#mpp', function (v) { pid = v; });
    $('[data-ok]', w).onclick = function () {
      var t = $('#mt', w).value.trim();
      if (!pid || !t) { toast('Falta quién y qué pasó'); return; }
      put('misplays', { id: m ? m.id : uid('mp'), player_id: pid, event_id: m ? m.event_id : (ev ? ev.id : null), round: Math.max(0, Math.min(20, +$('#mr', w).value || 0)), text: t.slice(0, 400), reported_by: m ? m.reported_by : (L.me || ''), created_at: m ? m.created_at : new Date().toISOString() });
      L.tab = 'ming'; save(); w.close(); toast('🤡 Apuntado. ¡A votar!');
    };
    var dl = $('[data-del]', w);
    if (dl) dl.onclick = function () { if (window.confirm('¿Borrar este minguito?')) { del('misplays', m.id); w.close(); } };
  };
  A.noteSort = function (v) { L.noteSort = v; save(); render(); };
  // una reacción por persona y comentario; tocar la misma la quita
  A.noteVote = function (mid, el) {
    if (!S.players[L.me]) { toast('Primero elige quién eres'); A.whoAmI(); return; }
    var e = el.getAttribute('data-e'), id = mid + ':' + L.me, cur = S.note_votes[id];
    if (cur && cur.emoji === e) del('note_votes', id); else put('note_votes', { id: id, match_id: mid, voter_id: L.me, emoji: e });
    render();
  };
  A.vote = function (mid, el) {
    if (!S.players[L.me]) { toast('Primero elige quién eres'); A.whoAmI(); return; }
    var mp = S.misplays[mid];
    if (mp && mp.player_id === L.me) { toast('No puedes votar tus propios minguitos 😏'); return; }
    put('misplay_votes', { id: mid + ':' + L.me, misplay_id: mid, voter_id: L.me, score: +el.getAttribute('data-s') });
    render();
  };
  function rivalsHtml(ms) {
    var n = nemesis(ms);
    if (!n.length) return '';
    var worst = n.filter(function (r) { return r.L > 0; }).slice(0, 3), best = n.slice().sort(function (a, b) { return b.W - a.W || a.L - b.L; }).filter(function (r) { return r.W > 0; }).slice(0, 3);
    var line = function (r, cls) { var p = S.players[r.k]; return '<div class="line">' + (p ? av(p) : '<span class="av">❔</span>') + '<span class="grow"><b>' + esc(oname(r.k)) + '</b><br><small class="muted">' + r.n + ' partida' + (r.n === 1 ? '' : 's') + '</small></span><span class="rec ' + cls + '">' + r.W + '-' + r.L + (r.D ? '-' + r.D : '') + '</span></div>'; };
    return (worst.length ? '<div class="sec"><h2>😖 Contra quién pierde más</h2></div><div class="card">' + worst.map(function (r) { return line(r, 'bad'); }).join('') + '</div>' : '') +
      (best.length ? '<div class="sec"><h2>😈 Sus víctimas</h2></div><div class="card">' + best.map(function (r) { return line(r, 'good'); }).join('') + '</div>' : '');
  }
  function leadersByEvent(ms) {
    var ev = perEvent(ms).map(function (e) { var last = e.slice().sort(byTime).pop(), x = S.events[last.event_id]; return { e: x, m: last, r: record(e) }; }).filter(function (x) { return x.e; })
      .sort(function (a, b) { return b.e.date.localeCompare(a.e.date); }).slice(0, 10);
    if (!ev.length) return '';
    return '<div class="sec"><h2>Torneos y líderes</h2></div><div class="card">' + ev.map(function (x) { return '<div class="line"><span class="grow"><b>' + esc(x.e.name) + '</b><br><small>' + (x.m.my_leader_name ? dots(x.m.my_colors) + ' ' + esc(x.m.my_leader_name) : '<span class="muted">sin líder</span>') + ' · <span class="muted">' + fmtDate(x.e.date) + '</span></small></span><span class="rec">' + recStr(x.r) + '</span></div>'; }).join('') + '</div>';
  }
  function shameHtml(ms, pid) {
    var got = shameOf(ms, pid);
    if (!got.length) return '';
    return '<div class="sec"><h2>💀 Emblemas de la vergüenza</h2></div><div class="badges">' + got.map(function (b) { var n = b.c(ms, pid); return '<div class="badge on shame' + (b.img ? ' wide' : '') + '"><span>' + shameIcon(b, true) + '</span><b>' + b.n + (n > 1 ? ' ×' + n : '') + '</b><small>' + b.d + (n > 1 ? ' ' + n + ' veces' : '') + '</small></div>'; }).join('') + '</div>';
  }
  // líder de un hito: el apuntado al poner el ganador o, si no, el que usó en sus partidas de ese torneo
  function awardLeader(a) {
    if (a.leader_name) return { code: a.leader_code, name: realLeader(a.leader_code, a.leader_name), colors: a.leader_colors || [] };
    var m = list('matches').filter(function (x) { return x.player_id === a.player_id && x.event_id === a.event_id && x.my_leader_name; }).sort(byTime).pop();
    return m ? { code: m.my_leader_code, name: realLeader(m.my_leader_code, m.my_leader_name), colors: m.my_colors || [] } : { name: '' };
  }
  // % de victorias con cada líder (y yendo 1.º / 2.º)
  function leaderStatsHtml(ms) {
    var o = {};
    ms.forEach(function (m) { var k = m.my_leader_code || m.my_leader_name; if (!k) return; (o[k] = o[k] || { name: realLeader(m.my_leader_code, m.my_leader_name), code: m.my_leader_code, cols: m.my_colors, ms: [] }).ms.push(m); });
    var rows = Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.ms.length - a.ms.length; });
    if (!rows.length) return '';
    var pc = function (r) { return r.n ? r.wr + '%' : '—'; };
    return '<div class="sec"><h2>🃏 Win rate por líder</h2></div><div class="card"><table class="mu"><thead><tr><th>Líder</th><th>Total</th><th>1.º</th><th>2.º</th></tr></thead><tbody>' + rows.map(function (x) {
      var r = record(x.ms), f = record(x.ms.filter(function (m) { return m.went_first === true; })), s = record(x.ms.filter(function (m) { return m.went_first === false; }));
      var cls = function (q) { return !q.n ? 'na' : q.wr >= 55 ? 'good' : q.wr <= 45 ? 'bad' : 'even'; };
      return '<tr><td>' + dots(x.cols) + ' <b>' + esc(x.name) + '</b><small>' + esc(x.code || '') + '</small></td><td class="' + cls(r) + '"><b>' + pc(r) + '</b><small>' + recStr(r) + '</small></td><td class="' + cls(f) + '"><b>' + pc(f) + '</b><small>' + (f.n ? recStr(f) : '') + '</small></td><td class="' + cls(s) + '"><b>' + pc(s) + '</b><small>' + (s.n ? recStr(s) : '') + '</small></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  // comentarios del jugador (notas de sus partidas) con sus reacciones
  function playerNotesHtml(ms) {
    var ns = ms.filter(function (m) { return (m.notes || '').trim(); }).sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || ''); });
    if (!ns.length) return '';
    return '<div class="sec"><h2>💬 Sus comentarios · ' + ns.length + '</h2></div>' + ns.slice(0, 15).map(function (m) {
      var e = S.events[m.event_id], vs = noteVotes(m.id), cnt = {};
      vs.forEach(function (v) { cnt[v.emoji] = (cnt[v.emoji] || 0) + 1; });
      var res = { W: ['V', 'win'], L: ['D', 'loss'], D: ['E', 'draw'] }[m.result];
      var vsName = m.opp_player_id && S.players[m.opp_player_id] ? S.players[m.opp_player_id].name : (m.opp_name || m.opp_leader_name || '?');
      return '<div class="card note"><div class="cardhead"><span class="grow"><small class="muted">vs <b>' + esc(vsName) + '</b> · ' + (e ? esc(e.name) : '') + (m.stage ? ' · ' + esc(m.stage) : m.round ? ' · R' + m.round : '') + '</small></span><span class="res ' + res[1] + '">' + res[0] + '</span></div><p class="mtext">' + esc(m.notes) + '</p>' +
        (vs.length ? '<div class="reacts">' + REACT.filter(function (r) { return cnt[r]; }).map(function (r) { return '<span class="react">' + r + ' <b>' + cnt[r] + '</b></span>'; }).join('') + '</div>' : '') + '</div>';
    }).join('') + (ns.length > 15 ? '<p class="small muted center">Y ' + (ns.length - 15) + ' más en la pestaña 💬 Comentarios.</p>' : '');
  }
  function awardsHtml(pid) {
    var aw = list('awards').filter(function (a) { return a.player_id === pid; }).sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || ''); });
    if (!aw.length) return '';
    aw.sort(function (a, b) { var ea = S.events[a.event_id], eb = S.events[b.event_id]; return ((eb && eb.date) || '').localeCompare((ea && ea.date) || ''); });
    return '<div class="sec"><h2>🏆 Hitos</h2></div><div class="card">' + aw.map(function (a) {
      var e = S.events[a.event_id], ld = awardLeader(a);
      var act = a.kind === 'win' && e ? 'data-a="winner" data-v="' + e.id + '"' : 'data-a="award" data-v="' + pid + '" data-id="' + a.id + '"';
      return '<button class="line" ' + act + '><span class="big-emo">' + (a.kind === 'win' ? '🏅' : '🏆') + '</span><span class="grow"><b>' + esc(a.text || (a.kind === 'win' ? 'Campeón' : 'Top cut')) + '</b><br><small class="muted">' + (e ? esc(e.name) + ' · ' + fmtDate(e.date) : '') + '</small></span>' +
        (ld.name ? '<span class="aw-leader"><span>' + dots(ld.colors) + ' <b>' + esc(ld.name) + '</b></span>' + (ld.code ? '<small>' + esc(ld.code) + '</small>' : '') + '</span>' : '<small class="muted">sin líder</small>') + '</button>';
    }).join('') + '</div>';
  }
  // marcar (o editar) un top / victoria de torneo
  A.award = function (pid, el) {
    var aid = el && el.getAttribute && el.getAttribute('data-id'), a = aid ? S.awards[aid] : null, p = S.players[pid];
    var kind = a ? a.kind : 'top', evId = a ? a.event_id : (curEvent() || {}).id;
    var w = sheet(head((a ? 'Editar hito de ' : 'Hito de ') + esc(p.name)) +
      '<label>Torneo</label><select class="inp" id="awe">' + events().map(function (e) { return '<option value="' + e.id + '"' + (e.id === evId ? ' selected' : '') + '>' + esc(e.name) + ' · ' + fmtDate(e.date) + '</option>'; }).join('') + '</select>' +
      '<label>Qué consiguió</label><div class="seg big" id="awk"><button type="button" data-v="top">🏆 Entró en el top</button><button type="button" data-v="win">🏅 Ganó el torneo</button></div>' +
      '<label>Detalle (opcional)</label><input class="inp" id="awt" maxlength="80" value="' + esc(a ? a.text : '') + '" placeholder="p. ej. Top 8 con 8-2">' +
      '<div class="actions">' + (a ? '<button class="btn danger" data-del>Borrar</button>' : '') + '<button class="btn primary grow" data-ok>Guardar</button></div>');
    function paint() { each(w, '#awk button', function (b) { b.classList.toggle('on', b.getAttribute('data-v') === kind); }); }
    each(w, '#awk button', function (b) { b.onclick = function () { kind = b.getAttribute('data-v'); paint(); }; }); paint();
    $('[data-ok]', w).onclick = function () { put('awards', { id: a ? a.id : uid('aw'), player_id: pid, event_id: $('#awe', w).value || null, kind: kind, text: $('#awt', w).value.trim().slice(0, 80), created_at: a ? a.created_at : new Date().toISOString() }); w.close(); toast(kind === 'win' ? '🏅 ¡Campeón!' : '🏆 ¡Top!'); };
    var d = $('[data-del]', w); if (d) d.onclick = function () { if (window.confirm('¿Borrar este hito?')) { del('awards', a.id); w.close(); } };
  };
  A.playerSheet = function (id) {
    var p = S.players[id]; if (!p) return;
    var ms = list('matches').filter(function (m) { return m.player_id === id; }), r = record(ms);
    var earned = BADGES.filter(function (b) { return b.t(ms, id); }), left = BADGES.length - earned.length;
    var got = earned.map(function (b) { return '<div class="badge' + (b.t(ms, id) ? ' on' : '') + (b.hidden ? ' secret' : '') + '"><span>' + badgeIcon(b) + '</span><b>' + b.n + '</b><small>' + b.d + '</small></div>'; }).join('');
    var mpts = list('misplays').filter(function (m) { return m.player_id === id; }).reduce(function (s, m) { return s + mingAvg(m.id).avg; }, 0);
    var w = sheet(head(esc(p.name)) +
      '<div class="card center">' + av(p, true) + '<div class="small">' + leaderLabel(p.leader_code, p.leader_name, p.leader_colors) + '</div>' + (p.deck ? '<div class="small muted">' + esc(p.deck) + '</div>' : '') +
      '<div class="stats"><div class="stat"><b>' + recStr(r) + '</b><small>histórico</small></div><div class="stat"><b>' + r.wr + '%</b><small>victorias</small></div><div class="stat"><b>' + streak(ms) + '</b><small>mejor racha</small></div><div class="stat"><b>' + list('awards').filter(function (a) { return a.player_id === id && a.kind === 'win'; }).length + '</b><small>torneos ganados</small></div></div></div>' +
      awardsHtml(id) + leaderStatsHtml(ms) + shameHtml(ms, id) + rivalsHtml(ms) + leadersByEvent(ms) + playerNotesHtml(ms) +
      '<div class="sec"><h2>Logros · ' + earned.length + '</h2></div>' + (earned.length ? '<div class="badges">' + got + '</div>' : '<p class="small muted center">Todavía ninguna. ¡A por la primera!</p>') +
      (left ? '<div class="badge-left">🔒 Te faltan <b>' + left + '</b> insignia' + (left === 1 ? '' : 's') + ' por desbloquear</div>' : '<div class="badge-left done">🏴‍☠️ ¡Las tienes todas!</div>') + '<button class="btn block" data-award>🏆 Marcar top o victoria de torneo</button><button class="btn block" data-edit>Editar pirata</button>');
    $('[data-edit]', w).onclick = function () { w.remove(); A.editPlayer(id); };
    $('[data-award]', w).onclick = function () { w.remove(); A.award(id); };
  };
  A.crew = function () {
    var w = sheet(head('Tripulación online') +
      (L.crew ? '<p>Estás en la tripulación con el código:</p><div class="code">' + esc(L.crew) + '</div><button class="btn primary block" data-share>Compartir enlace de invitación</button><button class="btn ghost block" data-leave>Salir en este móvil</button>'
        : '<p class="small">Todos los que tengan el mismo <b>código</b> ven y editan los mismos datos. Es la llave de vuestra tripulación: pásalo solo a los tuyos.</p>' +
          '<button class="btn primary block" data-create>Crear tripulación nueva</button><label>…o únete con un código</label><input class="inp" id="cc" placeholder="pega el código" autocapitalize="none" autocomplete="off"><button class="btn block" data-join>Unirse</button>'));
    function join(code) {
      code = code.trim();
      if (code.length < 4) { toast('El código es demasiado corto (mín. 4 caracteres)'); return; }
      sha256(code).then(function (h) {
        // el evento por defecto local sin rondas no se sube: la tripulación ya tiene (o creará) el suyo
        list('events').forEach(function (e) { if (/-local$/.test(e.id) && !list('matches').some(function (m) { return m.event_id === e.id; }) && !list('misplays').some(function (m) { return m.event_id === e.id; })) delete S.events[e.id]; });
        var hadLocal = list('players').length + list('events').length > 0;
        L.crew = code; L.hash = h;
        if (hadLocal) TABLES.forEach(function (t) { list(t).forEach(function (r) { r.crew = h; L.pending.push({ kind: 'put', table: t, row: r }); }); });
        save(); w.close(); toast('⚓ ¡A bordo!'); pull();
      });
    }
    var c = $('[data-create]', w);
    if (c) c.onclick = function () { var a = new Uint8Array(12); crypto.getRandomValues(a); join('lp-' + Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('')); };
    var j = $('[data-join]', w);
    if (j) j.onclick = function () { join($('#cc', w).value); };
    var s = $('[data-share]', w);
    if (s) s.onclick = function () {
      var text = '¡Únete a nuestra tripulación en Log Pose! 🏴‍☠️ ' + (CFG.PUBLIC_URL || location.origin + location.pathname) + '#crew=' + encodeURIComponent(L.crew);
      if (navigator.share) navigator.share({ title: 'Log Pose', text: text }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Enlace copiado'); });
    };
    var lv = $('[data-leave]', w);
    if (lv) lv.onclick = function () { if (window.confirm('¿Salir de la tripulación en este móvil? Los datos siguen en la nube.')) { L.crew = ''; L.hash = ''; L.pending = []; L.me = ''; TABLES.forEach(function (t) { S[t] = {}; }); ensureDefaultEvent(); save(); w.close(); } };
  };

  /* ---------- tools ---------- */
  function tick() {
    var left = Math.max(0, L.timerEnd - Date.now());
    var txt = L.timerEnd ? (Math.floor(left / 60000) + ':' + ('0' + Math.floor(left / 1000) % 60).slice(-2)) : '';
    var el = $('#tmini'), big = $('#tbig');
    if (el) el.textContent = txt;
    if (big) { big.textContent = txt || '--:--'; big.classList.toggle('late', !!L.timerEnd && left < 5 * 60000); }
    if (L.timerEnd && left === 0 && !L.timerRang) { L.timerRang = 1; save(); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); toast('⏰ ¡Tiempo!'); }
  }
  setInterval(tick, 1000);
  A.timer = function () {
    var ev = curEvent(), mins = ev ? ev.mins : 35;
    var w = sheet(head('⏱️ Temporizador') + '<div class="timer" id="tbig">--:--</div><div class="row2"><button class="btn primary" data-go>Empezar ' + mins + ' min</button><button class="btn" data-stop>Parar</button></div><p class="small muted center">Sigue contando aunque cierres la app.</p>');
    $('[data-go]', w).onclick = function () { L.timerEnd = Date.now() + mins * 60000; L.timerRang = 0; save(); tick(); };
    $('[data-stop]', w).onclick = function () { L.timerEnd = 0; save(); tick(); };
    tick();
  };
  A.dice = function () {
    var w = sheet(head('🎲 ¿Quién empieza?') + '<div class="dice"><div><small>Tú</small><b id="d1">?</b></div><div><small>Rival</small><b id="d2">?</b></div></div><p class="center" id="dr"></p><button class="btn primary block" data-roll>Tirar dados</button>');
    $('[data-roll]', w).onclick = function () {
      var a, b; do { a = 1 + Math.floor(Math.random() * 6); b = 1 + Math.floor(Math.random() * 6); } while (a === b);
      $('#d1', w).textContent = a; $('#d2', w).textContent = b; $('#dr', w).innerHTML = a > b ? '<b>¡Eliges tú!</b>' : '<b>Elige el rival</b>';
    };
  };
  var KIT = ['Mazo (50 cartas) + líder', '10 DON!!', 'Fundas de repuesto', 'Lista del mazo registrada', 'Cuenta de Bandai TCG+ y QR', 'Entrada / ticket', 'Dados o contadores', 'Tapete', 'Cargador / powerbank', 'Agua y algo de comer', 'DNI', 'Dinero para side events'];
  A.kit = function () {
    var ev = curEvent(), k = ev ? ev.id : 'x';
    L.kit[k] = L.kit[k] || {};
    var w = sheet(head('🎒 Checklist') + '<div class="card" id="kl"></div><button class="btn ghost block" data-reset>Desmarcar todo</button>');
    function paint() {
      $('#kl', w).innerHTML = KIT.map(function (it, i) { return '<label class="check"><input type="checkbox" data-i="' + i + '"' + (L.kit[k][i] ? ' checked' : '') + '> ' + esc(it) + '</label>'; }).join('');
      each(w, '[data-i]', function (c) { c.onchange = function () { L.kit[k][c.getAttribute('data-i')] = c.checked; save(); }; });
    }
    paint(); $('[data-reset]', w).onclick = function () { L.kit[k] = {}; save(); paint(); };
  };
  A.guide = function () {
    var spots = [
      ['📍', 'IFA – Fira Alacant', 'N-340, km 731, Elche. Aquí es el Regional (28–29 nov).'],
      ['🏰', 'Castillo de Santa Bárbara', 'Vistas de toda la bahía; se sube en ascensor desde la playa del Postiguet.'],
      ['🌴', 'Explanada de España', 'El paseo de las baldosas onduladas junto al puerto.'],
      ['⚓', 'Puerto y Marina', 'Terrazas junto a los barcos. Muy pirata.'],
      ['🍚', 'Arroz a banda / con costra', 'Lo típico: a banda en Alicante, con costra en Elche.'],
      ['🌳', 'Palmeral de Elche', 'Patrimonio de la Humanidad, cerca de la IFA. El Huerto del Cura merece la pena.'],
    ];
    sheet(head('🌴 Guía Alicante') + '<div class="card">' + spots.map(function (s) { return '<div class="line"><span class="big-emo">' + s[0] + '</span><span class="grow"><b>' + s[1] + '</b><br><small class="muted">' + s[2] + '</small></span></div>'; }).join('') + '</div>');
  };

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]');
    if (!el) return;
    var f = A[el.getAttribute('data-a')];
    if (f) { e.preventDefault(); f(el.getAttribute('data-v') || undefined, el); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(true); });
  window.addEventListener('online', function () { flush().then(function () { pull(true); }); });

  /* ---------- start ---------- */
  var hm = /#crew=([^&]+)/.exec(location.hash);
  if (hm && ONLINE && !L.crew) {
    var code = decodeURIComponent(hm[1]);
    history.replaceState(null, '', location.pathname);
    sha256(code).then(function (h) { L.crew = code; L.hash = h; save(); toast('⚓ Te has unido a la tripulación'); pull(); });
  }
  L.autoDone = 0;
  if (!synced()) { ensureDefaultEvent(); autoSunday(); L.autoDone = 1; }
  render();
  pull(true);
  setInterval(function () { if (!document.hidden) pull(true); }, 20000);
  /* ---------- actualizaciones ---------- */
  function updateBar(html) { var b = $('#upd'); if (!b) { b = document.createElement('div'); b.id = 'upd'; document.body.appendChild(b); } b.innerHTML = html; }
  // web: el service worker nuevo se activa solo; se avisa para recargar
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    var hadCtrl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadCtrl) { hadCtrl = true; return; }
      updateBar('🆕 Hay una versión nueva de Log Pose <button class="chip" data-a="reloadApp">Actualizar</button>');
    });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      var check = function () { reg.update().catch(function () {}); };
      document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
      setInterval(check, 30 * 60000);
    }).catch(function () {});
  }
  A.reloadApp = function () { location.reload(); };
  // APK: si hay una versión nueva de la parte nativa, avisa y abre el instalador
  (function () {
    var App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!App || !App.getInfo) return;
    App.getInfo().then(function (info) {
      var mine = +info.build || 0;
      return fetch('https://api.github.com/repos/alejandroruizgonza98-prog/LogPose/releases/latest').then(function (r) { return r.json(); }).then(function (rel) {
        var last = +String(rel.tag_name || '').replace(/\D/g, '') || 0;
        if (last > mine) updateBar('📲 Hay una nueva versión de la app <button class="chip" data-a="getApk">Descargar</button>');
      });
    }).catch(function () {});
  })();
  A.getApk = function () { window.open('https://github.com/alejandroruizgonza98-prog/LogPose/releases/latest/download/LogPose.apk', '_system'); };
  window.LP = { S: S, L: L, A: A, render: render };
})();
