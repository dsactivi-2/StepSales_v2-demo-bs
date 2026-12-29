// Schaltet jede Meldung im Skript einzeln ab. Die Tests müssen das jedes Mal merken.
const pfad = "f/stepsales/anruf_abgleich.ts", original = await Bun.file(pfad).text();
const stellen = [...original.matchAll(/\bmelde\(/g)].map((m) => m.index);
const unbemerkt: string[] = [];
for (const i of stellen) {
  await Bun.write(pfad, original.slice(0, i) + "((..._: unknown[]) => {})(" + original.slice(i + "melde(".length));
  if (Bun.spawnSync(["bun", "test", "tests/"]).exitCode === 0) unbemerkt.push(`Zeile ${original.slice(0, i).split("\n").length}: ${original.slice(i, i + 90).split("\n")[0]}`);
}
await Bun.write(pfad, original);
console.log(`${stellen.length} Meldungen abgeschaltet, ${unbemerkt.length} davon unbemerkt\n${unbemerkt.join("\n")}`);
process.exit(unbemerkt.length || !stellen.length ? 1 : 0);
