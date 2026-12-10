(function () {
  'use strict';
  const F = window.Festivos, ymd = F.ymd, parse = F.parse, addDays = F.addDays;
  const t = I18N.t;
  const $ = id => document.getElementById(id);
  const NATIVE = !!(window.Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform());
  // El APK no incluye @capacitor/core: no existe Capacitor.registerPlugin. El puente nativo ya deja los plugins en Capacitor.Plugins.
  const PLUGINS = (NATIVE && Capacitor.Plugins) || {};
  const LN = PLUGINS.LocalNotifications || null;
  const BF = PLUGINS.BackupFolder || null;
  const VERSION = '0.0.4';

  const CAT_COLOR = { id: '#2456d6', coche: '#e07a00', seg: '#7b3fc4', cita: '#17936b', otro: '#6a7288' };
  const CAT_KEY = { id: 'cat_id', coche: 'cat_car', seg: 'cat_ins', cita: 'cat_appt', otro: 'cat_other' };
  const MUS_COLOR = '#1f8f4e', OCC_COLOR = '#0e8a8a', SCHOOL_COLOR = '#b36b00', PLACE_COLORS = ['#2456d6', '#c0392b', '#8e44ad', '#16a085', '#d35400', '#2c3e50'];
  const DEFAULT_OFFS = { id: [90, 30, 7, 0], coche: [30, 7, 1, 0], seg: [30, 7, 0], cita: [1, 0, -1], otro: [7, 0] };
  const OFFS = [90, 30, 15, 7, 3, 1, 0, -1];
  // [clave, categoría, repetición] agrupadas
  const TPL_GROUPS = [
    ['g_docs', [['t_cni', 'id', 'none'], ['t_passport', 'id', 'none'], ['t_residence', 'id', 'none'], ['t_vitale', 'id', 'none'], ['t_license', 'id', 'none']]],
    ['g_car', [['t_ct', 'coche', 'yearly'], ['t_carins', 'coche', 'yearly'], ['t_grise', 'coche', 'none']]],
    ['g_ins', [['t_homeins', 'seg', 'yearly'], ['t_mutuelle', 'seg', 'yearly'], ['t_mobile', 'seg', 'yearly'], ['t_internet', 'seg', 'yearly']]],
    ['g_appt', [['t_doctor', 'cita', 'none'], ['t_dentist', 'cita', 'none'], ['t_eye', 'cita', 'none'], ['t_pediatric', 'cita', 'none'], ['t_lab', 'cita', 'none'], ['t_vaccine', 'cita', 'none'], ['t_physio', 'cita', 'none'],
      ['t_prefecture', 'cita', 'none'], ['t_bank', 'cita', 'none'], ['t_school', 'cita', 'none'], ['t_hair', 'cita', 'none'], ['t_custom_appt', 'cita', 'none', true]]],
    ['g_other', [['t_taxes', 'otro', 'yearly'], ['t_custom_other', 'otro', 'none', true]]]
  ];
  const KEY = 'recordatorios-v1', NKEY = 'recordatorios-nager-v1';
  const LOCALE = { es: 'es', fr: 'fr', en: 'en-GB', ar: 'ar-u-nu-latn' };

  const defaults = () => ({
    lang: 'auto', calMode: 'greg', hijriShift: 0, hijriSource: 'api', hour: 9,
    places: [],
    layers: { mus: false, school: true }, school: { academy: '', zone: '' },
    notify: { places: false, mus: false, school: false }, backup: { uri: '', name: '', last: '', dayCopy: '' }
  });
  let state = { items: [], settings: defaults() };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) {
      state.items = s.items || [];
      const old = s.settings || {}, d = defaults();
      Object.keys(d).forEach(k => { if (old[k] !== undefined) d[k] = (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) ? Object.assign(d[k], old[k]) : old[k]; });
      if (!old.places && old.layers) { // migración de la versión 1
        d.layers = { mus: old.layers.mus !== false, school: old.layers.school !== false };
        d.notify = { places: !!((old.notify || {}).fr || (old.notify || {}).es), mus: !!(old.notify || {}).mus, school: !!(old.notify || {}).school };
      }
      state.settings = d;
    }
  } catch (e) {}

  state.settings.places.forEach(p => { // las fiestas de las ciudades incluidas ya no se guardan aparte
    const c = p.country === 'ES' ? F.spanishCity(p.name) : null;
    if (c && p.locals) p.locals = p.locals.filter(l => !c.locals.some(x => typeof x[0] === 'string' && x[0] === l.md));
  });

  // Hasta 0.0.5 la academia era un ajuste general: pasa a cada lugar francés.
  function migrateSchool() { const s = state.settings; s.places.forEach(p => { if (p.country === 'FR' && p.academy === undefined) p.academy = (s.school && s.school.academy) || ''; }); }
  migrateSchool();

  let nager = {};
  try { nager = JSON.parse(localStorage.getItem(NKEY) || '{}'); } catch (e) {}

  // ---------- Idioma ----------
  let lang = 'es';
  function applyLang() {
    lang = state.settings.lang === 'auto' ? I18N.detect() : state.settings.lang;
    I18N.setLang(lang);
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
    document.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = t(e.dataset.i18nPh); });
    fmtCache = {};
  }
  let fmtCache = {};
  function fmt(d, opts, key) {
    const k = (key || JSON.stringify(opts)) + lang;
    if (!fmtCache[k]) fmtCache[k] = new Intl.DateTimeFormat(LOCALE[lang], opts);
    return fmtCache[k].format(d);
  }
  const monthName = d => fmt(d, { month: 'long' }, 'M');
  const monthShort = d => fmt(d, { month: 'short' }, 'm');
  const monthYear = d => fmt(d, { month: 'long', year: 'numeric' }, 'MY');
  const longDate = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, 'LD');
  function dateStr(d) {
    const m = state.settings.calMode, hp = F.hijriParts(d, shiftV());
    if (m === 'hijri' && hp) return fmt(d, { weekday: 'short' }, 'wk') + ' ' + hijriText(d);
    if (m === 'both' && hp) return longDate(d) + ' · ' + hijriText(d, true);
    return longDate(d);
  }
  function whenText(d) {
    const n = dayDiff(today0(), d), r = new Intl.RelativeTimeFormat(LOCALE[lang], { numeric: 'auto' });
    return Math.abs(n) < 60 ? r.format(n, 'day') : r.format(Math.round(n / 30.4), 'month');
  }
  const shiftV = () => state.settings.hijriShift || 0;
  function hijriText(d, short) {
    const p = F.hijriParts(d, shiftV()); if (!p) return '';
    const mn = F.hijriMonthName(d, lang, shiftV());
    return short ? p.d + ' ' + mn : p.d + ' ' + mn + ' ' + p.y;
  }

  // ---------- Utilidades ----------
  const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const dayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function flag(cc) { return cc && cc.length === 2 ? String.fromCodePoint(...cc.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0))) : '🏳️'; }
  function countryName(cc) { try { return new Intl.DisplayNames([LOCALE[lang]], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; } }
  function placeLabel(p) { return flag(p.country) + ' ' + (p.name || countryName(p.country)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  let tab = 'agenda', agendaDays = 90, filterCat = 'all';
  let cal = { anchor: new Date(today0().getFullYear(), today0().getMonth(), 1), sel: ymd(today0()) };
  let holCache = {};
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  let tBackup = 0, tSched = 0;
  function save() {
    persist(); holCache = {};
    setTimeout(() => { applyHijriTable(); refreshHijri(); }, 0);
    clearTimeout(tBackup); tBackup = setTimeout(backupNow, 1500);
    clearTimeout(tSched); tSched = setTimeout(scheduleAll, 800);
  }

  // ---------- Festivos por lugar ----------
  const builtIn = p => p.country === 'FR' || (p.country === 'ES' && p.region === 'ES-RI');
  function nagerKey(cc, y) { return cc + '-' + y; }
  function placeStatus(p) {
    if (builtIn(p)) return 'built';
    const y = today0().getFullYear(), a = nager[nagerKey(p.country, y)];
    if (a && a.data) return 'ok';
    return a && a.err ? 'err' : 'wait';
  }
  async function fetchNager(cc, y) {
    const key = nagerKey(cc, y), c = nager[key];
    if (c && c.data && Date.now() - c.t < 30 * 864e5) return;
    try {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), 15000);
      const r = await fetch('https://date.nager.at/api/v3/PublicHolidays/' + y + '/' + cc, ctl ? { signal: ctl.signal } : {});
      clearTimeout(to);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      if (!Array.isArray(data)) throw new Error('formato');
      nager[key] = { t: Date.now(), data: data.map(h => ({ date: h.date, name: h.name, localName: h.localName, global: h.global, counties: h.counties || null, types: h.types || [] })) };
    } catch (e) { if (!(c && c.data)) nager[key] = { t: Date.now(), err: true }; }
    try { localStorage.setItem(NKEY, JSON.stringify(nager)); } catch (e) {}
  }
  // Vacaciones escolares de otros países: OpenHolidays (Francia y España van dentro de la app)
  const remoteSchool = cc => cc !== 'FR' && cc !== 'ES';
  async function fetchSchool(cc) {
    const key = 'oh-' + cc, c = nager[key];
    try {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), 15000);
      const r = await fetch('https://openholidaysapi.org/SchoolHolidays?countryIsoCode=' + cc + '&validFrom=' + ymd(addDays(today0(), -90)) + '&validTo=' + ymd(addDays(today0(), 700)), ctl ? { signal: ctl.signal } : {});
      clearTimeout(to);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      if (!Array.isArray(data)) throw new Error('formato');
      nager[key] = { t: Date.now(), data: data.map(h => ({ start: h.startDate, end: h.endDate, all: !!h.nationwide, subs: (h.subdivisions || []).map(x => x.code), names: (h.name || []).reduce((o, n) => { o[String(n.language).toLowerCase()] = n.text; return o; }, {}) })) };
    } catch (e) { if (!(c && c.data)) nager[key] = { t: Date.now(), err: true }; }
    try { localStorage.setItem(NKEY, JSON.stringify(nager)); } catch (e) {}
  }
  // Periodos [nombre, primer día libre, reanudación] de un lugar; status explica por qué no hay.
  function schoolOf(p) {
    if (p.country === 'FR') { const a = F.ACADEMIES.find(q => q[0] === p.academy); return a ? { key: 'FR' + a[2], list: F.SCHOOL[a[2]].map(s => [t(s[0]), s[1], s[2]]) } : { status: 'sch_need_academy' }; }
    if (p.country === 'ES') {
      if (!p.region) return { status: 'sch_need_region' };
      const l = F.SCHOOL_ES[p.region];
      return l ? { key: p.region, approx: p.region !== 'ES-RI', list: l.map(s => [t(s[0]), s[1], s[2]]) } : { status: 'sch_none' };
    }
    const c = nager['oh-' + p.country];
    if (!c || !c.data) return { status: c && c.err ? 'sch_err' : 'sch_wait' };
    if (!c.data.length) return { status: 'sch_none' };
    const mine = c.data.filter(h => h.all || !h.subs.length || (p.region && h.subs.some(x => x === p.region || x.startsWith(p.region + '-'))));
    if (!mine.length) return { status: p.region ? 'sch_none' : 'sch_need_region' };
    return { key: p.country + (p.region || ''), list: mine.map(h => [h.names[lang] || h.names.en || Object.values(h.names)[0] || t('s_school'), h.start, ymd(addDays(parse(h.end), 1))]) };
  }

  // ---------- Fecha hegiriana desde AlAdhan (método HJCoSA: anuncios de Arabia Saudí) ----------
  const HKEY = 'recordatorios-hijri';
  let hijriCache = { t: 0, days: {} }, hijriBusy = false, hijriErr = false;
  try { hijriCache = JSON.parse(localStorage.getItem(HKEY)) || hijriCache; } catch (e) {}
  const useApi = () => state.settings.hijriSource !== 'uaq';
  function applyHijriTable() { F.setHijriTable(useApi() ? hijriCache.days : {}); holCache = {}; }
  // Se vuelve a pedir una vez al día, así los cambios de fin de mes llegan solos.
  async function refreshHijri() {
    const S = state.settings;
    if (!useApi() || !(S.layers.mus || S.calMode !== 'greg') || hijriBusy || Date.now() - hijriCache.t < 864e5) return;
    hijriBusy = true; hijriErr = false;
    try {
      const now = today0(), days = Object.assign({}, hijriCache.days);
      for (let i = -2; i <= 13; i++) {
        const m = new Date(now.getFullYear(), now.getMonth() + i, 1);
        const r = await fetch('https://api.aladhan.com/v1/gToHCalendar/' + (m.getMonth() + 1) + '/' + m.getFullYear() + '?calendarMethod=HJCoSA');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        (await r.json()).data.forEach(x => { days[x.gregorian.date.split('-').reverse().join('-')] = [+x.hijri.year, +x.hijri.month.number, +x.hijri.day]; });
      }
      hijriCache = { t: Date.now(), days };
      try { localStorage.setItem(HKEY, JSON.stringify(hijriCache)); } catch (e) {}
      applyHijriTable(); render(); scheduleAll();
    } catch (e) { console.warn('hijri', e); hijriErr = true; if (document.querySelector('#hsrc')) render(); }
    hijriBusy = false;
  }
  applyHijriTable();

  async function refreshNager() {
    const y = today0().getFullYear(), jobs = [];
    state.settings.places.forEach(p => { if (!builtIn(p)) [y, y + 1].forEach(yy => { const c = nager[nagerKey(p.country, yy)]; if (!c || (c.err && Date.now() - c.t > 6e4) || !c.data) jobs.push(fetchNager(p.country, yy)); else if (Date.now() - c.t > 30 * 864e5) jobs.push(fetchNager(p.country, yy)); }); });
    if (state.settings.layers.school) Array.from(new Set(state.settings.places.map(p => p.country).filter(remoteSchool))).forEach(cc => { const c = nager['oh-' + cc]; if (!c || (c.err && Date.now() - c.t > 6e4) || (c.data && Date.now() - c.t > 30 * 864e5)) jobs.push(fetchSchool(cc)); });
    if (!jobs.length) return;
    await Promise.all(jobs); holCache = {}; render(); scheduleAll();
  }
  function nagerName(p, h) {
    if (lang === 'es' && F.ES_LANG.includes(p.country)) return h.localName || h.name;
    if (lang === 'fr' && F.FR_LANG.includes(p.country)) return h.localName || h.name;
    return h.name || h.localName;
  }
  function regionsFor(cc) {
    if (cc === 'ES') return F.ES_REGIONS;
    const set = {};
    Object.keys(nager).forEach(k => { if (k.startsWith(cc + '-') && nager[k].data) nager[k].data.forEach(h => (h.counties || []).forEach(c => { set[c] = 1; })); });
    return Object.keys(set).sort().map(c => [c, c]);
  }
  function placeHolidays(p, idx, y) {
    const out = [], color = PLACE_COLORS[idx % PLACE_COLORS.length], sub = placeLabel(p);
    const add = (date, name, subx) => out.push({ date, name, kind: 'place', color, sub: subx || sub, pid: p.id });
    if (p.country === 'FR') F.franceHolidays(y).forEach(h => add(h.date, t(h.key)));
    else if (p.country === 'ES' && p.region === 'ES-RI') F.riojaHolidays(y).forEach(h => add(h.date, t(h.key)));
    else {
      const c = nager[nagerKey(p.country, y)];
      if (c && c.data) c.data.forEach(h => {
        if (h.types && h.types.length && !h.types.includes('Public')) return;
        if (h.global || !h.counties || (p.region && h.counties.includes(p.region))) add(h.date, nagerName(p, h));
      });
    }
    const city = p.country === 'ES' ? F.spanishCity(p.name) : null;
    if (city) F.cityLocals(city, y).forEach(h => add(h.date, h.name, sub + ' · ' + t('local_holiday') + (h.approx ? ' · ' + t('approx') : '')));
    (p.locals || []).forEach(l => { const m = (l.md || '').split('-'); if (m.length === 2) add(y + '-' + m[0] + '-' + m[1], l.name, sub + ' · ' + t('local_holiday')); });
    return out;
  }
  function holidaysOfYear(y) {
    if (holCache[y]) return holCache[y];
    const S = state.settings, out = [];
    S.places.forEach((p, i) => out.push(...placeHolidays(p, i, y)));
    if (S.layers.mus) F.muslimHolidays(y, S.hijriShift).forEach(h => out.push({ date: h.date, end: h.end, eid: h.eid, name: t(h.key), kind: 'mus', color: h.eid ? MUS_COLOR : OCC_COLOR, sub: '' }));
    return (holCache[y] = out);
  }

  function itemDates(item, from, to) {
    const base = parse(item.date), out = [];
    if (!item.repeat || item.repeat === 'none') { if (base >= from && base <= to) out.push(base); return out; }
    if (item.repeat === 'yearly') {
      for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
        const last = new Date(y, base.getMonth() + 1, 0).getDate(), d = new Date(y, base.getMonth(), Math.min(base.getDate(), last));
        if (d >= base && d >= from && d <= to) out.push(d);
      }
    } else {
      for (let y = from.getFullYear(), m = from.getMonth(); new Date(y, m, 1) <= to; m++) {
        if (m > 11) { m = 0; y++; }
        const last = new Date(y, m + 1, 0).getDate(), d = new Date(y, m, Math.min(base.getDate(), last));
        if (d >= base && d >= from && d <= to) out.push(d);
      }
    }
    return out;
  }

  function events(from, to) {
    const ev = [], S = state.settings;
    state.items.forEach(it => itemDates(it, from, to).forEach(d => {
      if (it.done && (!it.repeat || it.repeat === 'none')) return;
      ev.push({ kind: 'item', cat: it.cat, color: CAT_COLOR[it.cat] || CAT_COLOR.otro, date: d, title: it.title, item: it, time: it.time });
    }));
    // Se empieza unos días antes por los periodos (primeros 10 días de Dhu al-Hiyya) que ya están en curso.
    for (let y = addDays(from, -10).getFullYear(); y <= to.getFullYear(); y++) {
      holidaysOfYear(y).forEach(h => {
        const d = parse(h.date), en = h.end ? parse(h.end) : null;
        if (d <= to && (en || d) >= from) ev.push({ kind: h.kind, color: h.color, date: d < from ? from : d, start: d, endDate: en, eid: h.eid, title: h.name, sub: h.sub, pid: h.pid });
      });
    }
    if (S.layers.school) {
      const seen = {};
      S.places.forEach(p => {
        const sc = schoolOf(p);
        if (!sc.list || seen[sc.key]) return;
        seen[sc.key] = 1;
        const sub = placeLabel(p) + (sc.approx ? ' · ' + t('sch_approx') : '');
        sc.list.forEach(x => {
          const st = parse(x[1]), en = x[2] ? addDays(parse(x[2]), -1) : null;
          if ((st >= from && st <= to) || (en && st < from && en >= from)) ev.push({ kind: 'school', color: SCHOOL_COLOR, date: st < from ? from : st, start: st, endDate: en, title: x[0], sub });
        });
      });
    }
    return ev.sort((a, b) => a.date - b.date || (a.time || '').localeCompare(b.time || ''));
  }

  // ---------- Vistas ----------
  function dateBlock(d) {
    const m = state.settings.calMode, hp = F.hijriParts(d, shiftV());
    if (m === 'hijri' && hp) return '<div class="date"><b>' + hp.d + '</b><small>' + esc(F.hijriMonthName(d, lang, shiftV())) + '</small></div>';
    return '<div class="date"><b>' + d.getDate() + '</b><small>' + esc(monthShort(d)) + '</small>' + (m === 'both' && hp ? '<small>' + hp.d + ' ' + esc(F.hijriMonthName(d, lang, shiftV())) + '</small>' : '') + '</div>';
  }
  function evHtml(e, withDate) {
    let sub = '';
    if (e.kind === 'item') sub = t(CAT_KEY[e.cat] || 'cat_other') + (e.time ? ' · ' + e.time : '') + (e.item.repeat && e.item.repeat !== 'none' ? ' · ' + t('repeats') : '');
    else if (e.kind === 'school') sub = (e.endDate ? t('from_to', [dateStr(e.start), dateStr(e.endDate)]) : t('from_only', [dateStr(e.start)])) + ' · ' + e.sub;
    else if (e.kind === 'mus') sub = t(e.eid ? 'mus_eid' : 'mus_occ') + ' · ' + (e.endDate ? t('from_to', [dateStr(e.start), dateStr(e.endDate)]) : hijriText(e.date, true));
    else sub = e.sub || '';
    const hot = e.kind === 'item' && dayDiff(today0(), e.date) <= 7;
    return '<div class="ev' + (e.kind === 'item' ? ' item' : '') + '" style="border-inline-start-color:' + e.color + '" ' + (e.kind === 'item' ? 'data-id="' + e.item.id + '"' : '') + '>' +
      (withDate !== false ? dateBlock(e.date) : '') +
      '<div class="t"><div class="n">' + esc(e.title) + '</div>' + (sub ? '<div class="s">' + esc(sub) + '</div>' : '') + '</div>' +
      '<div class="when' + (hot ? ' hot' : '') + '">' + esc(whenText(e.date)) + '</div></div>';
  }
  function dueToday() {
    const tt = today0(), out = [];
    state.items.forEach(it => {
      if (it.done && (!it.repeat || it.repeat === 'none')) return;
      itemDates(it, tt, addDays(tt, 120)).forEach(d => { const n = dayDiff(tt, d); if ((it.offsets || []).some(o => o >= 0 && o === n)) out.push({ it, n }); });
    });
    return out;
  }
  function viewAgenda() {
    const tt = today0(), over = state.items.filter(i => !i.done && (!i.repeat || i.repeat === 'none') && parse(i.date) < tt).sort((a, b) => a.date.localeCompare(b.date));
    let h = '';
    const due = dueToday();
    if (due.length) h += '<div class="banner"><b>' + esc(t('today_look')) + '</b><br>' + due.map(x => esc(x.it.title) + ' (' + esc(whenText(addDays(tt, x.n))) + ')').join('<br>') + '</div>';
    if (over.length) { h += '<h2>' + esc(t('overdue')) + '</h2>'; over.forEach(i => { h += evHtml({ kind: 'item', cat: i.cat, color: CAT_COLOR[i.cat], date: parse(i.date), title: i.title, item: i, time: i.time }).replace('class="ev ', 'class="ev over '); }); }
    h += '<div class="chips">' + [[30, 'd30'], [90, 'd90'], [180, 'd180'], [365, 'y1']].map(x => '<button class="chip' + (agendaDays === x[0] ? ' on' : '') + '" data-days="' + x[0] + '">' + esc(t(x[1])) + '</button>').join('') + '</div>';
    if (!state.settings.places.length) h += '<div class="card"><div class="note">' + esc(t('no_places')) + '</div><div style="margin-top:8px"><button class="btn pri" id="btnAddPlace">' + esc(t('s_add_place')) + '</button></div></div>';
    const ev = events(tt, addDays(tt, agendaDays));
    if (!ev.length) h += '<div class="empty">' + esc(t('empty_period')) + '</div>';
    let last = '';
    ev.forEach(e => { const hp = state.settings.calMode === 'hijri' ? F.hijriParts(e.date, shiftV()) : null; const mk = hp ? F.hijriMonthName(e.date, lang, shiftV()) + ' ' + hp.y : monthYear(e.date); if (mk !== last) { h += '<h2>' + esc(mk) + '</h2>'; last = mk; } h += evHtml(e); });
    return h;
  }

  function weekdays() { const out = []; for (let i = 0; i < 7; i++) out.push(fmt(new Date(2024, 0, 1 + i), { weekday: 'short' }, 'wd')); return out; }
  function monthInfo() { // devuelve {first, len, title}
    const mode = state.settings.calMode, a = cal.anchor;
    if (mode === 'hijri' && F.hijriParts(a, shiftV())) {
      const first = F.hijriMonthStart(a, shiftV()), len = F.hijriMonthLength(first, shiftV()), p = F.hijriParts(first, shiftV()), last = addDays(first, len - 1);
      return { first, len, hijri: true, title: F.hijriMonthName(first, lang, shiftV()) + ' ' + p.y, sub: '' };
    }
    const first = new Date(a.getFullYear(), a.getMonth(), 1), len = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(), last = addDays(first, len - 1);
    let sub = '';
    if (mode === 'both' && F.hijriParts(first, shiftV())) { const n1 = F.hijriMonthName(first, lang, shiftV()), n2 = F.hijriMonthName(last, lang, shiftV()), y = F.hijriParts(last, shiftV()).y; sub = (n1 === n2 ? n1 : n1 + ' – ' + n2) + ' ' + y; }
    return { first, len, hijri: false, title: monthYear(first), sub };
  }
  function viewCal() {
    const info = monthInfo(), mode = state.settings.calMode, rtl = lang === 'ar';
    const startOff = (info.first.getDay() + 6) % 7, start = addDays(info.first, -startOff), end = addDays(start, 41);
    const ev = events(start, end), byDay = {};
    ev.forEach(e => { const last = e.kind === 'school' && e.endDate ? e.endDate : e.date; for (let d = e.date; d <= last && d <= end; d = addDays(d, 1)) (byDay[ymd(d)] = byDay[ymd(d)] || []).push(e); });
    const endMonth = addDays(info.first, info.len - 1);
    let h = '<div class="cal-head"><button class="btn" data-nav="-1">' + (rtl ? '›' : '‹') + '</button><div style="text-align:center"><b>' + esc(info.title) + '</b>' + (info.sub ? '<div class="note">' + esc(info.sub) + '</div>' : '') + '</div><button class="btn" data-nav="1">' + (rtl ? '‹' : '›') + '</button></div><div class="grid">';
    weekdays().forEach(d => { h += '<div class="dow">' + esc(d) + '</div>'; });
    const ts = ymd(today0());
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i), k = ymd(d), list = byDay[k] || [], out = d < info.first || d > endMonth;
      const vac = list.some(e => e.kind === 'school');
      const dots = list.filter(e => e.kind !== 'school').slice(0, 4).map(e => '<span class="dot" style="background:' + e.color + '"></span>').join('');
      const hp = mode === 'greg' ? null : F.hijriParts(d, shiftV());
      let num = d.getDate(), small = '';
      if (mode === 'hijri' && hp) { num = hp.d; small = '<small>' + d.getDate() + '</small>'; } else if (mode === 'both' && hp) small = '<small>' + hp.d + '</small>';
      h += '<div class="day' + (out ? ' out' : '') + (k === ts ? ' today' : '') + (k === cal.sel ? ' sel' : '') + (vac ? ' vac' : '') + '" data-day="' + k + '">' + num + small + '<div class="dots">' + dots + '</div></div>';
    }
    const sd = parse(cal.sel);
    h += '</div><h2>' + esc(dateStr(sd)) + '</h2>';
    const sel = byDay[cal.sel] || [];
    h += sel.length ? sel.map(e => evHtml(e, false)).join('') : '<div class="empty">' + esc(t('empty_day')) + '</div>';
    return h;
  }
  function viewPapeles() {
    const items = state.items.filter(i => filterCat === 'all' || i.cat === filterCat);
    const next = i => { const tt = today0(), d = itemDates(i, tt, addDays(tt, 800))[0]; return d || parse(i.date); };
    items.sort((a, b) => next(a) - next(b));
    let h = '<div class="chips"><button class="chip' + (filterCat === 'all' ? ' on' : '') + '" data-cat="all">' + esc(t('all')) + '</button>' +
      Object.keys(CAT_KEY).map(c => '<button class="chip' + (filterCat === c ? ' on' : '') + '" data-cat="' + c + '">' + esc(t(CAT_KEY[c])) + '</button>').join('') + '</div>';
    if (!items.length) h += '<div class="empty">' + esc(t('empty_docs')) + '</div>';
    items.forEach(i => { h += evHtml({ kind: 'item', cat: i.cat, color: CAT_COLOR[i.cat], date: next(i), title: i.title + (i.done ? ' ✓' : ''), item: i, time: i.time }); });
    return h;
  }

  function sw(id, checked) { return '<input type="checkbox" class="sw" id="' + id + '"' + (checked ? ' checked' : '') + '>'; }
  function sel(id, opts, cur) { return '<select id="' + id + '" style="width:auto;max-width:60vw">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>'; }
  function viewAjustes() {
    const S = state.settings, b = S.backup;
    let h = '<h2>' + esc(t('s_show')) + '</h2><div class="card">';
    h += '<div class="set"><div>' + esc(t('s_lang')) + '</div>' + sel('lang', [['auto', t('s_lang_auto')]].concat(I18N.LANGS), S.lang) + '</div>';
    h += '<div class="set"><div>' + esc(t('s_calendar')) + '</div>' + sel('calMode', [['greg', t('cal_greg')], ['hijri', t('cal_hijri')], ['both', t('cal_both')]], S.calMode) + '</div></div>';
    h += '<h2>' + esc(t('s_places')) + '</h2><div class="card">';
    S.places.forEach(p => {
      const st = placeStatus(p);
      h += '<div class="plc" data-place="' + p.id + '"><div class="nm"><b>' + esc(placeLabel(p)) + '</b><small>' + esc(p.region ? p.region + ' · ' : '') + esc(t('place_status_' + st)) + (p.locals && p.locals.length ? ' · +' + p.locals.length : '') + (S.layers.school && schoolOf(p).status ? '<br>' + esc(t(schoolOf(p).status)) : '') + '</small></div><button class="btn" data-editplace="' + p.id + '">' + esc(t('edit')) + '</button></div>';
    });
    h += '<div style="margin-top:8px"><button class="btn" id="btnAddPlace">' + esc(t('s_add_place')) + '</button></div></div>';
    h += '<div class="card"><div class="set"><div>' + esc(t('s_muslim')) + '</div>' + sw('lay_mus', S.layers.mus) + '</div>' +
      '<div class="set"><div>' + esc(t('s_hsrc')) + '<small>' + esc(useApi() ? t('hsrc_sa') + ' · ' + (hijriCache.t ? t('s_last') + ': ' + new Date(hijriCache.t).toLocaleDateString(LOCALE[lang]) : t(hijriErr ? 'hsrc_err' : 'hsrc_wait')) : t('hsrc_uaq_help')) + '</small></div>' +
      sel('hsrc', [['api', t('hsrc_api')], ['uaq', t('hsrc_uaq')]], useApi() ? 'api' : 'uaq') + '</div>' +
      '<div class="set"><div>' + esc(t('s_shift')) + '<small>' + esc(t('s_shift_help')) + '</small></div>' +
      sel('shift', [-1, 0, 1, 2].map(x => [x, x === 0 ? t('shift_none') : (x > 0 ? '+' : '−') + Math.abs(x) + ' ' + (Math.abs(x) === 1 ? t('day1') : t('days2'))]), S.hijriShift) + '</div>' +
      '<div class="set"><div>' + esc(t('s_school')) + '<small>' + esc(t('s_school_help')) + '</small></div>' + sw('lay_school', S.layers.school) + '</div></div>';
    h += '<h2>' + esc(t('s_notify_before')) + '</h2><div class="card">' +
      '<div class="set"><div>' + esc(t('s_notify_places')) + '</div>' + sw('not_places', S.notify.places) + '</div>' +
      '<div class="set"><div>' + esc(t('s_muslim')) + '</div>' + sw('not_mus', S.notify.mus) + '</div>' +
      '<div class="set"><div>' + esc(t('s_school')) + '</div>' + sw('not_school', S.notify.school) + '</div></div>';
    h += '<h2>' + esc(t('s_notices')) + '</h2><div class="card">' +
      '<div class="set"><div>' + esc(t('s_hour')) + '</div>' + sel('hour', [7, 8, 9, 10, 11, 12, 18, 20].map(x => [x, x + ':00']), S.hour) + '</div>' +
      '<div class="row" style="margin-top:8px"><button class="btn" id="btnNotif">' + esc(t('s_test')) + '</button></div>' +
      '<p class="note" id="notifInfo">' + esc(NATIVE ? t('s_native_info') : t('s_web_info')) + '</p></div>';
    h += '<h2>' + esc(t('s_backup')) + '</h2><div class="card">';
    if (NATIVE) {
      h += '<div class="set"><div>' + esc(t('s_folder')) + '<small id="bkInfo">' + (b.uri ? esc(b.name || t('s_folder_default')) + (b.last ? ' · ' + esc(t('s_last')) + ': ' + new Date(b.last).toLocaleString(LOCALE[lang]) : '') : esc(t('s_none'))) + '</small></div><button class="btn" id="btnFolder">' + esc(b.uri ? t('s_change') : t('s_choose_folder')) + '</button></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn" id="btnBackup"' + (b.uri ? '' : ' disabled') + '>' + esc(t('s_backup_now')) + '</button><button class="btn" id="btnRestore"' + (b.uri ? '' : ' disabled') + '>' + esc(t('s_restore')) + '</button></div>' +
        '<p class="note">' + esc(t('s_backup_note')) + '</p>';
    } else h += '<p class="note">' + esc(t('s_backup_web')) + '</p>';
    h += '<div class="row" style="margin-top:10px"><button class="btn" id="btnExport">' + esc(t('s_export')) + '</button><button class="btn" id="btnImport">' + esc(t('s_import')) + '</button><input type="file" id="fileImp" accept="application/json,.json" style="display:none"></div></div>';
    h += '<h2>' + esc(t('s_data')) + '</h2><div class="card note">' + esc(t('s_data_text')) + '</div><p class="note" style="text-align:center">' + esc(t('version')) + ' ' + VERSION + ' · ' + esc(NATIVE ? t('app_android') : t('app_web')) + '</p>';
    return h;
  }

  function render() {
    const names = { agenda: 'tab_agenda', cal: 'tab_cal', papeles: 'tab_docs', ajustes: 'tab_settings' };
    $('titulo').textContent = t(names[tab]);
    $('fab').style.display = tab === 'ajustes' ? 'none' : '';
    const y = window.scrollY;
    $('main').innerHTML = { agenda: viewAgenda, cal: viewCal, papeles: viewPapeles, ajustes: viewAjustes }[tab]();
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'ajustes') window.scrollTo(0, y);
  }

  // ---------- Formulario de recordatorio ----------
  let editing = null, curOffs = [];
  function drawOffs() { $('f_offs').innerHTML = OFFS.map(o => '<button type="button" class="chip' + (curOffs.includes(o) ? ' on' : '') + '" data-off="' + o + '">' + esc(t('off' + o)) + '</button>').join(''); }
  function fillStatic() {
    let h = '<option value="">' + esc(t('choose')) + '</option>';
    TPL_GROUPS.forEach((g, gi) => { h += '<optgroup label="' + esc(t(g[0])) + '">' + g[1].map((x, i) => '<option value="' + gi + '-' + i + '">' + esc(t(x[0])) + '</option>').join('') + '</optgroup>'; });
    $('f_tpl').innerHTML = h;
    $('f_cat').innerHTML = Object.keys(CAT_KEY).map(c => '<option value="' + c + '">' + esc(t(CAT_KEY[c])) + '</option>').join('');
    $('f_rep').innerHTML = [['none', 'rep_none'], ['yearly', 'rep_year'], ['monthly', 'rep_month']].map(x => '<option value="' + x[0] + '">' + esc(t(x[1])) + '</option>').join('');
  }
  function updateHijriHint() {
    const v = $('f_date').value, el = $('f_hijri'); if (!v || state.settings.calMode === 'greg') { el.textContent = ''; return; }
    const txt = hijriText(parse(v)); el.textContent = txt ? t('hijri_hint', [txt]) : '';
  }
  function openForm(item, preDate) {
    editing = item || null; fillStatic();
    $('dlgTitle').textContent = item ? t('edit') : t('new_title');
    $('f_tpl').parentNode; $('f_tpl').previousElementSibling.style.display = $('f_tpl').style.display = item ? 'none' : '';
    $('f_title').value = item ? item.title : '';
    $('f_cat').value = item ? item.cat : 'id';
    $('f_date').value = item ? item.date : (preDate || ymd(today0()));
    $('f_time').value = item ? (item.time || '') : '';
    $('f_rep').value = item ? (item.repeat || 'none') : 'none';
    $('f_notes').value = item ? (item.notes || '') : '';
    curOffs = item ? (item.offsets || []).slice() : DEFAULT_OFFS.id.slice();
    $('f_del').style.display = item ? '' : 'none';
    drawOffs(); updateHijriHint(); $('dlg').showModal();
  }
  $('f_tpl').addEventListener('change', e => {
    if (!e.target.value) return;
    const p = e.target.value.split('-'), x = TPL_GROUPS[+p[0]][1][+p[1]];
    $('f_title').value = x[3] ? '' : t(x[0]); $('f_cat').value = x[1]; $('f_rep').value = x[2]; curOffs = DEFAULT_OFFS[x[1]].slice(); drawOffs();
    if (x[3]) $('f_title').focus();
  });
  $('f_cat').addEventListener('change', e => { if (!editing) { curOffs = DEFAULT_OFFS[e.target.value].slice(); drawOffs(); } });
  $('f_date').addEventListener('change', updateHijriHint);
  $('f_offs').addEventListener('click', e => { const o = e.target.dataset.off; if (o === undefined) return; const n = +o, i = curOffs.indexOf(n); if (i >= 0) curOffs.splice(i, 1); else curOffs.push(n); drawOffs(); });
  $('f_cancel').onclick = () => $('dlg').close();
  $('f_del').onclick = () => { if (editing && confirm(t('confirm_del', [editing.title]))) { state.items = state.items.filter(i => i.id !== editing.id); save(); $('dlg').close(); render(); } };
  $('form').addEventListener('submit', e => {
    e.preventDefault();
    const rec = { id: editing ? editing.id : uid(), title: $('f_title').value.trim(), cat: $('f_cat').value, date: $('f_date').value, time: $('f_time').value,
      repeat: $('f_rep').value, offsets: curOffs.slice().sort((a, b) => b - a), notes: $('f_notes').value.trim(), done: editing ? !!editing.done : false };
    if (!rec.title || !rec.date) return;
    if (editing) state.items = state.items.map(i => i.id === rec.id ? rec : i); else state.items.push(rec);
    save(); $('dlg').close(); render();
    askNotifPermission();
  });
  // Android 13+ no avisa de nada sin permiso: se pide al guardar la primera cita (o cualquier otra mientras falte).
  let permWarned = false;
  async function askNotifPermission() {
    if (!LN) return;
    try {
      const p = await LN.requestPermissions(); // si ya está concedido no muestra nada
      if (p.display === 'granted') scheduleAll();
      else if (!permWarned) { permWarned = true; alert(t('perm_denied')); }
    } catch (err) { console.warn('permiso', err); }
  }
  $('fab').onclick = () => openForm(null, tab === 'cal' ? cal.sel : null);

  // ---------- Formulario de lugar ----------
  let editPlace = null, tmpLocals = [], countryPicked = false;
  function countryList() {
    const codes = Array.from(new Set(F.NAGER.concat(F.EXTRA, ['FR', 'ES'])));
    return codes.map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], LOCALE[lang]));
  }
  function fillRegions(cc, cur) {
    const regs = regionsFor(cc);
    $('p_region').innerHTML = '<option value="">' + esc(t('place_all')) + '</option>' + regs.map(r => '<option value="' + esc(r[0]) + '"' + (r[0] === cur ? ' selected' : '') + '>' + esc(r[1]) + '</option>').join('');
    $('p_region').parentNode; $('p_region').previousElementSibling.style.display = $('p_region').style.display = cc !== 'FR' && (regs.length || cc === 'ES') ? '' : 'none';
    $('p_academy').previousElementSibling.style.display = $('p_academy').style.display = cc === 'FR' ? '' : 'none';
  }
  function drawLocals() {
    $('p_locals').innerHTML = tmpLocals.map((l, i) => '<div class="lc"><span>' + esc(l.md.replace('-', '/')) + ' · ' + esc(l.name) + '</span><button type="button" class="btn del" data-ldel="' + i + '">✕</button></div>').join('');
  }
  function updatePStatus() {
    const cc = $('p_country').value, p = { country: cc, region: $('p_region').value };
    if (!cc) { $('p_status').textContent = ''; return; }
    const c = cc === 'ES' ? F.spanishCity($('p_name').value) : null;
    $('p_status').textContent = t('place_status_' + placeStatus(p)) + (c ? ' · ' + t('place_city_ok') : (cc === 'ES' && $('p_name').value.trim() ? '\n' + t('place_city_none') : ''));
  }
  function openPlace(p) {
    editPlace = p || null; countryPicked = !!p; tmpLocals = p ? (p.locals || []).map(l => Object.assign({}, l)) : [];
    $('pTitle').textContent = p ? t('place_edit') : t('place_new');
    $('p_academy').innerHTML = '<option value="">' + esc(t('choose')) + '</option>' + F.ACADEMIES.map(x => '<option value="' + x[0] + '">' + esc(x[1]) + ' · ' + x[2] + '</option>').join('');
    $('p_academy').value = (p && p.academy) || '';
    $('p_country').innerHTML = '<option value="">' + esc(t('choose')) + '</option>' + countryList().map(c => '<option value="' + c[0] + '">' + esc(flag(c[0]) + ' ' + c[1]) + '</option>').join('');
    $('p_country').value = p ? p.country : '';
    fillRegions($('p_country').value, p ? p.region : '');
    hideSug();
    $('p_name').value = p ? (p.name || '') : ''; $('p_ldate').value = ''; $('p_lname').value = '';
    $('p_del').style.display = p ? '' : 'none';
    drawLocals(); updatePStatus(); $('dlgPlace').showModal();
  }
  async function countryChanged() {
    const cc = $('p_country').value; fillRegions(cc, ''); updatePStatus();
    if (!F.NAGER.includes(cc) || cc === 'FR') return;
    await fetchNager(cc, today0().getFullYear()); fillRegions(cc, $('p_region').value); updatePStatus();
  }
  $('p_country').addEventListener('change', () => { countryPicked = !!$('p_country').value; hideSug(); countryChanged(); });

  // ---------- Sugerencias de ciudad (a partir de la tercera letra) ----------
  let sugList = [], sugSeq = 0, tSug = 0;
  function hideSug() { clearTimeout(tSug); sugSeq++; sugList = []; $('p_sug').innerHTML = ''; }
  async function getJson(url) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(to); }
  }
  // Francia: geo.api.gouv.fr (da el departamento, y con él la académie)
  async function searchFr(q) {
    const r = await getJson('https://geo.api.gouv.fr/communes?fields=nom,codeDepartement&boost=population&limit=8&nom=' + encodeURIComponent(q));
    return r.map(c => ({ name: c.nom, country: 'FR', region: '', academy: F.academyOfDept(c.codeDepartement), info: c.codeDepartement }));
  }
  // Resto de países: Open-Meteo (datos de GeoNames)
  async function searchWorld(q, cc) {
    const r = await getJson('https://geocoding-api.open-meteo.com/v1/search?count=10&language=' + (lang === 'ar' ? 'en' : lang) + (cc ? '&countryCode=' + cc : '') + '&name=' + encodeURIComponent(q));
    return (r.results || []).filter(c => c.country_code && String(c.feature_code || '').startsWith('PPL') && (cc || c.country_code !== 'FR'))
      .map(c => ({ name: c.name, country: c.country_code, region: c.country_code === 'ES' ? F.esRegionOf(c.admin1) : '', academy: '', info: c.admin1 || '' }));
  }
  function showSug(list) {
    const seen = {};
    sugList = list.filter(c => { const k = c.country + F.norm(c.name) + (c.country === 'ES' ? c.region : c.academy); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 8);
    $('p_sug').innerHTML = sugList.map((c, i) => '<button type="button" data-sug="' + i + '">' + esc(flag(c.country) + ' ' + c.name) + '<small>' + esc((c.info ? c.info + ' · ' : '') + countryName(c.country)) + '</small></button>').join('');
  }
  function suggest() {
    const q = $('p_name').value.trim(), cc = $('p_country').value, auto = !countryPicked;
    hideSug();
    if (q.length < 3) return;
    const only = auto ? '' : cc, seq = sugSeq, local = F.localCities(q, only);
    showSug(local);
    tSug = setTimeout(async () => {
      const jobs = [];
      if (!only || only === 'FR') jobs.push(searchFr(q));
      if (only !== 'FR') jobs.push(searchWorld(q, only));
      const res = (await Promise.all(jobs.map(j => j.catch(() => [])))).map(l => l.slice());
      if (seq !== sugSeq) return;
      const mixed = [];
      for (let i = 0; i < 10; i++) res.slice().reverse().forEach(l => { if (l[i]) mixed.push(l[i]); });
      // los datos del servicio primero para las ciudades conocidas: llevan provincia o departamento
      const known = local.map(k => mixed.find(m => m.country === k.country && F.norm(m.name) === F.norm(k.name)) || k);
      showSug(known.concat(mixed));
    }, 250);
  }
  function pickSug(c) {
    hideSug(); $('p_name').value = c.name; $('p_name').blur();
    const changed = $('p_country').value !== c.country;
    if (!Array.from($('p_country').options).some(o => o.value === c.country)) $('p_country').add(new Option(flag(c.country) + ' ' + countryName(c.country), c.country));
    $('p_country').value = c.country;
    if (changed) countryChanged(); else fillRegions(c.country, c.region);
    if (c.region) $('p_region').value = c.region;
    if (c.country === 'FR') $('p_academy').value = c.academy;
    updatePStatus();
  }
  $('p_sug').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pickSug(sugList[+b.dataset.sug]); });
  $('p_name').addEventListener('focus', () => setTimeout(() => $('p_name').scrollIntoView({ block: 'nearest' }), 300));
  $('p_name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (sugList.length) pickSug(sugList[0]); else $('p_name').blur(); } });
  $('p_region').addEventListener('change', updatePStatus);
  $('p_name').addEventListener('input', () => {
    suggest();
    const c = F.spanishCity($('p_name').value);
    if (c && (!countryPicked || $('p_country').value === 'ES')) { $('p_country').value = 'ES'; fillRegions('ES', c.region); $('p_region').value = c.region; }
    const ac = F.frenchAcademy($('p_name').value);
    if (!c && ac && (!countryPicked || $('p_country').value === 'FR')) { $('p_country').value = 'FR'; fillRegions('FR', ''); $('p_academy').value = ac; }
    updatePStatus();
  });
  $('p_ladd').onclick = () => {
    const v = $('p_ldate').value, n = $('p_lname').value.trim(); if (!v || !n) return;
    tmpLocals.push({ md: v.slice(5), name: n }); $('p_ldate').value = ''; $('p_lname').value = ''; drawLocals();
  };
  $('p_locals').addEventListener('click', e => { if (e.target.dataset.ldel !== undefined) { tmpLocals.splice(+e.target.dataset.ldel, 1); drawLocals(); } });
  $('p_cancel').onclick = () => $('dlgPlace').close();
  $('dlgPlace').addEventListener('close', hideSug);
  $('p_del').onclick = () => {
    if (editPlace && confirm(t('confirm_place_del', [placeLabel(editPlace)]))) { state.settings.places = state.settings.places.filter(p => p.id !== editPlace.id); save(); $('dlgPlace').close(); render(); }
  };
  $('formPlace').addEventListener('submit', e => {
    e.preventDefault();
    const rec = { id: editPlace ? editPlace.id : uid(), country: $('p_country').value, region: $('p_region').style.display === 'none' ? '' : $('p_region').value, name: $('p_name').value.trim(), locals: tmpLocals.slice(), academy: $('p_country').value === 'FR' ? $('p_academy').value : '' };
    if (editPlace) state.settings.places = state.settings.places.map(p => p.id === rec.id ? rec : p); else state.settings.places.push(rec);
    save(); $('dlgPlace').close(); render(); refreshNager();
  });

  // ---------- Eventos de la interfaz ----------
  function navCal(n) {
    const a = cal.anchor;
    if (state.settings.calMode === 'hijri' && F.hijriParts(a, shiftV())) {
      const first = F.hijriMonthStart(a, shiftV());
      cal.anchor = n > 0 ? addDays(first, F.hijriMonthLength(first, shiftV())) : F.hijriMonthStart(addDays(first, -1), shiftV());
    } else cal.anchor = new Date(a.getFullYear(), a.getMonth() + n, 1);
  }
  $('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); window.scrollTo(0, 0); } });
  $('main').addEventListener('click', e => {
    const x = e.target, ev = x.closest('.ev.item');
    if (x.dataset.days) { agendaDays = +x.dataset.days; render(); }
    else if (x.dataset.cat) { filterCat = x.dataset.cat; render(); }
    else if (x.dataset.nav) { navCal(+x.dataset.nav); render(); }
    else if (x.closest('.day')) { cal.sel = x.closest('.day').dataset.day; const d = parse(cal.sel); const mi = monthInfo(); if (d < mi.first || d > addDays(mi.first, mi.len - 1)) cal.anchor = state.settings.calMode === 'hijri' ? d : new Date(d.getFullYear(), d.getMonth(), 1); render(); }
    else if (x.dataset.editplace) openPlace(state.settings.places.find(p => p.id === x.dataset.editplace));
    else if (x.id === 'btnAddPlace') openPlace(null);
    else if (ev) { const it = state.items.find(i => i.id === ev.dataset.id); if (it) openForm(it); }
    else if (x.id === 'btnNotif') testNotif();
    else if (x.id === 'btnFolder') pickFolder();
    else if (x.id === 'btnBackup') backupNow(true);
    else if (x.id === 'btnRestore') restoreFolder();
    else if (x.id === 'btnExport') exportFile();
    else if (x.id === 'btnImport') $('fileImp').click();
  });
  $('main').addEventListener('change', e => {
    const x = e.target, S = state.settings;
    if (x.id === 'lang') { S.lang = x.value; applyLang(); save(); render(); }
    else if (x.id === 'calMode') { S.calMode = x.value; const d = parse(cal.sel); cal.anchor = S.calMode === 'hijri' ? d : new Date(d.getFullYear(), d.getMonth(), 1); persist(); render(); }
    else if (x.id === 'lay_mus') { S.layers.mus = x.checked; save(); }
    else if (x.id === 'lay_school') { S.layers.school = x.checked; save(); refreshNager(); }
    else if (x.id && x.id.startsWith('not_')) { S.notify[x.id.slice(4)] = x.checked; save(); }
    else if (x.id === 'hour') { S.hour = +x.value; save(); }
    else if (x.id === 'hsrc') { S.hijriSource = x.value; applyHijriTable(); save(); render(); }
    else if (x.id === 'shift') { S.hijriShift = +x.value; save(); render(); }
    else if (x.id === 'fileImp' && x.files[0]) { const r = new FileReader(); r.onload = () => importText(String(r.result)); r.readAsText(x.files[0]); x.value = ''; }
  });

  // ---------- Avisos ----------
  function buildNotifs() {
    const S = state.settings, now = new Date(), horizon = addDays(today0(), 400), list = [];
    const at = (d, h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0);
    state.items.forEach(it => {
      if (it.done && (!it.repeat || it.repeat === 'none')) return;
      itemDates(it, today0(), horizon).forEach(d => {
        (it.offsets || []).forEach(o => {
          let when, body;
          if (o === -1) { if (!it.time) return; const p = it.time.split(':'); when = new Date(at(d, +p[0], +p[1]).getTime() - 3600e3); body = t('n_hour', [it.time]); }
          else if (o === 0 && it.time) { const p = it.time.split(':'); when = at(d, +p[0], +p[1]); body = t('n_now', [it.time]); }
          else { when = at(addDays(d, -o), S.hour); body = (o === 0 ? t('n_today') : o === 1 ? t('n_tomorrow') : t('n_days', [o])) + ' · ' + dateStr(d); }
          if (when > now) list.push({ when, title: it.title, body });
        });
      });
    });
    events(today0(), horizon).forEach(e => {
      const flagK = e.kind === 'place' ? 'places' : e.kind;
      if (e.kind === 'item' || !S.notify[flagK]) return;
      const when = at(addDays(e.date, -1), 18);
      if (when > now) list.push({ when, title: t('n_tomorrow_ev', [e.title]), body: e.sub || '' });
    });
    list.sort((a, b) => a.when - b.when);
    return list.slice(0, 450);
  }
  const TEST_ID = 999998;
  async function scheduleAll() {
    if (!LN) return;
    try {
      const perm = await LN.checkPermissions(); if (perm.display !== 'granted') return;
      const pend = await LN.getPending();
      const old = (pend.notifications || []).filter(n => +n.id < TEST_ID); // el aviso de prueba programado no se cancela
      if (old.length) await LN.cancel({ notifications: old.map(n => ({ id: n.id })) });
      const list = buildNotifs(); if (!list.length) return;
      await LN.schedule({ notifications: list.map((n, i) => ({ id: i + 1, title: n.title, body: n.body, schedule: { at: n.when, allowWhileIdle: true } })) });
    } catch (e) { console.warn('scheduleAll', e); }
  }
  async function testNotif() {
    const info = $('notifInfo');
    try {
      if (LN) {
        const p = await LN.requestPermissions();
        if (p.display !== 'granted') { info.textContent = t('perm_denied'); return; }
        // uno al momento (comprueba el permiso) y otro dentro de un minuto (comprueba que la alarma suena)
        await LN.schedule({ notifications: [{ id: TEST_ID + 1, title: 'Recordatorios', body: t('test_body') }] });
        await LN.schedule({ notifications: [{ id: TEST_ID, title: 'Recordatorios', body: t('test_later'), schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true } }] });
        info.textContent = t('test_sent', [buildNotifs().length]); scheduleAll();
      } else if ('Notification' in window) {
        const p = await Notification.requestPermission();
        if (p === 'granted') { new Notification('Recordatorios', { body: t('test_body') }); info.textContent = t('s_web_info'); } else info.textContent = t('perm_denied');
      }
    } catch (e) { info.textContent = String(e.message || e); }
  }

  // ---------- Copias ----------
  function payload() { const s = JSON.parse(JSON.stringify(state.settings)); delete s.backup; return { app: 'recordatorios', v: 2, exportedAt: new Date().toISOString(), items: state.items, settings: s }; }
  function importText(text, ask) {
    try {
      const p = JSON.parse(text);
      if (!p || p.app !== 'recordatorios' || !Array.isArray(p.items)) throw new Error('?');
      if (!confirm(ask || t('imp_confirm', [state.items.length, p.items.length]))) return;
      state.items = p.items;
      if (p.settings) { const keep = state.settings.backup, d = defaults(); const s = p.settings; Object.keys(d).forEach(k => { if (s[k] !== undefined) d[k] = s[k]; }); if (!s.places) d.places = state.settings.places; d.backup = keep; state.settings = d; migrateSchool(); }
      applyLang(); save(); render(); alert(t('imp_ok')); refreshNager();
    } catch (e) { alert(t('imp_err', [e.message])); }
  }
  function exportFile() {
    const blob = new Blob([JSON.stringify(payload(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'recordatorios-' + ymd(new Date()) + '.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function pickFolder() {
    try {
      const r = await BF.pickFolder();
      await offerRestore(r.uri); // antes de escribir nada: la carpeta puede tener la copia de una instalación anterior
      state.settings.backup.uri = r.uri; state.settings.backup.name = r.name || ''; state.settings.backup.dayCopy = ''; persist(); await backupNow(true); render();
    }
    catch (e) { if (!/cancel/i.test(e.message || '')) alert(t('bk_pick_err', [e.message || e])); }
  }
  // Si la carpeta ya tiene una copia con otros datos, se guarda aparte y se ofrece restaurarla. Si algo falla, no se cambia de carpeta.
  async function offerRestore(uri) {
    const l = await BF.listFiles({ uri });
    if (!(l.files || []).includes('recordatorios-backup.json')) return;
    const text = (await BF.readFile({ uri, name: 'recordatorios-backup.json' })).text;
    let items = null, places = [];
    try { const c = JSON.parse(text); items = c.items; places = (c.settings && c.settings.places) || []; } catch (e) {}
    if (Array.isArray(items) && ((!items.length && !places.length) || (JSON.stringify(items) === JSON.stringify(state.items) && JSON.stringify(places) === JSON.stringify(state.settings.places)))) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    await BF.writeFile({ uri, name: 'recordatorios-anterior-' + stamp + '.json', text });
    importText(text, Array.isArray(items) && t('restore_found', [items.length, places.length]));
  }
  async function backupNow(manual) {
    const b = state.settings.backup; if (!BF || !b.uri) return;
    try {
      const text = JSON.stringify(payload(), null, 1);
      await BF.writeFile({ uri: b.uri, name: 'recordatorios-backup.json', text });
      const day = ymd(new Date());
      if (b.dayCopy !== day) {
        await BF.writeFile({ uri: b.uri, name: 'recordatorios-' + day + '.json', text }); b.dayCopy = day;
        const l = await BF.listFiles({ uri: b.uri });
        const old = (l.files || []).filter(n => /^recordatorios-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
        for (const n of old.slice(0, Math.max(0, old.length - 14))) await BF.deleteFile({ uri: b.uri, name: n });
      }
      b.last = new Date().toISOString(); persist();
      const el = $('bkInfo'); if (el) el.textContent = (b.name || t('s_folder_default')) + ' · ' + t('s_last') + ': ' + new Date(b.last).toLocaleString(LOCALE[lang]);
      if (manual === true) alert(t('bk_saved'));
    } catch (e) { const el = $('bkInfo'); if (el) el.textContent = t('bk_err', [e.message || e]); if (manual === true) alert(t('bk_err', [e.message || e])); }
  }
  async function restoreFolder() {
    try { const r = await BF.readFile({ uri: state.settings.backup.uri, name: 'recordatorios-backup.json' }); importText(r.text); }
    catch (e) { alert(t('bk_restore_err', [e.message || e])); }
  }

  // ---------- Arranque ----------
  applyLang(); fillStatic(); render(); refreshNager(); refreshHijri();
  if (NATIVE) { scheduleAll(); setTimeout(backupNow, 3000); }
  else if ('Notification' in window && Notification.permission === 'granted') {
    const d = dueToday().filter(x => x.n <= 1);
    if (d.length) { try { new Notification('Recordatorios', { body: d.map(x => x.it.title + ' (' + whenText(addDays(today0(), x.n)) + ')').join('\n') }); } catch (e) {} }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); refreshNager(); refreshHijri(); } });
})();
