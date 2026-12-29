// Alle Anrufe hier sind erfunden. „jetzt“ ist immer Mittwoch, 2026-06-17, 12:00 Uhr in Berlin.
import { expect, test } from "bun:test";
import { main, nachWerktagen, type Anruf, type Daten, type Einstellungen, type Ergebnis, type Lead, type Mail, type Termin } from "../f/stepsales/anruf_abgleich";

const JETZT = "2026-06-17T12:00:00+02:00";
const HEUTE = "2026-06-17T10:00:00+02:00", GESTERN = "2026-06-16T10:00:00+02:00", MORGEN = "2026-06-18T10:00:00+02:00";
const FREITAG = "2026-06-12T10:00:00+02:00", ALT = "2026-06-08T10:00:00+02:00";
const lead = (x: Partial<Lead> = {}): Lead => ({ id: "L1", status: "reached", waehlbar: false, dnc: false, versuche: 1, ...x });
const anruf = (ergebnis: Ergebnis | undefined, x: Partial<Anruf> = {}): Anruf => ({ callId: "C1", leadId: "L1", typ: "erstgespraech", start: HEUTE, ergebnis, ...x });
const danach = (x: Partial<Anruf> = {}) => anruf("no_answer", { callId: "C2", typ: "inbound", start: "2026-06-17T11:30:00+02:00", ...x });
const termin = (x: Partial<Termin> = {}): Termin => ({ id: "T1", leadId: "L1", callId: "C1", start: MORGEN, status: "scheduled", durch: "agent", kalenderId: "K1", ...x });
const mail = (art: string, x: Partial<Mail> = {}): Mail => ({ id: "M1", leadId: "L1", callId: "C1", art, status: "sent", gesendetAm: "2026-06-17T10:05:00+02:00", ...x });

type Eingabe = { l?: Partial<Lead>; a: Anruf[]; t?: Termin[]; m?: Mail[]; e?: Einstellungen };
// Erwartet wird jeweils „regel:stufe“; leer heißt: alles in Ordnung.
const faelle: [name: string, eingabe: Eingabe, erwartet: string[]][] = [
  ["Absage: gesperrt", { a: [anruf("no_interest")] }, []],
  ["Absage: noch wählbar", { l: { waehlbar: true }, a: [anruf("no_interest")] }, ["absage:fehler"]],
  ["Absage „passt nicht“: gesperrt", { a: [anruf("no_fit")] }, []],
  ["Absage „passt nicht“: noch wählbar", { l: { waehlbar: true }, a: [anruf("no_fit")] }, ["absage:fehler"]],
  ["Absage: Agent ruft wieder an", { a: [anruf("no_interest", { start: ALT }), anruf("no_interest", { callId: "C2", start: GESTERN })] }, ["absage:fehler"]],
  ["Absage: Kunde ruft selbst an", { a: [anruf("no_interest", { start: ALT }), anruf("no_interest", { callId: "C2", typ: "inbound", start: GESTERN })] }, []],
  ["Absage: Kunde ruft an, danach Agent", { a: [anruf("no_interest", { start: ALT }), anruf("callback_agreed", { callId: "C2", typ: "inbound", start: FREITAG }), anruf("no_interest", { callId: "C3", typ: "rueckruf", start: GESTERN })] }, []],
  ["Absage: Agent ruft an, bevor der Kunde anruft", { a: [anruf("no_interest", { start: ALT }), anruf("no_interest", { callId: "C2", start: FREITAG }), anruf("no_interest", { callId: "C3", typ: "inbound", start: GESTERN })] }, ["absage:fehler"]],
  ["Absage: neue Anzeige, wieder wählbar", { l: { waehlbar: true, neuanlaufAm: GESTERN }, a: [anruf("no_interest", { start: ALT })] }, []],
  ["Absage: neue Anzeige, wieder angerufen", { l: { neuanlaufAm: FREITAG }, a: [anruf("no_interest", { start: ALT }), anruf("no_interest", { callId: "C2", start: GESTERN })] }, []],
  ["Absage: Neuanlauf war schon vor der Absage", { l: { waehlbar: true, neuanlaufAm: ALT }, a: [anruf("no_interest", { start: GESTERN })] }, ["absage:fehler"]],

  ["Anrufsperre: gesetzt", { l: { dnc: true }, a: [anruf("dnc_requested")] }, []],
  ["Anrufsperre: fehlt", { a: [anruf("dnc_requested")] }, ["anrufsperre:fehler"]],
  ["Anrufsperre: gesetzt, aber wählbar", { l: { dnc: true, waehlbar: true }, a: [anruf("dnc_requested")] }, ["anrufsperre:fehler"]],
  ["Anrufsperre: danach neuer Anruf", { l: { dnc: true }, a: [anruf("dnc_requested", { start: ALT }), anruf("no_interest", { callId: "C2", start: GESTERN })] }, ["anrufsperre:fehler"]],
  ["Anrufsperre: neue Anzeige ist keine Ausnahme", { l: { dnc: true, neuanlaufAm: FREITAG }, a: [anruf("dnc_requested", { start: ALT }), anruf("no_interest", { callId: "C2", start: GESTERN })] }, ["anrufsperre:fehler"]],
  ["Anrufsperre geht vor Wunsch nach einem Menschen", { a: [anruf("dnc_requested", { menschGewuenscht: true })] }, ["anrufsperre:fehler"]],

  ["Angebot: gesendet", { a: [anruf("offer_promised")], m: [mail("offer")] }, []],
  ["Angebot: keine Mail", { a: [anruf("offer_promised")] }, ["mail-zugesagt:fehler"]],
  ["Angebot: gerade erst aufgelegt", { a: [anruf("offer_promised", { start: "2026-06-17T11:50:00+02:00" })] }, []],
  ["Angebot: Versand fehlgeschlagen, sofort melden", { a: [anruf("offer_promised", { start: "2026-06-17T11:50:00+02:00" })], m: [mail("offer", { status: "failed", gesendetAm: undefined })] }, ["mail-zugesagt:fehler"]],
  ["Angebot: nur Unterlagen gesendet", { a: [anruf("offer_promised")], m: [mail("material")] }, ["mail-zugesagt:fehler"]],
  ["Angebot: alte Mail zählt nicht", { a: [anruf("offer_promised")], m: [mail("offer", { callId: "C0", gesendetAm: ALT })] }, ["mail-zugesagt:fehler"]],
  ["Angebot: Mail an anderen Lead zählt nicht", { a: [anruf("offer_promised")], m: [mail("offer", { leadId: "L2" })] }, ["mail-zugesagt:fehler"]],
  ["Angebot: zweimal dasselbe gesendet", { a: [anruf("offer_promised")], m: [mail("offer", { angebotId: "A1" }), mail("offer", { id: "M2", angebotId: "A1" })] }, ["mail-doppelt:pruefen"]],
  ["Angebot: zwei verschiedene Angebote", { a: [anruf("offer_promised")], m: [mail("offer", { angebotId: "A1" }), mail("offer", { id: "M2", angebotId: "A2" })] }, []],
  ["Angebot: gesendet, aber wählbar", { l: { waehlbar: true }, a: [anruf("offer_promised")], m: [mail("offer")] }, ["nach-zusage-gesperrt:fehler"]],
  ["Unterlagen: gesendet", { a: [anruf("material_promised")], m: [mail("material")] }, []],
  ["Unterlagen: keine Mail", { a: [anruf("material_promised")] }, ["mail-zugesagt:fehler"]],
  ["Unterlagen: Kunde ruft an, Team hat noch Zeit", { l: { status: "paid" }, a: [anruf("material_promised", { typ: "inbound" })] }, []],
  ["Unterlagen: Kunde ruft an, Team meldet sich nicht", { l: { status: "paid" }, a: [anruf("material_promised", { typ: "inbound", start: ALT })] }, ["mail-zugesagt:pruefen"]],

  ["Verkauft: Rechnung verschickt", { a: [anruf("closed", { start: ALT })], m: [mail("payment_link", { gesendetAm: ALT })] }, []],
  ["Verkauft: heute, Frist läuft noch", { a: [anruf("closed")] }, []],
  ["Verkauft: nach einem Werktag keine Rechnung", { a: [anruf("closed", { start: GESTERN })] }, ["rechnung-fehlt:fehler"]],
  ["Verkauft am Freitag, Frist endet Montag", { a: [anruf("closed", { start: FREITAG })] }, ["rechnung-fehlt:fehler"]],
  ["Verkauft: gestern war Sperrtag, heute auch", { a: [anruf("closed", { start: "2026-06-15T10:00:00+02:00" })], e: { sperrtage: ["2026-06-16", "2026-06-17"] } }, []],
  ["Verkauft: schon bezahlt", { l: { status: "paid" }, a: [anruf("closed", { start: ALT })] }, []],
  ["Verkauft: später doch abgesagt", { a: [anruf("closed", { start: ALT }), anruf("no_interest", { callId: "C2", typ: "inbound", start: GESTERN })] }, []],
  ["Verkauft: Rechnung fehlgeschlagen", { a: [anruf("closed", { start: ALT })], m: [mail("payment_link", { status: "failed", gesendetAm: ALT })] }, ["rechnung-fehlt:fehler"]],
  ["Verkauft: noch wählbar", { l: { waehlbar: true }, a: [anruf("closed")] }, ["nach-zusage-gesperrt:fehler"]],

  ["Rückruf: morgen geplant", { l: { waehlbar: true, rueckrufAm: MORGEN }, a: [anruf("callback_agreed")] }, []],
  ["Rückruf: Zeit fehlt", { l: { waehlbar: true }, a: [anruf("callback_agreed")] }, ["rueckruf:fehler"]],
  ["Rückruf: Zeit unlesbar", { l: { waehlbar: true, rueckrufAm: "nächste Woche" }, a: [anruf("callback_agreed")] }, ["rueckruf:fehler"]],
  ["Rückruf: gesperrt", { l: { rueckrufAm: MORGEN }, a: [anruf("callback_agreed")] }, ["rueckruf:fehler"]],
  ["Rückruf: 10 Minuten drüber ist in Ordnung", { l: { waehlbar: true, rueckrufAm: "2026-06-17T11:50:00+02:00" }, a: [anruf("callback_agreed")] }, []],
  ["Rückruf: überfällig", { l: { waehlbar: true, rueckrufAm: "2026-06-17T11:00:00+02:00" }, a: [anruf("callback_agreed")] }, ["rueckruf:fehler"]],
  ["Rückruf: erledigt", { l: { rueckrufAm: GESTERN }, a: [anruf("callback_agreed", { start: ALT }), anruf("no_interest", { callId: "C2", typ: "rueckruf", start: GESTERN })] }, []],
  ["Rückruf aus dem Zweitgespräch wird übersprungen", { l: { waehlbar: true, rueckrufAm: MORGEN, status: "second_call_scheduled" }, a: [anruf("callback_agreed", { typ: "zweittermin" })], t: [termin({ callId: "C0", start: HEUTE, status: "done" })] }, ["rueckruf:fehler"]],
  ["Rückruf: Mensch gewünscht, Agent bleibt still", { a: [anruf("callback_agreed", { menschGewuenscht: true })] }, []],
  ["Mensch gewünscht: Lead ist wählbar", { l: { waehlbar: true, rueckrufAm: MORGEN }, a: [anruf("callback_agreed", { menschGewuenscht: true })] }, ["mensch-gewuenscht:pruefen"]],
  ["Mensch gewünscht: Agent ruft trotzdem an", { a: [anruf("callback_agreed", { menschGewuenscht: true, start: ALT }), anruf("no_interest", { callId: "C2", start: GESTERN })] }, ["mensch-gewuenscht:pruefen"]],

  ["Zweittermin: alles da", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin()] }, []],
  ["Zweittermin: kein Termin", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")] }, ["zweittermin:fehler"]],
  ["Zweittermin: Kalender fehlt", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin({ kalenderId: undefined })] }, ["zweittermin:fehler"]],
  ["Zweittermin: Kalender ist ausgeschaltet", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin({ kalenderId: undefined })], e: { kalenderAktiv: false } }, []],
  ["Zweittermin: doppelt", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin(), termin({ id: "T2" })] }, ["zweittermin:fehler"]],
  ["Zweittermin: verschoben zählt nicht doppelt", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin({ status: "rescheduled" }), termin({ id: "T2" })] }, []],
  ["Zweittermin: Agent soll anrufen, Lead gesperrt", { a: [anruf("second_appointment_booked")], t: [termin()] }, ["zweittermin:fehler"]],
  ["Zweittermin: Uhrzeit unlesbar", { l: { waehlbar: true }, a: [anruf("second_appointment_booked")], t: [termin({ start: "bald" })] }, ["zweittermin:pruefen"]],
  ["Zweittermin: führt ein Mensch", { a: [anruf("second_appointment_booked")], t: [termin({ durch: "mensch" })] }, []],
  ["Zweittermin: Agent hat nicht angerufen", { a: [anruf("second_appointment_booked", { start: ALT })], t: [termin({ start: GESTERN })] }, ["zweittermin:fehler"]],
  ["Zweittermin: Agent hat angerufen", { a: [anruf("second_appointment_booked", { start: ALT }), anruf("no_interest", { callId: "C2", typ: "zweittermin", start: GESTERN })], t: [termin({ start: GESTERN })] }, []],

  ["Falsche Person: nach 2 Werktagen noch in der Frist", { l: { ansprechpartnerOffen: true }, a: [anruf("wrong_person", { start: "2026-06-15T10:00:00+02:00" })] }, []],
  ["Falsche Person: 3 Werktage gerade vorbei, Wochenende zählt nicht", { l: { ansprechpartnerOffen: true }, a: [anruf("wrong_person", { start: FREITAG })] }, ["falsche-person:fehler"]],
  ["Falsche Person: nach 3 Werktagen offen", { l: { ansprechpartnerOffen: true }, a: [anruf("wrong_person", { start: ALT })] }, ["falsche-person:fehler"]],
  ["Falsche Person: geklärt", { l: { waehlbar: true }, a: [anruf("wrong_person", { start: ALT })] }, []],
  ["Falsche Person: wählbar, aber nicht geklärt", { l: { waehlbar: true, ansprechpartnerOffen: true }, a: [anruf("wrong_person")] }, ["falsche-person:fehler"]],

  ["Mailbox: neuer Versuch geplant", { l: { waehlbar: true, naechsterVersuch: MORGEN }, a: [anruf("voicemail")] }, []],
  ["Mailbox: kein neuer Versuch", { l: { waehlbar: true }, a: [anruf("voicemail")] }, ["nicht-erreicht:pruefen"]],
  ["Niemand erreicht: zu früh gesperrt", { a: [anruf("no_answer")] }, ["nicht-erreicht:pruefen"]],
  ["Niemand erreicht: nach 12 Versuchen Schluss", { l: { versuche: 12, status: "inactive" }, a: [anruf("no_answer")] }, []],
  ["Niemand erreicht: 12 Versuche, noch wählbar", { l: { versuche: 12, waehlbar: true, naechsterVersuch: MORGEN }, a: [anruf("no_answer")] }, ["nicht-erreicht:fehler"]],
  ["Niemand erreicht: eigene Grenze von 4", { l: { versuche: 4, waehlbar: true, naechsterVersuch: MORGEN }, a: [anruf("no_answer")], e: { maxVersuche: 4 } }, ["nicht-erreicht:fehler"]],
  ["Niemand erreicht nach Kaufzusage: gesperrt ist richtig", { l: { status: "verbally_closed" }, a: [anruf("no_answer")] }, []],
  ["Kunde ruft an und legt auf", { a: [danach()] }, []],

  ["Technischer Fehler: gesperrt", { a: [anruf("failed", { leitungsstoerung: false })] }, []],
  ["Technischer Fehler: wählbar", { l: { waehlbar: true }, a: [anruf("failed", { leitungsstoerung: false })] }, ["technischer-fehler:fehler"]],
  ["Technischer Fehler: Ursache unbekannt, wählbar", { l: { waehlbar: true }, a: [anruf("failed")] }, ["technischer-fehler:pruefen"]],
  ["Leitungsstörung: neuer Versuch geplant", { l: { waehlbar: true, naechsterVersuch: MORGEN }, a: [anruf("failed", { leitungsstoerung: true })] }, []],
  ["Leitungsstörung: kein neuer Versuch", { a: [anruf("failed", { leitungsstoerung: true })] }, ["nicht-erreicht:pruefen"]],

  ["Ergebnis fehlt", { a: [anruf(undefined)] }, ["ergebnis-fehlt:pruefen"]],
  ["Gespräch läuft noch", { a: [anruf(undefined, { start: "2026-06-17T11:50:00+02:00" })] }, []],
  ["Ergebnis unbekannt", { a: [anruf("verkauft" as Ergebnis)] }, ["ergebnis-unbekannt:pruefen"]],
  ["Lead fehlt", { a: [anruf("no_interest", { leadId: undefined })] }, ["lead-fehlt:pruefen"]],
  ["Startzeit unlesbar", { a: [anruf("no_interest", { start: "gestern" })] }, ["angaben-fehlen:pruefen"]],
  ["Call-ID doppelt", { a: [anruf("no_interest"), anruf("no_interest")] }, ["doppelter-anruf:pruefen"]],
];

const lauf = (x: Eingabe) => main({ leads: [lead(x.l)], anrufe: x.a, termine: x.t ?? [], mails: x.m ?? [] }, JETZT, x.e);
for (const [name, eingabe, erwartet] of faelle)
  test(name, async () => expect((await lauf(eingabe)).faelle.map((f) => `${f.regel}:${f.stufe}`)).toEqual(erwartet));

test("Jedes der 12 Ergebnisse hat einen Fall, der gemeldet wird, und einen, der in Ordnung ist", () => {
  const alle: Ergebnis[] = ["closed", "second_appointment_booked", "offer_promised", "material_promised", "callback_agreed", "no_fit", "no_interest", "dnc_requested", "wrong_person", "voicemail", "no_answer", "failed"];
  const mit = (gemeldet: boolean) => new Set(faelle.filter(([, , e]) => !!e.length === gemeldet).flatMap(([, x]) => x.a.map((a) => a.ergebnis)));
  expect(alle.filter((e) => !mit(true).has(e))).toEqual([]);
  expect(alle.filter((e) => !mit(false).has(e))).toEqual([]);
});
test("Leere Listen sind in Ordnung und melden 0 geprüfte Anrufe", async () => {
  const r = await main({ leads: [], anrufe: [], termine: [], mails: [] }, JETZT);
  expect([r.geprueft, r.fehler, r.pruefen]).toEqual([0, 0, 0]);
});
test("Fehlende Listen und falsche Zeit brechen ab, statt „alles gut“ zu melden", async () => {
  expect(main({ leads: [] } as unknown as Daten, JETZT)).rejects.toThrow("anrufe");
  expect(main({ leads: [], anrufe: [], termine: [], mails: [] }, "morgen")).rejects.toThrow("jetzt");
});
test("Ein Werktag nach Freitag ist Montag, Sperrtage zählen nicht", () => {
  const freitag = Date.parse(FREITAG);
  expect(nachWerktagen(freitag, 1, [])).toBe(Date.parse("2026-06-15T10:00:00+02:00"));
  expect(nachWerktagen(freitag, 1, ["2026-06-15"])).toBe(Date.parse(GESTERN));
});
