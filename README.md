# StepSales v2 – bosnische Demo (gpt-live-1.1)

> **Demo- und Testkopie** ([ADR-0016](docs/adr/0016-bosnische-demo-kopie.md)): spricht Bosnisch, läuft nur im Web-Test (simulierte Tools, keine Anrufe) als `stepsales-demo-bs`. Löscht und überschreibt nichts am laufenden StepSales-Betrieb.

Deutschsprachige KI-Telesales-Agents für Multiposting-Pakete auf **LiveKit Cloud**, gesteuert über **n8n** mit **Airtable** als Datenspeicher.

- Agent A: OpenAI `gpt-live-1.1` (direkt über OpenAI, [ADR-0015](docs/adr/0015-upgrade-auf-gpt-live-1-1.md))
- Agent B: Google `gemini-3.8-live`
- Beide: gleiche Aufgabe, gleiche Tools, gleicher Lead-Pool (A/B-Vergleich)

## Inhalt

| Pfad | Inhalt |
| --- | --- |
| `docs/PLAN.md` | Bauplan, Entscheidungen, Stufen, offene Punkte |
| `docs/analysis.md` | Modell-Verifizierung, Lücken, Risiken |
| `docs/adr/` | Architekturentscheidungen |
| `airtable/` | Schema der Airtable-Base „StepSales“ |
| `agent/` | LiveKit-Agent-Code (GPT-Live + Gemini), Tests |
| `docs/contracts/` | Schnittstellen n8n ↔ Agent |
| `AGENTS.md` | Regeln für Coding-Agents und Mitarbeit |
| `docs/agent-pack/` | Fachliche Aufgabe (Stepsales Agent Pack 00–11) |
| `.env.example` | Benötigte Umgebungsvariablen (ohne Werte) |

## Status

Stufe 2 (Agent-Code) in Arbeit/Review. Nichts deployt, kein Workflow aktiv.

Secrets gehören nie ins Repo – nur in `.env` (ignoriert) bzw. LiveKit-/n8n-Secrets.
