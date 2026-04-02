import { z } from "zod";
import type { IndexManager } from "../lib/index-manager.js";

export const listInputSchema = {
  includeOldVersions: z
    .boolean()
    .optional()
    .default(false)
    .describe("true이면 구버전 포함, false이면 최신 버전만 표시"),
};

export function handleList(indexManager: IndexManager) {
  return async ({ includeOldVersions }: { includeOldVersions?: boolean }) => {
    const results = indexManager.list(!includeOldVersions);
    const stats = indexManager.getStats();

    const lines = results.map(
      (r) => `- [${r.id}] ${r.name}`,
    );

    const statusLine = stats.scanning
      ? "\n(인덱스 업데이트 스캔 진행 중...)"
      : "";

    return {
      content: [
        {
          type: "text" as const,
          text: `한성대학교 규정 목록 (${results.length}건):${statusLine}\n\n${lines.join("\n")}\n\n규정 내용을 보려면 get_regulation 도구에 id를 전달하세요.`,
        },
      ],
    };
  };
}
