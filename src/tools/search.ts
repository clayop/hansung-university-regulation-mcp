import { z } from "zod";
import type { IndexManager } from "../lib/index-manager.js";

export const searchInputSchema = {
  query: z.string().describe("검색 키워드 (예: '학칙', '장학금', '교원임용')"),
};

export function handleSearch(indexManager: IndexManager) {
  return async ({ query }: { query: string }) => {
    const results = indexManager.search(query);

    if (results.length === 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: `"${query}"에 대한 검색 결과가 없습니다.`,
          },
        ],
      };
    }

    const lines = results.map(
      (r) =>
        `- [SEQ_HISTORY=${r.id}] ${r.name} (버전 ${r.allVersions.length}개)`,
    );

    return {
      content: [
        {
          type: "text" as const,
          text: `"${query}" 검색 결과 (${results.length}건):\n\n${lines.join("\n")}\n\n규정 내용을 보려면 get_regulation 도구에 id를 전달하세요.`,
        },
      ],
    };
  };
}
