import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { probeRegulationName } from "./fetcher.js";

export interface RegulationEntry {
  id: number;
  name: string;
  allVersions: number[];
  isLatest: boolean;
}

export interface RegulationIndex {
  lastUpdated: string;
  maxScannedId: number;
  totalRegulations: number;
  regulations: RegulationEntry[];
}

const __dirname = dirname(fileURLToPath(import.meta.url));

export class IndexManager {
  private regulations: RegulationEntry[] = [];
  private maxScannedId: number = 0;
  private scanning = false;
  private scanComplete = false;

  constructor() {
    this.loadBundledIndex();
  }

  private loadBundledIndex(): void {
    try {
      // In build/, data/ is at ../data/ relative to build/lib/
      const dataPath = join(__dirname, "..", "..", "data", "regulations.json");
      const raw = readFileSync(dataPath, "utf-8");
      const index: RegulationIndex = JSON.parse(raw);
      this.regulations = index.regulations;
      this.maxScannedId = index.maxScannedId;
      console.error(
        `[index] Loaded ${this.regulations.length} regulations (maxScannedId: ${this.maxScannedId})`,
      );
    } catch {
      console.error(
        "[index] Warning: Could not load bundled index, starting empty",
      );
      this.regulations = [];
      this.maxScannedId = 0;
    }
  }

  /**
   * Start background delta scan from maxScannedId+1 onwards.
   * Non-blocking: returns immediately, scan runs in background.
   */
  startDeltaScan(): void {
    if (this.scanning) return;
    this.scanning = true;

    console.error(
      `[index] Starting delta scan from SEQ_HISTORY=${this.maxScannedId + 1}...`,
    );

    this.runDeltaScan().catch((err) => {
      console.error("[index] Delta scan error:", err);
      this.scanning = false;
    });
  }

  private async runDeltaScan(): Promise<void> {
    let consecutiveEmpty = 0;
    const MAX_CONSECUTIVE_EMPTY = 50;
    let newFound = 0;
    let id = this.maxScannedId + 1;

    while (consecutiveEmpty < MAX_CONSECUTIVE_EMPTY) {
      try {
        const name = await probeRegulationName(id);

        if (name) {
          consecutiveEmpty = 0;
          this.mergeEntry(id, name);
          newFound++;
          console.error(`[index] Found new: SEQ_HISTORY=${id} → ${name}`);
        } else {
          consecutiveEmpty++;
        }
      } catch {
        consecutiveEmpty++;
      }

      id++;

      // Small delay to avoid hammering the server
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    this.maxScannedId = id - MAX_CONSECUTIVE_EMPTY - 1;
    this.scanning = false;
    this.scanComplete = true;
    console.error(
      `[index] Delta scan complete. Found ${newFound} new entries. Total: ${this.regulations.length}`,
    );
  }

  private mergeEntry(seqHistory: number, name: string): void {
    // Find existing regulation with same name
    const existing = this.regulations.find((r) => r.name === name);

    if (existing) {
      // Add this version if not already present
      if (!existing.allVersions.includes(seqHistory)) {
        existing.allVersions.push(seqHistory);
        existing.allVersions.sort((a, b) => a - b);
      }
      // Update latest id if this is newer
      if (seqHistory > existing.id) {
        existing.id = seqHistory;
      }
    } else {
      // New regulation
      this.regulations.push({
        id: seqHistory,
        name,
        allVersions: [seqHistory],
        isLatest: true,
      });
    }
  }

  /**
   * Search regulations by keyword (simple substring match).
   */
  search(query: string): RegulationEntry[] {
    const q = query.toLowerCase().replace(/\s+/g, "");
    return this.regulations.filter((r) =>
      r.name.toLowerCase().replace(/\s+/g, "").includes(q),
    );
  }

  /**
   * List all regulations. If latestOnly=true, returns only the latest version of each.
   */
  list(latestOnly: boolean = true): RegulationEntry[] {
    if (latestOnly) {
      return this.regulations.filter((r) => r.isLatest);
    }
    return this.regulations;
  }

  /**
   * Find a regulation by its SEQ_HISTORY id.
   */
  findById(id: number): RegulationEntry | undefined {
    // Check if it's a latest version
    const direct = this.regulations.find((r) => r.id === id);
    if (direct) return direct;

    // Check if it's an older version
    for (const reg of this.regulations) {
      if (reg.allVersions.includes(id)) {
        return { ...reg, id, isLatest: id === reg.allVersions[reg.allVersions.length - 1] };
      }
    }

    return undefined;
  }

  isScanComplete(): boolean {
    return this.scanComplete;
  }

  isScanning(): boolean {
    return this.scanning;
  }

  getStats(): { total: number; maxScannedId: number; scanning: boolean } {
    return {
      total: this.regulations.length,
      maxScannedId: this.maxScannedId,
      scanning: this.scanning,
    };
  }
}
