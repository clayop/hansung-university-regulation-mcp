/**
 * Build regulation index by scanning all SEQ_HISTORY values.
 * Usage: npx tsx scripts/build-index.ts
 */

import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = "https://rule.hansung.ac.kr/lmxsrv/law/lawFullContent.do";
const MAX_ID = 1800;
const CONCURRENCY = 5;
const DELAY_MS = 100;

interface RegulationEntry {
  id: number;
  name: string;
  allVersions: number[];
  isLatest: boolean;
}

async function probeName(seqHistory: number): Promise<string | null> {
  try {
    const res = await fetch(`${BASE_URL}?SEQ_HISTORY=${seqHistory}`, {
      headers: { "User-Agent": "hansung-regulation-mcp-indexer/0.1.0" },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/class="lawname"[^>]*>([^<]+)</);
    if (!match) return null;
    return match[1].trim().replace(/\s+/g, " ");
  } catch {
    return null;
  }
}

async function main() {
  console.log(`Scanning SEQ_HISTORY 1 to ${MAX_ID}...`);

  const byName = new Map<string, number[]>();
  let scanned = 0;

  // Process in batches
  for (let start = 1; start <= MAX_ID; start += CONCURRENCY) {
    const batch = Array.from(
      { length: Math.min(CONCURRENCY, MAX_ID - start + 1) },
      (_, i) => start + i,
    );

    const results = await Promise.all(
      batch.map(async (id) => {
        const name = await probeName(id);
        return { id, name };
      }),
    );

    for (const { id, name } of results) {
      if (name) {
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name)!.push(id);
      }
    }

    scanned += batch.length;
    if (scanned % 100 === 0) {
      console.log(`  Scanned ${scanned}/${MAX_ID} (found ${byName.size} unique regulations)`);
    }

    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  }

  // Build index
  const regulations: RegulationEntry[] = [];
  for (const [name, versions] of byName) {
    versions.sort((a, b) => a - b);
    regulations.push({
      id: versions[versions.length - 1],
      name,
      allVersions: versions,
      isLatest: true,
    });
  }
  regulations.sort((a, b) => b.id - a.id);

  const index = {
    lastUpdated: new Date().toISOString(),
    maxScannedId: MAX_ID,
    totalRegulations: regulations.length,
    regulations,
  };

  const outPath = join(__dirname, "..", "data", "regulations.json");
  writeFileSync(outPath, JSON.stringify(index, null, 2), "utf-8");
  console.log(
    `\nDone! ${regulations.length} unique regulations saved to ${outPath}`,
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
