// Bedienoberfläche
(function () {
  const K = Kalender, M = Modell;
  const $ = (id) => document.getElementById(id);
  const STATUS = {
    leer: 'Leer', arbeit: 'In Arbeit', geteilt: 'Geteilt', geaendert: 'Nach Teilen geändert',
  };
  const TYPNAMEN = { dienst: 'D', frei: 'Frei', urlaub: 'Urlaub', krank: 'Krank' };

  const geladen = Speicher.laden();
  let daten = geladen.daten;
  let woche = K.wocheVon(K.heute());
  let verlauf = []; // für "Rückgängig": { schluessel, montag, vorher }

  // ---------- Helfer ----------

  // Baut ein HTML-Element. Texte werden nie als HTML gelesen.
  function h(art, attribute, ...kinder) {
    const el = document.createElement(art);
    for (const [k, v] of Object.entries(attribute || {})) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kinder.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  }

  let meldungUhr;
  function melde(text) {
    $('meldung').textContent = text;
    $('meldung').hidden = false;
    clearTimeout(meldungUhr);
    meldungUhr = setTimeout(() => { $('meldung').hidden = true; }, 3500);
  }

  function sichern() {
    try {
      Speicher.speichern(daten);
    } catch (e) {
      alert('Speichern hat nicht geklappt. Bitte unter "Mehr" eine Sicherung speichern.');
    }
  }

  const planVon = (w) => daten.plaene[w.schluessel] || M.neuerPlan(w, daten.mitarbeiter);

  // Jede Änderung läuft hier durch: merken, ändern, speichern, neu zeichnen.
  function aendern(tun) {
    const s = woche.schluessel;
    const vorher = daten.plaene[s] ? JSON.stringify(daten.plaene[s]) : null;
    const plan = M.kopie(planVon(woche));
    tun(plan);
    if (vorher === JSON.stringify(plan)) return;
    verlauf.push({ schluessel: s, montag: woche.montag, vorher });
    if (verlauf.length > 50) verlauf.shift();
    daten.plaene[s] = plan;
    sichern();
    zeichnen();
  }

  function rueckgaengig() {
    const letzte = verlauf.pop();
    if (!letzte) return;
    const jetzt = daten.plaene[letzte.schluessel];
    woche = K.wocheVon(letzte.montag);
    if (letzte.vorher) {
      const plan = JSON.parse(letzte.vorher);
      plan.geteilt = jetzt.geteilt;     // Teilen lässt sich nicht rückgängig machen
      plan.personen = jetzt.personen;   // Mitarbeiterliste bleibt aktuell
      daten.plaene[letzte.schluessel] = plan;
    } else if (jetzt.geteilt) {
      jetzt.eintraege = {};
      jetzt.besondere = {};
    } else {
      delete daten.plaene[letzte.schluessel];
    }
    sichern();
    zeichnen();
    melde(`Rückgängig gemacht (KW ${woche.kw})`);
  }

  function geheZu(w) {
    woche = w;
    zeichnen();
  }

  // ---------- Wochenplan ----------

  function zellenText(e) {
    if (!e) return '–';
    return (e.typ === 'zeit' ? e.zeit : TYPNAMEN[e.typ]) + (e.optional ? '*' : '');
  }

  function zeichnen() {
    const plan = planVon(woche);
    const { tage } = woche;
    const s = M.status(daten.plaene[woche.schluessel]);
    const heute = K.heute();

    $('woche').replaceChildren(
      h('b', {}, `KW ${woche.kw} · ${K.kurz(tage[0])} – ${K.kurz(tage[6])}`),
      h('span', {}, `${woche.jahr} `, h('span', { class: `status ${s}` }, STATUS[s])),
    );
    $('undo').disabled = !verlauf.length;
    $('heute').disabled = woche.schluessel === K.wocheVon(heute).schluessel;
    $('teilen').disabled = $('kopieren').disabled = !plan.personen.length;

    if (!plan.personen.length) {
      $('raster').replaceChildren(h('div', { class: 'leerhinweis' },
        h('p', {}, 'Lege zuerst deine Mitarbeiter an. Danach erscheint hier der Wochenplan.'),
        h('button', { class: 'haupt', onclick: mitarbeiterBlatt }, 'Mitarbeiter anlegen')));
      return;
    }

    const feiertage = tage.map((t) => K.feiertagAm(t, daten.einstellungen.land));
    const ton = (i) => (i >= 5 || feiertage[i] ? 'getoent' : '');
    const oben = $('raster').scrollTop;

    const kopf = h('tr', {}, h('th', { class: 'namen' }), tage.map((t, i) => h('th', { class: ton(i) },
      h('button', { class: `tag${t === heute ? ' heute' : ''}`, 'aria-label': `Besonderer Tag ${K.lang(t)}`, onclick: () => besondersBlatt(i) },
        h('b', {}, K.WOCHENTAGE[i]), h('span', {}, K.kurz(t)),
        feiertage[i] && h('em', {}, feiertage[i])))));

    // Titel: gleiche Titel an Folgetagen werden verbunden. Unterzeilen je Tag darunter.
    const unterzeilen = tage.map((t) => (plan.besondere[t] || {}).unterzeile || '');
    const mitUnter = unterzeilen.some(Boolean);
    const tagKnopf = (i, klasse, text) => h('button', {
      class: `besonders ${klasse}`, 'aria-label': `Besonderer Tag ${K.lang(tage[i])}: ${text === '+' ? 'anlegen' : text || 'ändern'}`,
      onclick: () => besondersBlatt(i),
    }, text);
    const titelZellen = [];
    for (let i = 0; i < 7;) {
      const titel = (plan.besondere[tage[i]] || {}).titel;
      let n = 1;
      while (titel && i + n < 7 && (plan.besondere[tage[i + n]] || {}).titel === titel) n++;
      titelZellen.push(h('td', { colSpan: n, class: titel ? '' : ton(i) }, tagKnopf(i, titel ? 'titel' : '', titel || (unterzeilen[i] ? '' : '+'))));
      i += n;
    }
    const besonders = [
      h('tr', {}, h('th', { class: 'namen', rowSpan: mitUnter ? 2 : 1 }, h('small', {}, 'Besondere Tage')), titelZellen),
      mitUnter && h('tr', {}, tage.map((t, i) => h('td', { class: ton(i) }, tagKnopf(i, unterzeilen[i] ? 'unter' : '', unterzeilen[i])))),
    ];

    const zeilen = plan.personen.map((p) => {
      const n = M.tageVon(plan, p.id);
      return h('tr', {},
        h('th', { class: 'namen' }, p.name,
          h('small', {}, `${n.dienst}${n.optional ? `+${n.optional}*` : ''} D · ${n.frei} F`)),
        tage.map((t, i) => {
          const e = M.eintrag(plan, p.id, t);
          return h('td', { class: ton(i) }, h('button', {
            class: `zelle ${e ? e.typ : ''}${e && e.optional ? ' optional' : ''}${e && e.notiz ? ' notiz' : ''}`,
            'aria-label': `${p.name}, ${K.WOCHENTAGE[i]} ${K.kurz(t)}: ${e ? zellenText(e) : 'leer'}`,
            onclick: () => eintragBlatt(p, i),
          }, zellenText(e)));
        }));
    });

    const mindest = Number(daten.einstellungen.mindest) || 0;
    const summe = h('tr', {}, h('th', { class: 'namen' }, h('small', {}, mindest ? `Besetzung (mind. ${mindest})` : 'Besetzung')),
      tage.map((t, i) => {
        const n = M.besetzung(plan, t);
        const wenig = n.fest < mindest;
        return h('td', { class: ton(i) }, h('div', { class: `zahl${wenig ? ' wenig' : ''}` },
          h('b', {}, `${wenig ? '⚠︎' : ''}${n.fest}`), n.optional ? `+ ${n.optional} opt.` : ''));
      }));

    $('raster').replaceChildren(h('table', {}, h('thead', {}, kopf), h('tbody', {}, ...besonders, zeilen, summe)));
    $('raster').scrollTop = oben;
  }

  // ---------- Blätter (Fenster von unten) ----------

  let beimSchliessen = null;
  function oeffne(titel, inhalt, fertig) {
    schliesse();
    $('blatt').replaceChildren(h('section', { class: 'karte', role: 'dialog', 'aria-label': titel },
      h('header', {}, h('h2', {}, titel),
        fertig && h('button', { onclick: schliesse }, 'Abbrechen'),
        h('button', { class: fertig ? 'haupt' : '', onclick: fertig || schliesse }, fertig ? 'Fertig' : 'Schließen')),
      h('div', { class: 'inhalt' }, inhalt)));
    $('blatt').hidden = false;
  }

  function schliesse() {
    if (document.activeElement) document.activeElement.blur(); // Eingaben übernehmen, Tastatur zu
    $('blatt').hidden = true;
    $('blatt').replaceChildren();
    const f = beimSchliessen;
    beimSchliessen = null;
    if (f) f();
  }

  function schalter(text, an, beiWechsel) {
    const box = h('input', { type: 'checkbox', checked: !!an, onchange: () => beiWechsel(box.checked) });
    return h('label', { class: 'schalter' }, text, box);
  }

  // Auswahl mehrerer Wochentage
  function tageswahl(gewaehlt, beiWechsel) {
    return h('div', { class: 'tage' }, K.WOCHENTAGE.map((name, i) => {
      const knopf = h('button', {
        class: gewaehlt.has(i) ? 'an' : '', 'aria-pressed': String(gewaehlt.has(i)),
        onclick: () => {
          if (gewaehlt.has(i)) gewaehlt.delete(i); else gewaehlt.add(i);
          knopf.className = gewaehlt.has(i) ? 'an' : '';
          knopf.setAttribute('aria-pressed', String(gewaehlt.has(i)));
          if (beiWechsel) beiWechsel();
        },
      }, name);
      return knopf;
    }));
  }

  function eintragBlatt(person, tagNr) {
    const alt = M.eintrag(planVon(woche), person.id, woche.tage[tagNr]);
    const tage = new Set([tagNr]);
    let optional = !!(alt && alt.optional);
    let notizZeigen = !!(alt && alt.notizZeigen);
    const notiz = h('input', { type: 'text', maxLength: 120, placeholder: 'Kurze Notiz (freiwillig)', value: (alt && alt.notiz) || '' });

    function setze(typ, zeit) {
      if (!tage.size) { melde('Bitte mindestens einen Tag wählen.'); return; }
      let wert = null;
      if (typ) {
        wert = { typ, optional };
        if (typ === 'zeit') {
          wert.zeit = zeit;
          daten.einstellungen.zeiten = [zeit, ...daten.einstellungen.zeiten.filter((z) => z !== zeit)].slice(0, 8);
        }
        const text = notiz.value.trim();
        if (text) { wert.notiz = text; wert.notizZeigen = notizZeigen; }
      }
      schliesse();
      aendern((plan) => tage.forEach((i) => M.setzeEintrag(plan, person.id, woche.tage[i], wert && { ...wert })));
    }

    function fertig() {
      if (auswahl.value && auswahl.value !== (alt && alt.zeit)) setze('zeit', auswahl.value);
      else if (alt) setze(alt.typ, alt.zeit);
      else if (optional || notiz.value.trim() || tage.size > 1) melde('Bitte noch D, Frei oder eine Uhrzeit antippen.');
      else schliesse();
    }

    const typ = (name, text) => h('button', {
      class: `${name || 'leer'}${(alt ? alt.typ : '') === name ? ' gewaehlt' : ''}`, onclick: () => setze(name),
    }, text);
    const zeiten = daten.einstellungen.zeiten;
    const auswahl = h('select', {
      'aria-label': 'Uhrzeit auswählen',
      onchange: () => { auswahl.className = auswahl.value ? 'zeitgewaehlt' : ''; },
    }, h('option', { value: '' }, 'Uhrzeit auswählen …'));
    // Die Liste beginnt um 6 Uhr und endet mit 5:45 Uhr
    for (let i = 0; i < 96; i++) {
      const m = (360 + i * 15) % 1440;
      const z = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      auswahl.append(h('option', { value: z }, z));
    }
    if (alt && alt.zeit) { auswahl.value = alt.zeit; auswahl.className = 'zeitgewaehlt'; }

    oeffne(`${person.name} · ${K.WOCHENTAGE[tagNr]} ${K.kurz(woche.tage[tagNr])}`, [
      h('h3', {}, 'Gilt für diese Tage'), tageswahl(tage),
      schalter('Optional (*)', optional, (an) => { optional = an; }),
      notiz,
      schalter('Notiz im Bild für die Gruppe zeigen', notizZeigen, (an) => { notizZeigen = an; }),
      h('div', { class: 'typen' }, typ('dienst', 'D'), typ('frei', 'Frei'), typ('urlaub', 'Urlaub'), typ('krank', 'Krank'), typ('', 'Leer')),
      h('h3', {}, 'Dienstbeginn'),
      zeiten.length > 0 && h('div', { class: 'reihe', style: 'margin-bottom:8px' }, zeiten.map((z) => h('button', {
        class: `zeitknopf${alt && alt.zeit === z ? ' gewaehlt' : ''}`, onclick: () => setze('zeit', z),
      }, z))),
      auswahl,
      h('p', {}, 'Uhrzeit auswählen, dann oben auf „Fertig“ tippen.'),
    ], fertig);
  }

  function besondersBlatt(tagNr) {
    const { besondere } = planVon(woche);
    const da = besondere[woche.tage[tagNr]];
    // Zusammenhängende Tage mit gleichem Titel gemeinsam bearbeiten
    const tage = new Set([tagNr]);
    const gleich = (i) => da && da.titel && (besondere[woche.tage[i]] || {}).titel === da.titel;
    for (let i = tagNr - 1; i >= 0 && gleich(i); i--) tage.add(i);
    for (let i = tagNr + 1; i < 7 && gleich(i); i++) tage.add(i);
    const vorher = da ? [...tage] : [];

    const titel = h('input', { type: 'text', maxLength: 40, placeholder: 'z. B. Ostern, Hochzeit', value: da ? da.titel : '' });
    const felder = woche.tage.map((t, i) => h('input', {
      type: 'text', maxLength: 30, placeholder: `${K.WOCHENTAGE[i]} ${K.kurz(t)} (z. B. Anreise)`,
      'aria-label': `Unterzeile ${K.WOCHENTAGE[i]}`, value: (besondere[t] || {}).unterzeile || '',
      style: 'margin-bottom:6px',
    }));
    const zeigeFelder = () => felder.forEach((f, i) => { f.hidden = !tage.has(i); });
    zeigeFelder();

    oeffne('Besondere Tage', [
      h('h3', {}, 'Titel'), titel,
      h('h3', {}, 'Tage'), tageswahl(tage, zeigeFelder),
      h('h3', {}, 'Unterzeile je Tag (freiwillig)'), felder,
      da && h('button', {
        class: 'voll gefahr',
        onclick: () => { schliesse(); aendern((plan) => vorher.forEach((i) => delete plan.besondere[woche.tage[i]])); },
      }, 'Diese besonderen Tage entfernen'),
    ], () => {
      schliesse();
      aendern((plan) => {
        vorher.forEach((i) => delete plan.besondere[woche.tage[i]]);
        [...tage].sort().forEach((i) => {
          const wert = { titel: titel.value.trim(), unterzeile: felder[i].value.trim() };
          if (wert.titel || wert.unterzeile) plan.besondere[woche.tage[i]] = wert;
          else delete plan.besondere[woche.tage[i]];
        });
      });
    });
  }

  function wochenzeile(w, beiTipp) {
    const s = M.status(daten.plaene[w.schluessel]);
    return h('button', { class: `wochenzeile${w.schluessel === woche.schluessel ? ' jetzt' : ''}`, onclick: () => beiTipp(w) },
      h('b', {}, `KW ${w.kw}`), h('span', {}, `${K.lang(w.tage[0])} – ${K.lang(w.tage[6])}`),
      h('span', { class: `status ${s}` }, STATUS[s]));
  }

  function wochenBlatt() {
    let erste = K.nachbarWoche(woche, -26);
    let letzte = K.nachbarWoche(woche, 52);
    const liste = h('div', {});
    const waehle = (w) => { schliesse(); geheZu(w); };
    function baue() {
      const teile = [];
      let jahr = null;
      for (let w = erste; w.montag <= letzte.montag; w = K.nachbarWoche(w, 1)) {
        if (w.jahr !== jahr) { jahr = w.jahr; teile.push(h('h3', {}, String(jahr))); }
        teile.push(wochenzeile(w, waehle));
      }
      liste.replaceChildren(...teile);
    }
    baue();
    oeffne('Woche auswählen', [
      h('button', {
        class: 'voll',
        onclick: () => {
          const kasten = document.querySelector('.inhalt');
          const hoehe = kasten.scrollHeight;
          erste = K.nachbarWoche(erste, -52);
          baue();
          kasten.scrollTop += kasten.scrollHeight - hoehe;
        },
      }, 'Frühere Wochen'),
      liste,
      h('button', { class: 'voll', onclick: () => { letzte = K.nachbarWoche(letzte, 52); baue(); } }, 'Spätere Wochen'),
    ]);
    const jetzt = document.querySelector('.wochenzeile.jetzt');
    if (jetzt) jetzt.scrollIntoView({ block: 'center' });
  }

  function kopierBlatt() {
    const ziel = woche;
    const quellen = Object.keys(daten.plaene).sort().reverse()
      .filter((s) => s < ziel.schluessel && Object.values(daten.plaene[s].eintraege).some((t) => Object.keys(t).length))
      .map((s) => K.wocheVon(montagAus(s)));
    const uebernimm = (w) => {
      const hat = Object.values(planVon(ziel).eintraege).some((t) => Object.keys(t).length);
      if (hat && !confirm(`KW ${ziel.kw} hat schon Einträge. Durch die Dienste aus KW ${w.kw} ersetzen?`)) return;
      schliesse();
      aendern((plan) => M.uebernehmen(plan, ziel, daten.plaene[w.schluessel], w));
      melde(`Dienste aus KW ${w.kw} übernommen`);
    };
    const vorwoche = K.nachbarWoche(ziel, -1);
    const hatVorwoche = quellen.some((w) => w.schluessel === vorwoche.schluessel);
    oeffne(`Dienste in KW ${ziel.kw} übernehmen`, [
      h('p', {}, 'Nicht übernommen werden besondere Tage, Notizen und Krankmeldungen.'),
      h('button', { class: 'haupt voll', disabled: !hatVorwoche, onclick: () => uebernimm(vorwoche) },
        hatVorwoche ? `Vorwoche kopieren (KW ${vorwoche.kw})` : 'Vorwoche ist leer'),
      h('h3', {}, 'Oder eine andere frühere Woche'),
      quellen.length ? quellen.map((w) => wochenzeile(w, uebernimm)) : h('p', {}, 'Noch keine früheren Wochen geplant.'),
    ]);
  }

  function montagAus(schluessel) {
    const [jahr, kw] = schluessel.split('-W').map(Number);
    return K.plusTage(K.montagVon(`${jahr}-01-04`), (kw - 1) * 7);
  }

  // ---------- Mitarbeiter ----------

  // Gilt für diese und spätere Wochen. Vergangene Pläne bleiben, wie sie waren.
  function mitarbeiterGeaendert() {
    const ab = K.wocheVon(K.heute()).schluessel;
    for (const [s, plan] of Object.entries(daten.plaene)) {
      if (s >= ab) M.personenAngleichen(plan, daten.mitarbeiter);
    }
    sichern();
    zeichnen();
  }

  function mitarbeiterBlatt() {
    const liste = h('div', {});
    const baue = () => {
      liste.replaceChildren(...daten.mitarbeiter.map((m, i) => {
        const feld = h('input', {
          type: 'text', value: m.name, maxLength: 30, 'aria-label': 'Name',
          onchange: () => {
            const name = feld.value.trim();
            if (!name) { feld.value = m.name; return; }
            m.name = name;
            mitarbeiterGeaendert();
          },
        });
        const tausche = (j) => {
          const a = daten.mitarbeiter;
          [a[i], a[j]] = [a[j], a[i]];
          mitarbeiterGeaendert();
          baue();
        };
        return h('div', { class: `zeile${m.aktiv ? '' : ' aus'}` }, feld,
          h('button', { disabled: i === 0, 'aria-label': `${m.name} nach oben`, onclick: () => tausche(i - 1) }, '↑'),
          h('button', { disabled: i === daten.mitarbeiter.length - 1, 'aria-label': `${m.name} nach unten`, onclick: () => tausche(i + 1) }, '↓'),
          h('button', { onclick: () => { m.aktiv = !m.aktiv; mitarbeiterGeaendert(); baue(); } }, m.aktiv ? 'Pausieren' : 'Aktivieren'));
      }));
    };
    baue();
    const neu = h('input', { type: 'text', placeholder: 'Neuer Name', maxLength: 30, 'aria-label': 'Neuer Name' });
    const anlegen = (ereignis) => {
      ereignis.preventDefault();
      const name = neu.value.trim();
      if (!name) return;
      const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      daten.mitarbeiter.push({ id, name, aktiv: true });
      neu.value = '';
      mitarbeiterGeaendert();
      baue();
    };
    oeffne('Mitarbeiter', [
      liste,
      h('form', { class: 'zeile', onsubmit: anlegen }, neu, h('button', { class: 'haupt', type: 'submit' }, 'Anlegen')),
      h('p', {}, 'Änderungen gelten ab der aktuellen Woche. Vergangene Pläne bleiben unverändert. Wer pausiert, bleibt nur in Wochen stehen, in denen schon etwas eingetragen ist.'),
    ]);
  }

  // ---------- Mehr: Einstellungen und Sicherung ----------

  function mehrBlatt() {
    const e = daten.einstellungen;
    const land = h('select', { 'aria-label': 'Bundesland', onchange: () => { e.land = land.value; sichern(); zeichnen(); } },
      h('option', { value: '' }, 'Nur bundesweite Feiertage'),
      Object.entries(K.BUNDESLAENDER).map(([k, name]) => h('option', { value: k, selected: k === e.land }, name)));
    const mindest = h('select', { 'aria-label': 'Mindestbesetzung', onchange: () => { e.mindest = Number(mindest.value); sichern(); zeichnen(); } },
      Array.from({ length: 21 }, (_, n) => h('option', { value: String(n), selected: n === Number(e.mindest) }, n ? String(n) : 'Keine Warnung')));
    const datei = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { sicherungLaden(datei.files[0]); datei.value = ''; } });

    oeffne('Mehr', [
      h('button', { class: 'voll', onclick: mitarbeiterBlatt }, 'Mitarbeiter verwalten'),
      h('h3', {}, 'Bundesland für Feiertage'), land,
      h('h3', {}, 'Warnen, wenn weniger Personen fest eingeplant sind als'), mindest,
      h('h3', {}, 'Sicherung'),
      h('p', {}, 'Deine Pläne liegen nur auf diesem Gerät. Speichere ab und zu eine Sicherung, zum Beispiel in "Dateien".'),
      h('p', {}, e.sicherungAm ? `Letzte Sicherung: ${K.lang(e.sicherungAm)}` : 'Noch keine Sicherung gespeichert.'),
      h('button', { class: 'voll', onclick: sicherungSpeichern }, 'Sicherung speichern'),
      h('button', { class: 'voll', onclick: () => datei.click() }, 'Sicherung laden'), datei,
    ]);
  }

  // Öffnet das iOS-Teilen-Menü, sonst normaler Download.
  // Ergebnis: true, wenn geteilt oder heruntergeladen wurde.
  async function gibWeiter(datei) {
    if (navigator.canShare && navigator.canShare({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei] });
        return true;
      } catch (e) {
        if (e.name === 'AbortError') return false;
        if (e.name !== 'NotAllowedError') throw e;
      }
    }
    const url = URL.createObjectURL(datei);
    const a = h('a', { href: url, download: datei.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  async function sicherungSpeichern() {
    const heute = K.heute();
    const inhalt = JSON.stringify({ ...daten, einstellungen: { ...daten.einstellungen, sicherungAm: heute } });
    try {
      const ok = await gibWeiter(new File([inhalt], `Dienstplan_Sicherung_${heute}.json`, { type: 'application/json' }));
      if (!ok) return;
      daten.einstellungen.sicherungAm = heute;
      sichern();
      mehrBlatt();
    } catch (e) {
      melde('Die Sicherung konnte nicht gespeichert werden.');
    }
  }

  async function sicherungLaden(datei) {
    if (!datei) return;
    let neu;
    try {
      neu = Speicher.pruefen(JSON.parse(await datei.text()));
    } catch (e) {
      melde('Das ist keine gültige Dienstplan-Sicherung.');
      return;
    }
    const n = Object.keys(neu.plaene).length;
    if (!confirm(`Sicherung mit ${neu.mitarbeiter.length} Mitarbeitern und ${n} Wochen laden? Alles, was jetzt in der App steht, wird ersetzt.`)) return;
    daten = neu;
    verlauf = [];
    sichern();
    schliesse();
    zeichnen();
    melde('Sicherung geladen');
  }

  // ---------- Teilen ----------

  function teilenBlatt() {
    const w = woche;
    const e = daten.einstellungen;
    const bild = h('img', { class: 'vorschau', alt: `Vorschau Dienstplan KW ${w.kw}` });
    const knopf = h('button', { class: 'haupt voll', disabled: true }, 'Teilen');
    let datei = null;
    let url = null;
    let lauf = 0;

    // Das Bild muss vor dem Tippen fertig sein, sonst blockiert iOS das Teilen-Menü.
    async function erneuern() {
      const nr = ++lauf;
      knopf.disabled = true;
      try {
        const leinwand = Export.zeichne(w, planVon(w), e);
        const jpg = await Export.alsJpg(leinwand);
        leinwand.width = leinwand.height = 0; // Speicher auf dem iPhone freigeben
        if (nr !== lauf) return;
        datei = new File([jpg], Export.dateiname(w), { type: 'image/jpeg' });
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(jpg);
        bild.src = url;
        knopf.disabled = false;
      } catch (fehler) {
        melde('Das Bild konnte nicht erstellt werden.');
      }
    }

    knopf.addEventListener('click', async () => {
      knopf.disabled = true;
      try {
        if (await gibWeiter(datei)) {
          daten.plaene[w.schluessel] = M.kopie(planVon(w));
          M.alsGeteiltMerken(daten.plaene[w.schluessel]);
          sichern();
          schliesse();
          zeichnen();
          melde(`KW ${w.kw} ist als geteilt markiert`);
          return;
        }
      } catch (fehler) {
        melde('Teilen hat nicht geklappt. Bitte noch einmal versuchen.');
      }
      knopf.disabled = false;
    });

    const einstellen = (name) => (an) => { e[name] = an; sichern(); erneuern(); };
    oeffne(`KW ${w.kw} teilen`, [
      bild,
      schalter('Personen ohne Eintrag ausblenden', e.leereAusblenden, einstellen('leereAusblenden')),
      schalter('Änderungen seit dem letzten Teilen markieren', e.aenderungenZeigen, einstellen('aenderungenZeigen')),
      knopf,
    ]);
    beimSchliessen = () => { lauf++; if (url) URL.revokeObjectURL(url); };
    erneuern();
  }

  // ---------- Bedienung ----------

  $('zurueck').addEventListener('click', () => geheZu(K.nachbarWoche(woche, -1)));
  $('vor').addEventListener('click', () => geheZu(K.nachbarWoche(woche, 1)));
  $('heute').addEventListener('click', () => geheZu(K.wocheVon(K.heute())));
  $('woche').addEventListener('click', wochenBlatt);
  $('undo').addEventListener('click', rueckgaengig);
  $('kopieren').addEventListener('click', kopierBlatt);
  $('mehr').addEventListener('click', mehrBlatt);
  $('teilen').addEventListener('click', teilenBlatt);

  // Wischen: links = nächste Woche, rechts = vorherige.
  // Lässt sich das Raster seitlich scrollen, wird erst am Rand geblättert.
  let start = null;
  for (const el of [$('kopf'), $('raster')]) {
    el.addEventListener('touchstart', (ev) => {
      const r = $('raster');
      const rest = r.scrollWidth - r.clientWidth;
      start = ev.touches.length === 1 ? {
        x: ev.touches[0].clientX, y: ev.touches[0].clientY,
        links: el !== r || r.scrollLeft <= 1, rechts: el !== r || r.scrollLeft >= rest - 1,
      } : null;
    }, { passive: true });
    el.addEventListener('touchend', (ev) => {
      if (!start) return;
      const dx = ev.changedTouches[0].clientX - start.x;
      const dy = ev.changedTouches[0].clientY - start.y;
      const s = start;
      start = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      if (dx < 0 && s.rechts) geheZu(K.nachbarWoche(woche, 1));
      if (dx > 0 && s.links) geheZu(K.nachbarWoche(woche, -1));
    }, { passive: true });
  }

  zeichnen();
  if (geladen.defekt) alert('Die gespeicherten Pläne konnten nicht gelesen werden. Bitte lade unter "Mehr" deine letzte Sicherung.');
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
