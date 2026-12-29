// Vergleicht je Anruf das gemeldete Ergebnis mit dem, was danach wirklich passiert ist.
// Liest und schreibt nirgends: Die Daten kommen als Eingabe, damit die Datenbank austauschbar bleibt.
// Zurück kommen nur Kennungen, keine Namen, Nummern oder Gesprächstexte.

export type Ergebnis =
  | "closed" | "second_appointment_booked" | "offer_promised" | "material_promised" | "callback_agreed" | "no_fit"
  | "no_interest" | "dnc_requested" | "wrong_person" | "voicemail" | "no_answer" | "failed";

export type Lead = {
  id: string;
  status: string;
  waehlbar: boolean;
  /** Dauerhafte Anrufsperre */
  dnc: boolean;
  versuche: number;
  naechsterVersuch?: string;
  rueckrufAm?: string;
  /** Eine neue Anzeige hat den Lead wieder freigegeben (Wiederansprache) */
  neuanlaufAm?: string;
  /** Die Notiz „Ansprechpartner prüfen“ steht noch am Lead */
  ansprechpartnerOffen?: boolean;
};
export type Anruf = {
  callId: string;
  leadId?: string;
  typ: "erstgespraech" | "zweittermin" | "rueckruf" | "inbound";
  start: string;
  ergebnis?: string;
  /** Person möchte einen Menschen sprechen */
  menschGewuenscht?: boolean;
  leitungsstoerung?: boolean;
};
export type Termin = {
  id: string; leadId: string; callId?: string; start: string;
  status: "scheduled" | "done" | "no_show" | "rescheduled" | "cancelled";
  durch: "agent" | "mensch"; kalenderId?: string;
};
export type Mail = {
  id: string; leadId: string; callId?: string; angebotId?: string; gesendetAm?: string;
  art: string; status: "planned" | "sent" | "failed" | "cancelled";
};
export type Daten = { leads: Lead[]; anrufe: Anruf[]; termine: Termin[]; mails: Mail[] };
export type Einstellungen = {
  maxVersuche?: number;
  /** Tage ohne Arbeit, z. B. ["2026-12-25"] */
  sperrtage?: string[];
  kalenderAktiv?: boolean;
};
export type Fall = { regel: string; stufe: "fehler" | "pruefen"; callId: string; leadId: string; soll: string; ist: string };

const MINUTE = 60_000, TAG = 86_400_000;
const KUNDE = ["paid", "onboarding_pending", "fulfilled"];
const KAUF = ["verbally_closed", "payment_pending", ...KUNDE];
const BEENDET = ["closed_lost", "no_fit", "dnc", "inactive"];
const BEKANNT: Record<Ergebnis, true> = {
  closed: true, second_appointment_booked: true, offer_promised: true, material_promised: true, callback_agreed: true, no_fit: true,
  no_interest: true, dnc_requested: true, wrong_person: true, voicemail: true, no_answer: true, failed: true,
};
const zeit = (s?: string) => (s ? Date.parse(s) : NaN);

const berlin = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
export function nachWerktagen(ab: number, tage: number, sperrtage: string[]): number {
  let t = ab;
  // shortcut: rechnet in 24-Stunden-Schritten, bei der Zeitumstellung eine Stunde ungenau; bei minutengenauen Fristen ersetzen.
  for (let offen = tage; offen > 0; ) {
    t += TAG;
    const p = Object.fromEntries(berlin.formatToParts(t).map((x) => [x.type, x.value]));
    if (!["Sat", "Sun"].includes(p.weekday) && !sperrtage.includes(`${p.year}-${p.month}-${p.day}`)) offen--;
  }
  return t;
}

export async function main(daten: Daten, jetzt?: string, einstellungen: Einstellungen = {}) {
  const now = jetzt ? zeit(jetzt) : Date.now();
  if (Number.isNaN(now)) throw new Error(`„jetzt“ ist kein Zeitpunkt: ${jetzt}`);
  for (const k of ["leads", "anrufe", "termine", "mails"] as const)
    if (!Array.isArray(daten?.[k])) throw new Error(`Eingabe „${k}“ fehlt oder ist keine Liste`);
  const { maxVersuche = 12, sperrtage = [], kalenderAktiv = true } = einstellungen;

  const faelle: Fall[] = [];
  const leads = new Map(daten.leads.map((l) => [l.id, l]));
  const gesehen = new Set<string>();

  for (const a of daten.anrufe) {
    const melde = (regel: string, stufe: Fall["stufe"], soll: string, ist: string) =>
      faelle.push({ regel, stufe, callId: a.callId, leadId: a.leadId ?? "", soll, ist });
    const start = zeit(a.start), alter = now - start;

    if (gesehen.has(a.callId)) { melde("doppelter-anruf", "pruefen", "Jede Call-ID gibt es einmal", "Call-ID steht mehrfach da"); continue; }
    gesehen.add(a.callId);
    if (Number.isNaN(start)) { melde("angaben-fehlen", "pruefen", "Anruf hat eine Startzeit", "Startzeit fehlt oder ist unlesbar"); continue; }
    if (!a.ergebnis) {
      // 45 Minuten = längstes erlaubtes Gespräch (30) plus 15 Minuten zum Speichern
      if (alter > 45 * MINUTE) melde("ergebnis-fehlt", "pruefen", "Jeder beendete Anruf hat ein Ergebnis", "Ergebnis ist leer");
      continue;
    }
    if (!Object.hasOwn(BEKANNT, a.ergebnis)) { melde("ergebnis-unbekannt", "pruefen", "Ergebnis ist eines der 12 bekannten", `Ergebnis „${a.ergebnis}“`); continue; }
    const lead = a.leadId ? leads.get(a.leadId) : undefined;
    if (!lead) { melde("lead-fehlt", "pruefen", "Anruf gehört zu einem Lead", "Lead fehlt"); continue; }

    const ergebnis = a.ergebnis as Ergebnis;
    const spaeter = daten.anrufe.filter((b) => b.leadId === lead.id && b.callId !== a.callId && zeit(b.start) > start).sort((x, y) => zeit(x.start) - zeit(y.start));
    const eigene = spaeter.filter((b) => b.typ !== "inbound"); // Anrufe, die der Agent gestartet hat
    const letzter = !spaeter.length; // Der Zustand am Lead gehört immer zum letzten Anruf

    // Sperrwunsch geht vor allem anderen, ohne Ausnahme.
    if (ergebnis === "dnc_requested") {
      if (!lead.dnc) melde("anrufsperre", "fehler", "Anrufsperre ist gesetzt", "Anrufsperre fehlt");
      if (lead.waehlbar) melde("anrufsperre", "fehler", "Lead ist nicht wählbar", "Lead ist wählbar");
      if (eigene.length) melde("anrufsperre", "fehler", "Kein weiterer Anruf", `Neuer Anruf ${eigene[0].callId}`);
      continue;
    }

    // Zugesagte Mail. Gilt auch, wenn ein Mensch zurückrufen soll.
    if (ergebnis === "offer_promised" || ergebnis === "material_promised") {
      const art = ergebnis === "offer_promised" ? "offer" : "material";
      const passend = daten.mails.filter((m) => m.leadId === lead.id && m.art === art);
      const gesendet = passend.filter((m) => m.status === "sent" && zeit(m.gesendetAm) >= start);
      const team = a.typ === "inbound" && (lead.dnc || KUNDE.includes(lead.status)); // schreibt dann von Hand
      if (!gesendet.length && team) {
        if (now > nachWerktagen(start, 1, sperrtage)) melde("mail-zugesagt", "pruefen", "Team hat sich per Mail gemeldet", "Keine gesendete Mail eingetragen");
      } else if (!gesendet.length && (alter > 45 * MINUTE || passend.some((m) => m.callId === a.callId && m.status === "failed")))
        melde("mail-zugesagt", "fehler", `Mail „${art}“ ist gesendet`, passend.some((m) => m.callId === a.callId && m.status === "failed") ? "Versand fehlgeschlagen" : "Keine gesendete Mail eingetragen");
      const jeAngebot = gesendet.filter((m) => m.callId === a.callId).map((m) => m.angebotId ?? "");
      if (new Set(jeAngebot).size < jeAngebot.length) melde("mail-doppelt", "pruefen", "Mail geht einmal raus", `${jeAngebot.length} gesendete Mails aus einem Anruf`);
    }

    if (ergebnis === "second_appointment_booked") {
      const alle = daten.termine.filter((t) => t.callId === a.callId), aktiv = alle.filter((t) => t.status === "scheduled");
      if (!alle.length) melde("zweittermin", "fehler", "Termin ist eingetragen", "Kein Termin zu diesem Anruf");
      if (aktiv.length > 1) melde("zweittermin", "fehler", "Genau ein offener Termin", `${aktiv.length} offene Termine`);
      for (const t of aktiv) {
        const beginn = zeit(t.start);
        if (Number.isNaN(beginn)) { melde("zweittermin", "pruefen", "Termin hat eine Uhrzeit", "Uhrzeit fehlt oder ist unlesbar"); continue; }
        if (kalenderAktiv && !t.kalenderId) melde("zweittermin", "fehler", "Termin steht im Kalender", "Kalendereintrag fehlt");
        if (t.durch !== "agent") continue;
        if (now > beginn + 30 * MINUTE && !eigene.some((b) => zeit(b.start) >= beginn - 5 * MINUTE)) melde("zweittermin", "fehler", "Agent ruft zum Termin an", "Kein Anruf zum Termin");
        else if (now < beginn && letzter && !a.menschGewuenscht && !lead.dnc && !lead.waehlbar) melde("zweittermin", "fehler", "Lead ist für den Termin wählbar", "Lead ist gesperrt");
      }
    }

    if (ergebnis === "closed" && now > nachWerktagen(start, 1, sperrtage) && !KUNDE.includes(lead.status)
      && !spaeter.some((b) => ["no_interest", "no_fit", "dnc_requested", "closed"].includes(b.ergebnis ?? ""))
      && !daten.mails.some((m) => m.leadId === lead.id && m.art === "payment_link" && m.status === "sent" && zeit(m.gesendetAm) >= start))
      melde("rechnung-fehlt", "fehler", "Rechnung ist nach 1 Werktag verschickt", "Keine gesendete Rechnung eingetragen");

    // Ein Mensch soll zurückrufen: Der Agent bleibt still, bis jemand den Lead wieder freigibt.
    if (a.menschGewuenscht) {
      if (letzter && lead.waehlbar) melde("mensch-gewuenscht", "pruefen", "Agent ruft nicht an, bis ein Mensch freigibt", "Lead ist wählbar");
      if (eigene.length) melde("mensch-gewuenscht", "pruefen", "Agent ruft nicht an, bis ein Mensch freigibt", `Neuer Anruf ${eigene[0].callId}`);
      continue;
    }

    if (ergebnis === "no_interest" || ergebnis === "no_fit") {
      const neuanlauf = zeit(lead.neuanlaufAm);
      const erster = eigene[0];
      if (erster) {
        const kundeRief = spaeter.some((b) => b.typ === "inbound" && zeit(b.start) < zeit(erster.start));
        if (!kundeRief && !(neuanlauf > start && neuanlauf <= zeit(erster.start))) melde("absage", "fehler", "Kein neuer Anruf nach der Absage", `Neuer Anruf ${erster.callId}`);
      } else if (letzter && lead.waehlbar && !(neuanlauf > start)) melde("absage", "fehler", "Lead ist nicht wählbar", "Lead ist wählbar");
    }

    // Ab hier geht es nur um den aktuellen Zustand am Lead.
    if (!letzter) continue;

    if (["closed", "offer_promised", "material_promised"].includes(ergebnis) && lead.waehlbar)
      melde("nach-zusage-gesperrt", "fehler", "Lead ist nicht wählbar", "Lead ist wählbar");

    if (ergebnis === "callback_agreed" && !lead.dnc) {
      const faellig = zeit(lead.rueckrufAm);
      const terminOffen = daten.termine.some((t) => t.leadId === lead.id && t.status === "scheduled" && zeit(t.start) > now);
      if (Number.isNaN(faellig)) melde("rueckruf", "fehler", "Rückrufzeit steht am Lead", "Rückrufzeit fehlt oder ist unlesbar");
      else if (now > faellig + 30 * MINUTE) melde("rueckruf", "fehler", "Rückruf ist passiert", "Rückruf ist überfällig");
      else if (!lead.waehlbar) melde("rueckruf", "fehler", "Lead ist für den Rückruf wählbar", "Lead ist gesperrt");
      else if (lead.status === "second_call_scheduled" && !terminOffen)
        melde("rueckruf", "fehler", "Wählprogramm kann den Rückruf starten", "Status „second_call_scheduled“ ohne offenen Termin wird übersprungen");
    }

    if (ergebnis === "wrong_person" && lead.ansprechpartnerOffen) {
      if (lead.waehlbar) melde("falsche-person", "fehler", "Lead ist nicht wählbar, solange der Ansprechpartner offen ist", "Lead ist wählbar");
      else if (now > nachWerktagen(start, 3, sperrtage)) melde("falsche-person", "fehler", "Ansprechpartner ist nach 3 Werktagen geklärt", "Notiz steht noch am Lead");
    }

    if (ergebnis === "failed" && !a.leitungsstoerung && lead.waehlbar)
      melde("technischer-fehler", a.leitungsstoerung === undefined ? "pruefen" : "fehler", "Lead ist nach einem technischen Fehler gesperrt", "Lead ist wählbar");

    // Ruft der Kunde an und legt auf, ändert das nichts am geplanten Anruf.
    const nichtErreicht = ergebnis === "voicemail" || ergebnis === "no_answer" || (ergebnis === "failed" && a.leitungsstoerung === true);
    if (nichtErreicht && a.typ !== "inbound" && !lead.dnc) {
      if (lead.waehlbar && lead.versuche >= maxVersuche) melde("nicht-erreicht", "fehler", `Nach ${maxVersuche} Versuchen ist Schluss`, `${lead.versuche} Versuche, Lead ist wählbar`);
      else if (lead.waehlbar && Number.isNaN(zeit(lead.naechsterVersuch))) melde("nicht-erreicht", "pruefen", "Nächster Versuch ist geplant", "Kein nächster Versuch eingetragen");
      else if (!lead.waehlbar && lead.versuche < maxVersuche && ![...KAUF, ...BEENDET].includes(lead.status)) melde("nicht-erreicht", "pruefen", "Lead wird noch einmal angerufen", "Lead ist gesperrt");
    }
  }

  // „geprueft“ dient als Lebenszeichen: 0 Fälle bei 0 Anrufen ist etwas anderes als 0 Fälle bei 200.
  return { stand: new Date(now).toISOString(), geprueft: daten.anrufe.length, fehler: faelle.filter((f) => f.stufe === "fehler").length, pruefen: faelle.filter((f) => f.stufe === "pruefen").length, faelle };
}
