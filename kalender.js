// Kalenderwochen (ISO 8601) und gesetzliche Feiertage.
// Ein Tag ist immer ein Text wie "2026-12-28". Gerechnet wird in UTC,
// damit die Zeitumstellung nichts verschiebt.
(function () {
  const TAG_MS = 86400000;
  const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

  const zwei = (n) => String(n).padStart(2, '0');
  const zuDatum = (tag) => new Date(tag + 'T00:00:00Z');
  const zuTag = (datum) => datum.toISOString().slice(0, 10);
  const plusTage = (tag, n) => zuTag(new Date(zuDatum(tag).getTime() + n * TAG_MS));
  const tagAus = (jahr, monat, t) => zuTag(new Date(Date.UTC(jahr, monat - 1, t)));

  // Heutiger Tag nach der Uhr des Geräts
  function heute(jetzt = new Date()) {
    return `${jetzt.getFullYear()}-${zwei(jetzt.getMonth() + 1)}-${zwei(jetzt.getDate())}`;
  }

  function montagVon(tag) {
    return plusTage(tag, -((zuDatum(tag).getUTCDay() + 6) % 7));
  }

  // Der Donnerstag entscheidet, zu welchem Jahr eine Woche gehört.
  function wocheVon(tag) {
    const montag = montagVon(tag);
    const donnerstag = plusTage(montag, 3);
    const jahr = Number(donnerstag.slice(0, 4));
    const ersterMontag = montagVon(`${jahr}-01-04`);
    const kw = Math.round((zuDatum(montag) - zuDatum(ersterMontag)) / (7 * TAG_MS)) + 1;
    return {
      schluessel: `${jahr}-W${zwei(kw)}`,
      jahr, kw, montag,
      tage: WOCHENTAGE.map((_, i) => plusTage(montag, i)),
    };
  }

  const nachbarWoche = (woche, schritte) => wocheVon(plusTage(woche.montag, 7 * schritte));

  const kurz = (tag) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.`;
  const lang = (tag) => kurz(tag) + tag.slice(0, 4);

  function ostersonntag(j) {
    const a = j % 19, b = Math.floor(j / 100), c = j % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const x = h + l - 7 * m + 114;
    return tagAus(j, Math.floor(x / 31), (x % 31) + 1);
  }

  const BUNDESLAENDER = {
    BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg',
    HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen', MV: 'Mecklenburg-Vorpommern',
    NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz',
    SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt',
    SH: 'Schleswig-Holstein', TH: 'Thüringen',
  };

  // Ergebnis: { "2027-01-01": "Neujahr", ... }
  // Ohne Bundesland nur die bundesweiten Feiertage. Feiertage, die nur in
  // einzelnen Gemeinden gelten, fehlen (Ausnahme: Mariä Himmelfahrt in Bayern,
  // dort gilt er in den meisten Gemeinden).
  function feiertage(jahr, land) {
    const f = {};
    const fest = (monat, t, name) => { f[tagAus(jahr, monat, t)] = name; };
    const ostern = ostersonntag(jahr);
    const beweglich = (n, name) => { f[plusTage(ostern, n)] = name; };
    const in_ = (...laender) => laender.includes(land);

    fest(1, 1, 'Neujahr');
    fest(5, 1, 'Tag der Arbeit');
    fest(10, 3, 'Tag der Dt. Einheit');
    fest(12, 25, '1. Weihnachtstag');
    fest(12, 26, '2. Weihnachtstag');
    beweglich(-2, 'Karfreitag');
    beweglich(1, 'Ostermontag');
    beweglich(39, 'Christi Himmelfahrt');
    beweglich(50, 'Pfingstmontag');

    if (in_('BW', 'BY', 'ST')) fest(1, 6, 'Hl. Drei Könige');
    if ((in_('BE') && jahr >= 2019) || (in_('MV') && jahr >= 2023)) fest(3, 8, 'Frauentag');
    if (in_('BB')) { beweglich(0, 'Ostersonntag'); beweglich(49, 'Pfingstsonntag'); }
    if (in_('BW', 'BY', 'HE', 'NW', 'RP', 'SL')) beweglich(60, 'Fronleichnam');
    if (in_('SL', 'BY')) fest(8, 15, 'Mariä Himmelfahrt');
    if (in_('TH') && jahr >= 2019) fest(9, 20, 'Weltkindertag');
    if (jahr === 2017 || in_('BB', 'MV', 'SN', 'ST', 'TH')
      || (in_('HB', 'HH', 'NI', 'SH') && jahr >= 2018)) fest(10, 31, 'Reformationstag');
    if (in_('BW', 'BY', 'NW', 'RP', 'SL')) fest(11, 1, 'Allerheiligen');
    if (in_('SN')) {
      // Mittwoch vor dem 23. November
      const t = tagAus(jahr, 11, 22);
      f[plusTage(t, -((zuDatum(t).getUTCDay() + 4) % 7))] = 'Buß- und Bettag';
    }
    return f;
  }

  const feiertagAm = (tag, land) => feiertage(Number(tag.slice(0, 4)), land)[tag] || '';

  window.Kalender = {
    WOCHENTAGE, BUNDESLAENDER, heute, plusTage, montagVon, wocheVon, nachbarWoche,
    kurz, lang, ostersonntag, feiertage, feiertagAm,
  };
})();
