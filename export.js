// Zeichnet einen Wochenplan als Bild (immer hell, unabhängig vom Dunkelmodus).
(function () {
  const SCHRIFT = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  const RAND = 36;
  const NAMEN_BREITE = 350;

  const FARBEN = {
    dienst: { grund: '#D6E6FC', text: '#0B4A9E' },
    zeit: { grund: '#FFE3C7', text: '#A33F00' },
    frei: { grund: '#EEF0F2', text: '#5A616C' },
    urlaub: { grund: '#D8F1DD', text: '#17652D' },
    krank: { grund: '#DFE2E8', text: '#3B4250' },
  };
  const TINTE = '#14181F';
  const GRAU = '#59606B';
  const GEAENDERT = '#D0021B';

  function rundesRechteck(c, x, y, b, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + b, y, x + b, y + h, r);
    c.arcTo(x + b, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + b, y, r);
    c.closePath();
  }

  // Schreibt Text und verkleinert ihn, falls er nicht in die Breite passt.
  function schreibe(c, text, x, y, { groesse, dicke = 400, farbe = TINTE, breite = Infinity, buendig = 'center' }) {
    let g = groesse;
    const setze = () => { c.font = `${dicke} ${g}px ${SCHRIFT}`; };
    setze();
    const ist = c.measureText(text).width;
    if (ist > breite) { g = Math.max(20, Math.floor(g * breite / ist)); setze(); }
    let t = text;
    while (t.length > 1 && c.measureText(t).width > breite) t = t.replace(/…$/, '').slice(0, -1) + '…';
    c.fillStyle = farbe;
    c.textAlign = buendig;
    c.textBaseline = 'middle';
    c.fillText(t, x, y);
    return c.measureText(t).width;
  }

  function umbrechen(c, text, breite) {
    const zeilen = [];
    let zeile = '';
    for (const wort of text.split(/\s+/)) {
      const probe = zeile ? `${zeile} ${wort}` : wort;
      if (zeile && c.measureText(probe).width > breite) { zeilen.push(zeile); zeile = wort; } else zeile = probe;
    }
    if (zeile) zeilen.push(zeile);
    return zeilen;
  }

  const hochgestellt = (n) => String(n).replace(/\d/g, (z) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[z]);

  // Folgetage mit gleichem Titel werden zu einem Band zusammengefasst.
  function baender(plan, tage) {
    const liste = [];
    tage.forEach((tag, i) => {
      const titel = ((plan.besondere[tag] || {}).titel || '').trim();
      const letztes = liste[liste.length - 1];
      if (letztes && titel && letztes.titel === titel && letztes.bis === i - 1) letztes.bis = i;
      else if (titel) liste.push({ titel, von: i, bis: i });
    });
    return liste;
  }

  function zeichne(woche, plan, optionen = {}) {
    const { land = '', leereAusblenden = false, aenderungenZeigen = true, jetzt = new Date() } = optionen;
    const tage = woche.tage;
    const personen = plan.personen.filter((p) => !leereAusblenden
      || tage.some((t) => Modell.eintrag(plan, p.id, t)));
    const feiertage = tage.map((t) => Kalender.feiertagAm(t, land));
    const getoent = tage.map((_, i) => i >= 5 || !!feiertage[i]);
    const liste = baender(plan, tage);
    const unterzeilen = tage.map((t) => ((plan.besondere[t] || {}).unterzeile || '').trim());
    const neu = aenderungenZeigen ? Modell.aenderungen(plan) : { aktualisiert: false, zellen: new Set() };

    // Freigegebene Notizen nummerieren
    const notizen = [];
    const ziffern = {};
    for (const p of personen) for (const t of tage) {
      const n = Modell.sichtbareNotiz(Modell.eintrag(plan, p.id, t));
      if (n) { notizen.push(n); ziffern[`${p.id}|${t}`] = String(notizen.length); }
    }

    // Höhen
    const hKopf = 150;
    const hTage = feiertage.some(Boolean) ? 196 : 156;
    const hBand = liste.length ? 88 : 0;
    const hUnter = unterzeilen.some(Boolean) ? 72 : 0;
    const hZeile = Math.max(98, Math.min(132, Math.floor(1060 / Math.max(1, personen.length))));
    const leinwand = document.createElement('canvas');
    const c = leinwand.getContext('2d');
    const ohneFuss = RAND + hKopf + hTage + hBand + hUnter + personen.length * hZeile;
    // Bei sehr vielen Personen breiter werden, damit es Querformat bleibt
    const B = Math.max(2400, Math.ceil(ohneFuss * 1.15));
    c.font = `400 42px ${SCHRIFT}`;
    const notizZeilen = notizen.flatMap((n, i) => umbrechen(c, `${hochgestellt(i + 1)} ${n}`, B - 2 * RAND));
    const hFuss = 100 + notizZeilen.length * 56;
    const H = ohneFuss + hFuss + RAND / 2;
    leinwand.width = B;
    leinwand.height = H;

    const x0 = RAND + NAMEN_BREITE;
    const sp = (B - RAND - x0) / 7;
    const mitte = (i) => x0 + sp * (i + 0.5);

    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, B, H);

    // 1. Kopfzeile
    let y = RAND;
    const yKopf = y + 56;
    const bTitel = schreibe(c, `Dienstplan KW ${woche.kw}`, RAND, yKopf, { groesse: 100, dicke: 800, buendig: 'left' });
    schreibe(c, `${Kalender.lang(tage[0])} – ${Kalender.lang(tage[6])}`, B - RAND, yKopf + 4, { groesse: 72, dicke: 600, buendig: 'right' });
    if (neu.aktualisiert) {
      const x = RAND + bTitel + 44;
      rundesRechteck(c, x, yKopf - 38, 330, 76, 38);
      c.fillStyle = GEAENDERT;
      c.fill();
      schreibe(c, 'Aktualisiert', x + 165, yKopf + 1, { groesse: 50, dicke: 700, farbe: '#FFFFFF', breite: 290 });
    }
    y += hKopf;

    // 2. Spaltenkopf
    c.fillStyle = '#E9EDF2';
    c.fillRect(RAND, y, B - 2 * RAND, hTage);
    tage.forEach((tag, i) => {
      if (getoent[i]) { c.fillStyle = '#CDD6E4'; c.fillRect(x0 + sp * i, y, sp, hTage); }
      schreibe(c, Kalender.WOCHENTAGE[i], mitte(i), y + 52, { groesse: 78, dicke: 800 });
      schreibe(c, Kalender.kurz(tag), mitte(i), y + 118, { groesse: 54, dicke: 600 });
      if (feiertage[i]) schreibe(c, feiertage[i], mitte(i), y + 168, { groesse: 38, dicke: 700, farbe: '#9B1230', breite: sp - 16 });
    });
    y += hTage;

    // 3. Besondere Tage
    for (const b of liste) {
      const x = x0 + sp * b.von;
      const breite = sp * (b.bis - b.von + 1);
      c.fillStyle = '#5B2AA8';
      c.fillRect(x + 3, y + 6, breite - 6, hBand - 6);
      schreibe(c, b.titel, x + breite / 2, y + hBand / 2 + 4, { groesse: 58, dicke: 800, farbe: '#FFFFFF', breite: breite - 30 });
    }
    y += hBand;
    if (hUnter) {
      unterzeilen.forEach((u, i) => {
        if (!u) return;
        c.fillStyle = '#EAE0FA';
        c.fillRect(x0 + sp * i + 3, y, sp - 6, hUnter - 6);
        schreibe(c, u, mitte(i), y + hUnter / 2 - 2, { groesse: 46, dicke: 600, farbe: '#45208A', breite: sp - 22 });
      });
      y += hUnter;
    }

    // 4. und 5. Zeilen mit Einträgen
    personen.forEach((p, z) => {
      c.fillStyle = z % 2 ? '#FFFFFF' : '#F6F8FA';
      c.fillRect(RAND, y, B - 2 * RAND, hZeile);
      getoent.forEach((ja, i) => {
        if (ja) { c.fillStyle = 'rgba(70, 95, 140, 0.10)'; c.fillRect(x0 + sp * i, y, sp, hZeile); }
      });
      const my = y + hZeile / 2;
      schreibe(c, p.name, RAND + 18, my, { groesse: 66, dicke: 800, buendig: 'left', breite: NAMEN_BREITE - 36 });

      tage.forEach((tag, i) => {
        const e = Modell.eintrag(plan, p.id, tag);
        const schluessel = `${p.id}|${tag}`;
        const x = x0 + sp * i + 9;
        const b = sp - 18;
        const h = hZeile - 18;
        const f = e ? FARBEN[e.typ] : null;
        if (f) {
          rundesRechteck(c, x, y + 9, b, h, 18);
          c.fillStyle = f.grund;
          c.fill();
          if (e.optional) {
            rundesRechteck(c, x + 3, y + 12, b - 6, h - 6, 16);
            c.setLineDash([18, 12]);
            c.lineWidth = 5;
            c.strokeStyle = f.text;
            c.stroke();
            c.setLineDash([]);
          }
        }
        if (neu.zellen.has(schluessel)) {
          rundesRechteck(c, x - 4, y + 5, b + 8, h + 8, 22);
          c.lineWidth = 8;
          c.strokeStyle = GEAENDERT;
          c.stroke();
        }
        const ziffer = ziffern[schluessel];
        schreibe(c, Modell.exportText(e), mitte(i), my + 2, {
          groesse: 70,
          dicke: e && (e.typ === 'zeit' || e.typ === 'dienst') ? 800 : 600,
          farbe: f ? f.text : '#7A818C',
          breite: b - (ziffer ? 84 : 30),
        });
        if (ziffer) schreibe(c, ziffer, x + b - 18, y + 41, { groesse: 38, dicke: 700, buendig: 'right' });
      });
      y += hZeile;
    });

    // Feine Trennlinien zwischen den Tagen
    c.strokeStyle = '#C9D0DA';
    c.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const x = x0 + sp * i;
      c.beginPath(); c.moveTo(x, y - personen.length * hZeile); c.lineTo(x, y); c.stroke();
    }

    // 7. und 8. Fußzeile
    const yFuss = y + 56;
    const legende = 'D = Dienst · Uhrzeit = Dienstbeginn · * = optional'
      + (neu.zellen.size ? ' · Rot umrandet = geändert' : '');
    const uhr = (n) => String(n).padStart(2, '0');
    const stand = `Stand: ${Kalender.lang(Kalender.heute(jetzt))}, ${uhr(jetzt.getHours())}:${uhr(jetzt.getMinutes())}`;
    const bStand = schreibe(c, stand, B - RAND, yFuss, { groesse: 42, farbe: GRAU, buendig: 'right' });
    schreibe(c, legende, RAND, yFuss, { groesse: 44, dicke: 600, buendig: 'left', breite: B - 2 * RAND - bStand - 40 });
    notizZeilen.forEach((t, i) => schreibe(c, t, RAND, yFuss + 62 + i * 56, { groesse: 42, buendig: 'left' }));

    return leinwand;
  }

  const dateiname = (woche) => `Dienstplan_${woche.jahr}_KW${String(woche.kw).padStart(2, '0')}.jpg`;

  const alsJpg = (leinwand) => new Promise((ok, fehler) => {
    leinwand.toBlob((b) => (b ? ok(b) : fehler(new Error('Bild konnte nicht erstellt werden'))), 'image/jpeg', 0.95);
  });

  window.Export = { zeichne, dateiname, alsJpg };
})();
