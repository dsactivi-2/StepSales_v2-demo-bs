# ADR-0016: Bosnische Demo- und Testkopie

- **Status:** Akzeptiert (Owner, Chat 2026-11-27)
- **Datum:** 2026-11-27

## Kontext

Der Owner will die gpt-live-1.1-Kopie (ADR-0015) als Demo- und Testversion auf Bosnisch. Sie darf nichts Laufendes löschen oder überschreiben.

Stimme: Die OpenAI-Stimmenliste (Guide „Managing sessions“, geprüft 2026-11-27) hat keine bosnische und keine andere südslawische Stimme, nur Englisch, Deutsch, Französisch, Spanisch, Portugiesisch, Hindi, Japanisch und Koreanisch. Im Lina-Agent (`dsactivi-2/Lina-OAI-Claude`) ist dafür `marin` gesetzt (OpenAI-Standard). Eigene Stimmen („authorized custom voices“) unterstützt OpenAI. Eine echte bosnische Stimme ginge nur so.

## Entscheidung

- Neuer Schalter `STEPSALES_LANGUAGE` (`bs` | `de`), Default `bs` in dieser Kopie. Deutsch bleibt vollständig erhalten und getestet.
- Prompts in `prompts_bs.py`: gleicher Ablauf und gleiche Pflichtregeln wie Deutsch (KI-Offenlegung, E-Mail zurücklesen, Rabatt, DNC, Gesprächsende). Bosnisch, Ijekavica, „Vi“. Wortliste gegen Kroatismen aus Lina übernommen. Tool-Namen und Feldwerte bleiben Englisch (Vertrag mit n8n). `summary`/`topic` schreibt das Backend auf Deutsch.
- Auch die Anstöße an das Modell (`generate_reply`) sind auf Bosnisch, damit es nicht ins Deutsche kippt.
- Defaults für `bs`: Persona `Amina`, Zeitzone `Europe/Sarajevo`, Stimme `marin`, fiktiver Test-Lead „TEST Gradnja d.o.o.“.
- DNC-Code-Sicherung erkennt zusätzlich bosnische Sperrwünsche („ne zovite me više“, „izbrišite moj broj“ …), immer aktiv.
- **Schutz des Bestands (fail-closed):** `bs` startet nur mit `STEPSALES_WEB_TEST=true` (keine Telefonie, kein n8n, kein Airtable, simulierte Tools). Agent-Name ist `stepsales-demo-bs`. Die Produktionsnamen `stepsales-gptlive`/`stepsales-gemini` verweigert der Code für `bs`. `livekit.toml` ohne Agent-ID.
- Langfuse-Trace trägt `stepsales.language`.

## Konsequenzen

- Die Stimme spricht Bosnisch mit einer nicht bosnischen Stimme. Akzent und Aussprache müssen per Hörtest geprüft werden. Kandidaten: `marin`, `juni`, `nuri`, `gleam`.
- Paketdaten kommen weiter aus deutschsprachigen Quellen. Das Modell gibt sie auf Bosnisch wieder.
- Für echte Anrufe auf Bosnisch bräuchte es eine neue Entscheidung (Telefonie, Zielmarkt, Recht, Agent-Name in n8n/Airtable).

## Verworfene Alternativen

- **Deutsche Prompts ersetzen:** Der deutsche Weg wäre verloren, und die Kopie ließe sich nicht mehr mit dem Original vergleichen.
- **Anderer TTS-Anbieter mit bosnischer Stimme:** GPT-Live ist Sprache-zu-Sprache und lässt sich nicht mit TTS kombinieren (LiveKit-Doku „No realtime hybrid“).
