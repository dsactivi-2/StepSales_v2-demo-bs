# ADR-0015: Upgrade auf gpt-live-1.1

- **Status:** Vorgeschlagen (Owner-Auftrag im Chat 2026-11-27, Freigabe nach Test offen)
- **Datum:** 2026-11-27

## Kontext

OpenAI hat `gpt-live-1.1` am 2026-11-19 in der API freigegeben. Laut Modellseite (developers.openai.com/api/docs/models/gpt-live-1.1) transkribiert es genauer, hält Akzent und Stimme über Sprachen hinweg stabiler und hat einen eigenen Limit-Topf für gleichzeitige Sessions. Der Guide „Managing sessions“ sagt: gleiche Kontext-Events wie `gpt-live-1`. Preis: 0,05 $/min aktiv.

Geprüft 2026-11-27:

- **LiveKit Inference:** Die Doku-Tabelle und das SDK (`OpenAIDuplexModels` in livekit-agents 1.9.0) kennen nur `openai/gpt-live-1`.
- **OpenAI-Plugin:** `GPTLiveModel(model=...)` gibt den String unverändert weiter. Der GPT-Live-Code ist in 1.8.13 und 1.9.0 gleich, es gibt keine modellspezifische Logik. Ein SDK-Update ist dafür nicht nötig.
- **Standby-Modus** (`session.wake_policy`, `session.idle_timeout_s`): laut OpenAI nur für WebRTC. Das Plugin nutzt WebSocket, Standby ist hier nicht verfügbar.
- **Stimmen:** `juni` (Deutsch, weiblich) steht in der OpenAI-Stimmenliste. Welche Stimmen je Modell gelten, sagt die Doku nicht. Nach dem Upgrade per Hörtest prüfen.

## Entscheidung

- Default-Modell `openai/gpt-live-1.1`, Default-Backend `openai` (eigener Key, ADR-0013).
- `STEPSALES_GPTLIVE_BACKEND=inference` mit einem Modell, das LiveKit Inference nicht anbietet, bricht beim Start ab (fail-fast).
- Rückweg ohne Code: `STEPSALES_MODEL=openai/gpt-live-1` (optional mit `STEPSALES_GPTLIVE_BACKEND=inference`).
- Test neben dem laufenden Agent: optionales Secret `STEPSALES_AGENT_NAME` (bosnische Demo: Default `stepsales-demo-bs`, ADR-0016), nur im Web-Test erlaubt, weil n8n (`agent-tools`) und Airtable (`Leads.Agent`) nur die Standardnamen kennen.
- `agent/livekit.toml` ohne Agent-ID, damit `lk agent deploy` das laufende Deployment nicht ersetzt.

## Konsequenzen

- Kein LiveKit-Inference-Weg mehr für GPT-Live, solange LiveKit 1.1 nicht anbietet. Abrechnung und Limits bei OpenAI (getrennt von gpt-live-1).
- Der A/B-Vergleich (ADR-0003) vergleicht ab dem Umschalten gpt-live-1.1 gegen Gemini. Bisherige Auswertungen mit gpt-live-1 sind nicht direkt vergleichbar. `stepsales.model` im Trace trennt die Läufe.
- Dispatcher-Quelltext schreibt `openai/gpt-live-1.1` ins Feld „Modell“. Der live laufende n8n-Workflow muss separat aktualisiert werden.
- Offen: Verhaltenstests (`-m live`) und Sprach-Simulation mit 1.1. Erst danach Status „Akzeptiert“.

## Verworfene Alternativen

- **Nur Secret `STEPSALES_MODEL=gpt-live-1.1` am laufenden Deployment:** funktioniert mit dem bestehenden Code, ersetzt aber sofort den laufenden Agent ohne Test daneben. Bleibt Schritt 4 im Runbook.
- **Warten auf LiveKit Inference mit 1.1:** kein Termin bekannt.
