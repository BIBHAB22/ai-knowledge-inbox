import { z } from "zod";
import type { IngestRequest, QueryRequest } from "./contract.ts";

export const ingestRequestSchema: z.ZodType<IngestRequest> = z.discriminatedUnion("sourceType", [
  z.object({
    sourceType: z.literal("note"),
    content: z.string().trim().min(1, "Note is empty").max(100_000),
  }),
  z.object({
    sourceType: z.literal("url"),
    url: z.url({ protocol: /^https?$/, error: "Must be a valid http or https URL" }).max(2048),
  }),
]);

export const queryRequestSchema: z.ZodType<QueryRequest> = z.object({
  question: z.string().trim().min(1, "Question is empty").max(1000),
  topK: z.number().int().min(1).max(20).optional(),
});
