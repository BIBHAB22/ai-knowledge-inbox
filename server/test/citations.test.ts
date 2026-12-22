import { expect, it } from "vitest";
import { resolveCitations } from "../src/rag/citations.ts";

it("collects valid citations and leaves the answer unchanged", () => {
  const { answer, cited, invalid } = resolveCitations("A [1]. B [3][1].", 3);
  expect(answer).toBe("A [1]. B [3][1].");
  expect([...cited]).toEqual([1, 3]);
  expect(invalid).toEqual([]);
});

it("splits grouped citations", () => {
  expect(resolveCitations("A [1, 2].", 2).answer).toBe("A [1][2].");
});

it("removes citations to sources that were never provided", () => {
  const { answer, cited, invalid } = resolveCitations("A [1]. B [7].", 2);
  expect(answer).toBe("A [1]. B.");
  expect([...cited]).toEqual([1]);
  expect(invalid).toEqual([7]);
});
