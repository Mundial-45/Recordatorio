/* Datos y cálculo de festivos (Francia, La Rioja), fiestas musulmanas, vacaciones escolares francesas y calendario hegiriano. */
(function (root) {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }

  // Pascua (calendario gregoriano, algoritmo de Meeus/Jones/Butcher)
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
  }

  // Festivos integrados: devuelven { date, key } (key = clave de traducción)
  function franceHolidays(y) {
    const E = easter(y), f = (m, d, k) => ({ date: ymd(new Date(y, m - 1, d)), key: k });
    return [
      f(1, 1, 'fr.newyear'), { date: ymd(addDays(E, 1)), key: 'fr.easterMon' }, f(5, 1, 'fr.labour'), f(5, 8, 'fr.victory'),
      { date: ymd(addDays(E, 39)), key: 'fr.ascension' }, { date: ymd(addDays(E, 50)), key: 'fr.whitMon' },
      f(7, 14, 'fr.national'), f(8, 15, 'fr.assumption'), f(11, 1, 'fr.allSaints'), f(11, 11, 'fr.armistice'), f(12, 25, 'fr.christmas')
    ];
  }
  // España + La Rioja. Los traslados de festivos que caen en domingo los fija cada año el Gobierno de La Rioja.
  function riojaHolidays(y) {
    const E = easter(y), f = (m, d, k) => ({ date: ymd(new Date(y, m - 1, d)), key: k });
    return [
      f(1, 1, 'es.newyear'), f(1, 6, 'es.epiphany'), { date: ymd(addDays(E, -3)), key: 'es.holyThu' }, { date: ymd(addDays(E, -2)), key: 'es.goodFri' },
      { date: ymd(addDays(E, 1)), key: 'es.easterMon' }, f(5, 1, 'es.labour'), f(6, 9, 'es.rioja'), f(8, 15, 'es.assumption'),
      f(10, 12, 'es.national'), f(11, 1, 'es.allSaints'), f(12, 6, 'es.constitution'), f(12, 8, 'es.immaculate'), f(12, 25, 'es.christmas')
    ];
  }

  // ---------- Calendario hegiriano (Umm al-Qura) ----------
  const MUS_EVENTS = [
    { m: 1, d: 1, key: 'mus.hijriNew' }, { m: 1, d: 10, key: 'mus.ashura' }, { m: 7, d: 27, key: 'mus.isra' },
    { m: 9, d: 1, key: 'mus.ramadan' }, { m: 9, d: 27, key: 'mus.qadr' }, { m: 10, d: 1, key: 'mus.fitr', eid: true }, { m: 12, d: 1, key: 'mus.ten', len: 10 }, { m: 12, d: 9, key: 'mus.arafat' }, { m: 12, d: 10, key: 'mus.adha', eid: true }
  ];
  let numFmt = null; const nameFmts = {};
  // Días descargados de la API (iso -> [año, mes, día]); fuera de ellos se calcula con Umm al-Qura.
  let hijriTable = {};
  function setHijriTable(tb) { hijriTable = tb || {}; }
  function hijriParts(date, shift) {
    const k = hijriTable[ymd(addDays(date, -(shift || 0)))];
    if (k) return { y: k[0], m: k[1], d: k[2] };
    try {
      if (!numFmt) numFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
      const p = { d: 0, m: 0, y: 0 };
      numFmt.formatToParts(addDays(date, -(shift || 0))).forEach(x => { if (x.type === 'day') p.d = +x.value; if (x.type === 'month') p.m = +x.value; if (x.type === 'year') p.y = +x.value; });
      return p.d ? p : null;
    } catch (e) { return null; }
  }
  // Nombres propios: algunos navegadores (Chrome en Android) no traen los nombres hegirianos y ponen los del calendario gregoriano.
  const HIJRI_NAMES = {
    es: ['Muharram', 'Safar', 'Rabi al-awwal', 'Rabi al-zani', 'Yumada al-ula', 'Yumada al-zania', 'Rayab', 'Shaabán', 'Ramadán', 'Shawwal', 'Dhul-qada', 'Dhul-hiyya'],
    fr: ['Mouharram', 'Safar', "Rabi' al-awwal", "Rabi' ath-thani", 'Joumada al-oula', 'Joumada ath-thania', 'Rajab', 'Chaabane', 'Ramadan', 'Chawwal', "Dhou al-qi'da", 'Dhou al-hijja'],
    en: ['Muharram', 'Safar', "Rabi' al-awwal", "Rabi' al-thani", 'Jumada al-awwal', 'Jumada al-thani', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah'],
    ar: ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة']
  };
  function hijriMonthName(date, lang, shift) {
    const p = hijriParts(date, shift); if (!p) return '';
    return (HIJRI_NAMES[lang] || HIJRI_NAMES.en)[p.m - 1] || '';
  }
  function hijriMonthStart(date, shift) { const p = hijriParts(date, shift); return p ? addDays(date, -(p.d - 1)) : new Date(date.getFullYear(), date.getMonth(), 1); }
  function hijriMonthLength(start, shift) { const m = hijriParts(start, shift).m; let n = 29; while (hijriParts(addDays(start, n), shift).m === m) n++; return n; }
  function muslimHolidays(y, shift) {
    if (!hijriParts(new Date(y, 0, 1), 0)) return [];
    const out = [];
    for (let t = new Date(y, 0, 1); t.getFullYear() === y; t = addDays(t, 1)) {
      const p = hijriParts(t, 0);
      MUS_EVENTS.forEach(ev => { if (ev.m === p.m && ev.d === p.d) { const s = addDays(t, shift || 0); out.push({ date: ymd(s), key: ev.key, eid: !!ev.eid, end: ev.len ? ymd(addDays(s, ev.len - 1)) : '' }); } });
    }
    return out;
  }

  // ---------- Vacaciones escolares francesas 2026-2027 ----------
  // start = primer día libre, end = día de reanudación. Fuente: Ministerio de Educación (consultado el 08/12/2026).
  const SCHOOL = {
    A: [['sch.toussaint', '2026-10-17', '2026-11-02'], ['sch.noel', '2026-12-19', '2027-01-04'], ['sch.hiver', '2027-02-13', '2027-03-01'], ['sch.paques', '2027-04-10', '2027-04-26'], ['sch.ascension', '2027-05-06', '2027-05-10'], ['sch.ete', '2027-07-03', '']],
    B: [['sch.toussaint', '2026-10-17', '2026-11-02'], ['sch.noel', '2026-12-19', '2027-01-04'], ['sch.hiver', '2027-02-20', '2027-03-08'], ['sch.paques', '2027-04-17', '2027-05-03'], ['sch.ascension', '2027-05-06', '2027-05-10'], ['sch.ete', '2027-07-03', '']],
    C: [['sch.toussaint', '2026-10-17', '2026-11-02'], ['sch.noel', '2026-12-19', '2027-01-04'], ['sch.hiver', '2027-02-06', '2027-02-22'], ['sch.paques', '2027-04-03', '2027-04-19'], ['sch.ascension', '2027-05-06', '2027-05-10'], ['sch.ete', '2027-07-03', '']]
  };
  const ACADEMIES = [ // [código, nombre, zona]
    ['besancon', 'Besançon', 'A'], ['bordeaux', 'Bordeaux (Dordogne, Périgueux)', 'A'], ['clermont', 'Clermont-Ferrand', 'A'], ['dijon', 'Dijon', 'A'], ['grenoble', 'Grenoble', 'A'], ['limoges', 'Limoges', 'A'], ['lyon', 'Lyon', 'A'], ['poitiers', 'Poitiers', 'A'],
    ['aix', 'Aix-Marseille', 'B'], ['amiens', 'Amiens', 'B'], ['lille', 'Lille', 'B'], ['nancy', 'Nancy-Metz', 'B'], ['nantes', 'Nantes', 'B'], ['nice', 'Nice', 'B'], ['normandie', 'Normandie (Caen, Rouen)', 'B'], ['orleans', 'Orléans-Tours', 'B'], ['reims', 'Reims', 'B'], ['rennes', 'Rennes', 'B'], ['strasbourg', 'Strasbourg', 'B'],
    ['creteil', 'Créteil', 'C'], ['montpellier', 'Montpellier', 'C'], ['paris', 'Paris', 'C'], ['toulouse', 'Toulouse', 'C'], ['versailles', 'Versailles', 'C']
  ];

  // Vacaciones escolares de España 2026-2027, mismo formato (start = primer día libre, end = día de reanudación).
  // La Rioja: Resolución 34/2026 (BOR de 16/04/2026). Las demás: tabla de micole.net consultada el 10/12/2026 (orientativas;
  // en Andalucía son las de Cádiz y en Navarra y País Vasco cambian según el centro). Sin datos: Asturias, Cantabria, Ceuta y Melilla.
  const esYear = (nA, nB, sA, sB, ete) => [['sch.es_noel', nA, nB], ['sch.es_ss', sA, sB], ['sch.es_ete', ete, '']];
  const SCHOOL_ES = {
    'ES-AN': esYear('2026-12-23', '2027-01-09', '2027-03-22', '2027-03-29', '2027-06-24'),
    'ES-AR': esYear('2026-12-23', '2027-01-07', '2027-03-25', '2027-04-03', '2027-06-19'),
    'ES-CL': esYear('2026-12-23', '2027-01-11', '2027-03-20', '2027-03-31', '2027-06-25'),
    'ES-CM': esYear('2026-12-23', '2027-01-09', '2027-03-22', '2027-03-30', '2027-06-23'),
    'ES-CN': esYear('2026-12-22', '2027-01-08', '2027-03-22', '2027-03-27', '2027-06-23'),
    'ES-CT': esYear('2026-12-22', '2027-01-08', '2027-03-20', '2027-03-30', '2027-06-22'),
    'ES-EX': esYear('2026-12-23', '2027-01-08', '2027-03-22', '2027-03-30', '2027-06-19'),
    'ES-GA': esYear('2026-12-22', '2027-01-08', '2027-03-22', '2027-03-30', '2027-06-22'),
    'ES-IB': esYear('2026-12-23', '2027-01-07', '2027-03-25', '2027-04-05', '2027-06-19'),
    'ES-MC': esYear('2026-12-23', '2027-01-07', '2027-03-22', '2027-03-30', '2027-06-23'),
    'ES-MD': esYear('2026-12-23', '2027-01-09', '2027-03-19', '2027-03-30', '2027-06-19'),
    'ES-NC': esYear('2026-12-23', '2027-01-11', '2027-03-25', '2027-04-05', '2027-06-23'),
    'ES-PV': esYear('2026-12-24', '2027-01-07', '2027-03-25', '2027-03-30', '2027-06-19'),
    'ES-RI': esYear('2026-12-23', '2027-01-07', '2027-03-25', '2027-04-03', '2027-06-23'),
    'ES-VC': esYear('2026-12-22', '2027-01-07', '2027-03-25', '2027-04-06', '2027-06-19')
  };
  // Ciudad francesa -> academia (solo las más habituales; si no está, se elige a mano)
  const FR_ALIAS = { perigueux: 'bordeaux', bergerac: 'bordeaux', sarlat: 'bordeaux', pau: 'bordeaux', bayonne: 'bordeaux', agen: 'bordeaux', marseille: 'aix', avignon: 'aix', caen: 'normandie', rouen: 'normandie', lehavre: 'normandie', tours: 'orleans', metz: 'nancy', saintetienne: 'lyon', brest: 'rennes', angers: 'nantes', lemans: 'nantes', perpignan: 'montpellier', nimes: 'montpellier', toulon: 'nice', annecy: 'grenoble', mulhouse: 'strasbourg' };
  function frenchAcademy(name) {
    const n = norm(name); if (!n) return '';
    if (FR_ALIAS[n]) return FR_ALIAS[n];
    const a = ACADEMIES.find(x => x[0] === n || norm(x[1].split(' (')[0]) === n);
    return a ? a[0] : '';
  }

  // Departamentos franceses de cada académie (Córcega y ultramar no están en la lista de académies)
  const DEPTS = { besancon: '25 39 70 90', bordeaux: '24 33 40 47 64', clermont: '03 15 43 63', dijon: '21 58 71 89', grenoble: '07 26 38 73 74', limoges: '19 23 87', lyon: '01 42 69', poitiers: '16 17 79 86',
    aix: '04 05 13 84', amiens: '02 60 80', lille: '59 62', nancy: '54 55 57 88', nantes: '44 49 53 72 85', nice: '06 83', normandie: '14 27 50 61 76', orleans: '18 28 36 37 41 45', reims: '08 10 51 52', rennes: '22 29 35 56', strasbourg: '67 68',
    creteil: '77 93 94', montpellier: '11 30 34 48 66', paris: '75', toulouse: '09 12 31 32 46 65 81 82', versailles: '78 91 92 95' };
  function academyOfDept(code) { return Object.keys(DEPTS).find(a => DEPTS[a].split(' ').includes(code)) || ''; }
  // Nombre de la comunidad (en es/fr/en) -> código ISO
  const ES_ADMIN = [['andalu', 'ES-AN'], ['aragon', 'ES-AR'], ['asturi', 'ES-AS'], ['cantabri', 'ES-CB'], ['ceuta', 'ES-CE'], ['mancha', 'ES-CM'], ['leon', 'ES-CL'], ['canar', 'ES-CN'], ['catal', 'ES-CT'], ['tremadur', 'ES-EX'], ['galic', 'ES-GA'], ['balear', 'ES-IB'], ['murci', 'ES-MC'], ['madrid', 'ES-MD'], ['melilla', 'ES-ML'], ['navarr', 'ES-NC'], ['vasc', 'ES-PV'], ['basque', 'ES-PV'], ['rioja', 'ES-RI'], ['valenc', 'ES-VC']];
  function esRegionOf(admin) { const n = norm(admin), x = ES_ADMIN.find(a => n.includes(a[0])); return x ? x[1] : ''; }
  // Ciudades conocidas sin internet que empiezan por lo escrito
  function localCities(text, cc) {
    const n = norm(text), out = [];
    if (!cc || cc === 'ES') Object.keys(ES_CITIES).forEach(k => { if (norm(k).startsWith(n)) out.push({ name: k, country: 'ES', region: ES_CITIES[k][0], academy: '' }); });
    if (!cc || cc === 'FR') ACADEMIES.forEach(a => { const name = a[1].split(' (')[0]; if (norm(name).startsWith(n)) out.push({ name, country: 'FR', region: '', academy: a[0] }); });
    return out;
  }

  // ---------- Lugares ----------
  // Países con datos en Nager.Date (https://date.nager.at)
  const NAGER = 'AD AL AR AT AU AX BA BB BE BG BJ BO BR BS BW BY BZ CA CD CH CL CN CO CR CU CY CZ DE DK DO EC EE EG ES FI FO FR GA GB GD GE GG GI GL GM GR GT GY HN HR HT HU ID IE IM IS IT JE JM JP KR KZ LI LS LT LU LV MA MC MD ME MG MK MT MX MZ NA NE NG NI NL NO NZ PA PE PG PL PR PT PY RO RS RU SE SG SI SJ SK SM SR SV TN TR UA US UY VA VE VN ZA'.split(' ');
  const EXTRA = 'DZ SA AE QA KW BH OM JO LB SY IQ PS LY SD SN ML MR PK BD IN IR AF'.split(' '); // sin datos oficiales: se pueden usar con fiestas locales propias
  const ES_REGIONS = [['ES-AN', 'Andalucía'], ['ES-AR', 'Aragón'], ['ES-AS', 'Asturias'], ['ES-CB', 'Cantabria'], ['ES-CE', 'Ceuta'], ['ES-CL', 'Castilla y León'], ['ES-CM', 'Castilla-La Mancha'], ['ES-CN', 'Canarias'], ['ES-CT', 'Cataluña'], ['ES-EX', 'Extremadura'], ['ES-GA', 'Galicia'], ['ES-IB', 'Baleares'], ['ES-MC', 'Murcia'], ['ES-MD', 'Madrid'], ['ES-ML', 'Melilla'], ['ES-NC', 'Navarra'], ['ES-PV', 'País Vasco'], ['ES-RI', 'La Rioja'], ['ES-VC', 'C. Valenciana']];
  const ES_LANG = 'ES MX AR CL CO PE VE EC BO PY UY CR PA GT HN NI SV DO CU PR'.split(' ');
  const FR_LANG = 'FR BE LU MC MG GA BJ NE CD HT'.split(' ');


  // ---------- Fiestas locales de ciudades españolas (habituales, según los calendarios laborales de 2026) ----------
  // md = fecha fija "MM-DD"; e = días desde el Domingo de Pascua (fiesta móvil); a = fecha aproximada o variable.
  const ES_CITIES = {
    'Madrid': ['ES-MD', [['05-15', 'San Isidro Labrador'], ['11-09', 'Virgen de la Almudena']]],
    'Barcelona': ['ES-CT', [[50, 'Lunes de Pascua Granada'], ['09-24', 'La Mercè']]],
    'Valencia': ['ES-VC', [['01-22', 'San Vicente Mártir'], [8, 'Lunes de San Vicente Ferrer', 1]]],
    'Sevilla': ['ES-AN', [[17, 'Miércoles de Feria', 1], [60, 'Corpus Christi']]],
    'Zaragoza': ['ES-AR', [['01-29', 'San Valero'], ['03-05', 'Cincomarzada']]],
    'Málaga': ['ES-AN', [['08-19', 'Incorporación de Málaga a la Corona de Castilla'], ['09-08', 'Virgen de la Victoria']]],
    'Murcia': ['ES-MC', [[2, 'Bando de la Huerta'], ['09-15', 'La Bien Aparecida']]],
    'Bilbao': ['ES-PV', [['07-31', 'San Ignacio'], ['08-28', 'Viernes de Semana Grande', 1]]],
    'Alicante': ['ES-VC', [[11, 'Santa Faz'], ['06-23', 'Hogueras de San Juan']]],
    'Granada': ['ES-AN', [['01-02', 'Toma de Granada'], [60, 'Corpus Christi']]],
    'Valladolid': ['ES-CL', [['05-13', 'San Pedro Regalado'], ['09-08', 'Virgen de San Lorenzo']]],
    'Pamplona': ['ES-NC', [[1, 'Lunes de Pascua']]],
    'Vigo': ['ES-GA', [['03-28', 'Día de la Reconquista de Vigo'], ['08-17', 'San Roque']]],
    'Gijón': ['ES-AS', [[-47, 'Martes de Carnaval', 1], ['06-29', 'San Pedro']]],
    'Oviedo': ['ES-AS', [[51, 'Martes de Campo'], ['09-21', 'San Mateo']]],
    'Santander': ['ES-CB', [['05-25', 'Virgen del Mar', 1], ['07-25', 'Santiago Apóstol']]],
    'Salamanca': ['ES-CL', [['06-12', 'San Juan de Sahagún'], ['09-08', 'Virgen de la Vega']]],
    'Burgos': ['ES-CL', [['06-20', 'Curpillos', 1], ['06-30', 'San Pedro']]],
    'Toledo': ['ES-CM', [['01-23', 'San Ildefonso'], [1, 'Lunes de Pascua']]],
    'Tarragona': ['ES-CT', [['08-19', 'Sant Magí'], ['09-23', 'Santa Tecla']]],
    'Palma': ['ES-IB', [['01-20', 'San Sebastián'], ['06-24', 'San Juan']]],
    'San Sebastián': ['ES-PV', [['01-20', 'San Sebastián'], ['07-31', 'San Ignacio']]],
    'León': ['ES-CL', [['06-24', 'San Juan'], ['10-05', 'San Froilán']]],
    'Logroño': ['ES-RI', [['06-11', 'San Bernabé'], ['09-21', 'San Mateo']]]
  };
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); }
  function spanishCity(name) {
    const n = norm(name); if (!n) return null;
    const alias = { palmademallorca: 'palma', donostia: 'sansebastian', donostiasansebastian: 'sansebastian', vitoriagasteiz: null };
    const key = alias[n] !== undefined ? alias[n] : n;
    for (const k of Object.keys(ES_CITIES)) if (norm(k) === key) return { name: k, region: ES_CITIES[k][0], locals: ES_CITIES[k][1] };
    return null;
  }
  function cityLocals(city, y) {
    const E = easter(y);
    return city.locals.map(l => ({ date: typeof l[0] === 'number' ? ymd(addDays(E, l[0])) : y + '-' + l[0], name: l[1], approx: !!l[2] }));
  }

  root.Festivos = { ymd, parse, addDays, easter, franceHolidays, riojaHolidays, muslimHolidays, setHijriTable, hijriParts, hijriMonthName, hijriMonthStart, hijriMonthLength, SCHOOL, SCHOOL_ES, ACADEMIES, frenchAcademy, academyOfDept, esRegionOf, localCities, norm, NAGER, EXTRA, ES_REGIONS, ES_LANG, FR_LANG, ES_CITIES, spanishCity, cityLocals };
  if (typeof module !== 'undefined') module.exports = root.Festivos;
})(typeof window !== 'undefined' ? window : globalThis);
