// Datenmodell. Jede Woche ist ein eigener Plan:
// {
//   woche: "2026-W53",
//   personen: [{ id, name }],            // Kopie, damit alte Pläne gleich bleiben
//   eintraege: { personId: { tag: Eintrag } },
//   besondere: { tag: { titel, unterzeile } },
//   geteilt: null | { am, stand }        // Stand beim letzten Teilen
// }
// Eintrag: { typ: "dienst"|"zeit"|"frei"|"urlaub"|"krank",
//            zeit, optional, notiz, notizZeigen }
(function () {
  const kopie = (x) => JSON.parse(JSON.stringify(x));

  function neuerPlan(woche, mitarbeiter) {
    return {
      woche: woche.schluessel,
      personen: mitarbeiter.filter((m) => m.aktiv !== false).map(({ id, name }) => ({ id, name })),
      eintraege: {}, besondere: {}, geteilt: null,
    };
  }

  const eintrag = (plan, personId, tag) => (plan.eintraege[personId] || {})[tag] || null;

  function setzeEintrag(plan, personId, tag, wert) {
    if (!plan.eintraege[personId]) plan.eintraege[personId] = {};
    if (wert) plan.eintraege[personId][tag] = wert;
    else delete plan.eintraege[personId][tag];
  }

  // Text, wie er im Export steht. "Krank" erscheint dort nie.
  function exportText(e) {
    if (!e) return '–';
    const text = {
      dienst: 'D', zeit: e.zeit, frei: 'Frei', urlaub: 'Urlaub', krank: 'Abwesend',
    }[e.typ];
    return text + (e.optional ? '*' : '');
  }

  const sichtbareNotiz = (e) => (e && e.notizZeigen && e.notiz ? e.notiz.trim() : '');

  // Alles, was die Gruppe im Bild sieht. Nur daran werden Änderungen erkannt,
  // damit z. B. eine private Notiz nichts als "geändert" markiert.
  function sichtbarerStand(plan) {
    const zellen = {};
    for (const p of plan.personen) {
      for (const tag of Object.keys(plan.eintraege[p.id] || {})) {
        const e = eintrag(plan, p.id, tag);
        zellen[`${p.id}|${tag}`] = [exportText(e), sichtbareNotiz(e)].join('\n');
      }
    }
    return { zellen, besondere: kopie(plan.besondere), namen: plan.personen.map((p) => p.name) };
  }

  function alsGeteiltMerken(plan, am = new Date()) {
    plan.geteilt = { am: am.toISOString(), stand: sichtbarerStand(plan) };
  }

  // { aktualisiert, zellen: Set("personId|tag") } im Vergleich zum letzten Teilen
  function aenderungen(plan) {
    const zellen = new Set();
    if (!plan.geteilt) return { aktualisiert: false, zellen };
    const alt = plan.geteilt.stand;
    const neu = sichtbarerStand(plan);
    for (const k of new Set([...Object.keys(alt.zellen), ...Object.keys(neu.zellen)])) {
      if (alt.zellen[k] !== neu.zellen[k]) zellen.add(k);
    }
    const sortiert = (b) => JSON.stringify(Object.keys(b).sort()
      .map((t) => [t, b[t].titel || '', b[t].unterzeile || '']));
    const rest = sortiert(alt.besondere) !== sortiert(neu.besondere)
      || JSON.stringify(alt.namen) !== JSON.stringify(neu.namen);
    return { aktualisiert: zellen.size > 0 || rest, zellen };
  }

  const hatEintraege = (plan, personId) => Object.keys(plan.eintraege[personId] || {}).length > 0;

  function istLeer(plan) {
    return !plan || (!Object.keys(plan.eintraege).some((id) => hatEintraege(plan, id))
      && !Object.keys(plan.besondere).length);
  }

  // "leer" | "arbeit" | "geteilt" | "geaendert"
  function status(plan) {
    if (plan && plan.geteilt) return aenderungen(plan).aktualisiert ? 'geaendert' : 'geteilt';
    return istLeer(plan) ? 'leer' : 'arbeit';
  }

  const arbeitet = (e) => !!e && (e.typ === 'dienst' || e.typ === 'zeit');

  // Eingeplante Personen an einem Tag, optionale getrennt
  function besetzung(plan, tag) {
    const alle = plan.personen.map((p) => eintrag(plan, p.id, tag)).filter(arbeitet);
    const optional = alle.filter((e) => e.optional).length;
    return { fest: alle.length - optional, optional };
  }

  // Diensttage und freie Tage einer Person in der Woche
  function tageVon(plan, personId) {
    const alle = Object.values(plan.eintraege[personId] || {});
    const dienste = alle.filter(arbeitet);
    const optional = dienste.filter((e) => e.optional).length;
    return {
      dienst: dienste.length - optional, optional,
      frei: alle.filter((e) => e.typ === 'frei').length,
    };
  }

  // Übernimmt die Dienste einer anderen Woche, Wochentag für Wochentag.
  // Nicht übernommen werden besondere Tage, Notizen und Krankmeldungen.
  function uebernehmen(ziel, zielWoche, quelle, quellWoche) {
    ziel.eintraege = {};
    for (const p of ziel.personen) {
      quellWoche.tage.forEach((tag, i) => {
        const e = eintrag(quelle, p.id, tag);
        if (!e || e.typ === 'krank') return;
        const neu = { typ: e.typ, optional: !!e.optional };
        if (e.typ === 'zeit') neu.zeit = e.zeit;
        setzeEintrag(ziel, p.id, zielWoche.tage[i], neu);
      });
    }
  }

  // Bringt Namen und Reihenfolge eines Plans auf den Stand der Mitarbeiterliste.
  // Deaktivierte bleiben, solange sie in dieser Woche noch Einträge haben.
  function personenAngleichen(plan, mitarbeiter) {
    plan.personen = mitarbeiter
      .filter((m) => m.aktiv !== false || hatEintraege(plan, m.id))
      .map(({ id, name }) => ({ id, name }));
  }

  window.Modell = {
    kopie, neuerPlan, eintrag, setzeEintrag, exportText, sichtbareNotiz,
    alsGeteiltMerken, aenderungen, istLeer, status, besetzung, tageVon,
    uebernehmen, personenAngleichen,
  };
})();
