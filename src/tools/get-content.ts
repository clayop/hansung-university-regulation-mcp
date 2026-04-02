import { z } from "zod";
import { fetchRegulationHtml } from "../lib/fetcher.js";
import { parseRegulation, toMarkdown } from "../lib/parser.js";

export const getContentInputSchema = {
  id: z
    .number()
    .int()
    .positive()
    .describe(
      "규정의 SEQ_HISTORY ID (search_regulations 또는 list_regulations 결과에서 확인)",
    ),
};

export function handleGetContent() {
  return async ({ id }: { id: number }) => {
    const html = await fetchRegulationHtml(id);

    if (!html) {
      return {
        content: [
          {
            type: "text" as const,
            text: `SEQ_HISTORY=${id}에 해당하는 규정을 찾을 수 없습니다.`,
          },
        ],
        isError: true,
      };
    }

    const parsed = parseRegulation(html);
    const markdown = toMarkdown(parsed);

    return {
      content: [
        {
          type: "text" as const,
          text: markdown,
        },
      ],
    };
  };
}
