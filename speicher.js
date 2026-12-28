// Speichert alles nur auf diesem Gerät.
(function () {
  const ORT = 'dienstplan';

  const leer = () => ({
    version: 1,
    mitarbeiter: [],   // { id, name, aktiv }
    plaene: {},        // "2026-W53": Plan
    einstellungen: {
      land: '', mindest: 0, zeiten: [], leereAusblenden: false,
      aenderungenZeigen: true, sicherungAm: null,
    },
  });

  const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  // Prüft eine Sicherung, bevor sie etwas ersetzt. Wirft bei falschen Dateien.
  function pruefen(d) {
    const TYPEN = ['dienst', 'zeit', 'frei', 'urlaub', 'krank'];
    const personOk = (p) => istObjekt(p) && typeof p.id === 'string' && typeof p.name === 'string';
    const eintragOk = (e) => istObjekt(e) && TYPEN.includes(e.typ)
      && (e.typ !== 'zeit' || /^\d\d:\d\d$/.test(e.zeit));
    const planOk = ([k, p]) => /^\d{4}-W\d\d$/.test(k) && istObjekt(p)
      && Array.isArray(p.personen) && p.personen.every(personOk)
      && istObjekt(p.besondere) && Object.values(p.besondere).every(istObjekt)
      && istObjekt(p.eintraege)
      && Object.values(p.eintraege).every((t) => istObjekt(t) && Object.values(t).every(eintragOk))
      && (!p.geteilt || (istObjekt(p.geteilt.stand) && istObjekt(p.geteilt.stand.zellen)
        && istObjekt(p.geteilt.stand.besondere)));
    const ok = istObjekt(d) && d.version === 1
      && Array.isArray(d.mitarbeiter) && d.mitarbeiter.every(personOk)
      && istObjekt(d.plaene) && Object.entries(d.plaene).every(planOk);
    if (!ok) throw new Error('Das ist keine gültige Dienstplan-Sicherung.');
    const basis = leer();
    const e = { ...basis.einstellungen, ...(istObjekt(d.einstellungen) ? d.einstellungen : {}) };
    if (!Array.isArray(e.zeiten)) e.zeiten = [];
    return { ...basis, mitarbeiter: d.mitarbeiter, plaene: d.plaene, einstellungen: e };
  }

  function laden() {
    const text = localStorage.getItem(ORT);
    if (!text) return { daten: leer(), defekt: false };
    try {
      return { daten: pruefen(JSON.parse(text)), defekt: false };
    } catch (e) {
      // Nichts wegwerfen: den alten Inhalt beiseitelegen
      localStorage.setItem(`${ORT}_defekt`, text);
      return { daten: leer(), defekt: true };
    }
  }

  const speichern = (daten) => localStorage.setItem(ORT, JSON.stringify(daten));

  window.Speicher = { leer, pruefen, laden, speichern };
})();
