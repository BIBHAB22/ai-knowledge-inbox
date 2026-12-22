export interface ResolvedAnswer {
  answer: string;
  cited: Set<number>;
  invalid: number[];
}

/**
 * Finds the [n] markers in an answer. Markers for sources that were never provided
 * are removed, so the user never sees a citation that leads nowhere.
 */
export function resolveCitations(rawAnswer: string, sourceCount: number): ResolvedAnswer {
  const cited = new Set<number>();
  const invalid: number[] = [];

  const answer = rawAnswer
    // Models sometimes write [1, 2] despite the prompt; normalise to [1][2].
    .replace(/\[(\d+(?:\s*,\s*\d+)+)\]/g, (_, list: string) =>
      list.split(",").map((n) => `[${n.trim()}]`).join(""),
    )
    .replace(/\s*\[(\d+)\]/g, (marker, digits: string) => {
      const citation = Number(digits);
      if (citation >= 1 && citation <= sourceCount) {
        cited.add(citation);
        return marker;
      }
      invalid.push(citation);
      return "";
    });

  return { answer, cited, invalid };
}
