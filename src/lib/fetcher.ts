const BASE_URL =
  "https://rule.hansung.ac.kr/lmxsrv/law/lawFullContent.do";

const cache = new Map<number, string>();

/**
 * Fetch regulation HTML by SEQ_HISTORY id.
 * Returns raw HTML string, or null if the regulation doesn't exist.
 */
export async function fetchRegulationHtml(
  seqHistory: number,
): Promise<string | null> {
  if (cache.has(seqHistory)) {
    return cache.get(seqHistory)!;
  }

  const url = `${BASE_URL}?SEQ_HISTORY=${seqHistory}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "hansung-regulation-mcp/0.1.0",
      Accept: "text/html",
    },
  });

  if (!res.ok) {
    return null;
  }

  const html = await res.text();

  // Check if the page has actual content (lawname div)
  if (!html.includes('class="lawname"')) {
    return null;
  }

  cache.set(seqHistory, html);
  return html;
}

/**
 * Quickly check if a SEQ_HISTORY has content by fetching and looking for lawname.
 * Returns the regulation name if found, null otherwise.
 */
export async function probeRegulationName(
  seqHistory: number,
): Promise<string | null> {
  const html = await fetchRegulationHtml(seqHistory);
  if (!html) return null;

  const match = html.match(/class="lawname"[^>]*>([^<]+)</);
  if (!match) return null;

  return match[1].trim().replace(/\s+/g, " ");
}
