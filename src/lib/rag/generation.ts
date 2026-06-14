import { z, type ZodTypeAny } from "zod";
import { getLLM, type ChatMessage, type LLMAdapter } from "@/lib/adapters/llm";
import { contextBlock, OUTPUT_PROMPTS } from "@/lib/rag/prompts";
import type { CitedChunk } from "@/lib/rag/retrieve";

export class GenerationParseError extends Error {
  constructor(message = "Output parsing failed — please retry.") {
    super(message);
    this.name = "GenerationParseError";
  }
}

const KIND_ALIASES: Record<string, string> = {
  actions: "action_steps",
  briefing_doc: "briefing",
  briefing_memo: "briefing",
  notes: "study_notes",
  resume_bullets: "resume_bridge",
};

const stringArray = z.array(z.string());
const nullablePage = z.union([z.number(), z.null()]).optional();

const OUTPUT_SCHEMAS: Record<string, ZodTypeAny> = {
  summary: z.object({
    takeaways: stringArray,
    summary: z.string(),
    key_terms: z.array(z.object({ term: z.string(), definition: z.string() })),
    actions: stringArray,
  }).passthrough(),
  study_notes: z.object({
    sections: z.array(z.object({ heading: z.string(), bullets: stringArray })),
    definitions: z.array(z.object({ term: z.string(), definition: z.string() })),
    flashcards: z.array(z.object({ front: z.string(), back: z.string() })),
  }).passthrough(),
  action_steps: z.object({
    steps: z.array(z.object({ step: z.string(), why: z.string(), source_page: nullablePage })),
  }).passthrough(),
  script: z.object({
    hook: z.string(),
    body: z.string(),
    cta: z.string(),
    voiceover_notes: z.string(),
  }).passthrough(),
  flashcards: z.object({
    flashcards: z.array(z.object({ front: z.string(), back: z.string() })),
  }).passthrough(),
  outline: z.object({
    outline: z.array(z.object({ heading: z.string(), children: stringArray })),
  }).passthrough(),
  narration: z.object({
    narration: z.string(),
  }).passthrough(),
  resume_bridge: z.object({
    bullets: stringArray,
    proof_points: stringArray,
    gaps: stringArray,
  }).passthrough(),
  study_guide: z.object({
    sections: z.array(z.object({
      heading: z.string(),
      summary: z.string(),
      key_points: stringArray,
    })),
    glossary: z.array(z.object({ term: z.string(), definition: z.string() })),
    discussion_questions: stringArray,
  }).passthrough(),
  faq: z.object({
    faqs: z.array(z.object({ question: z.string(), answer: z.string() })),
  }).passthrough(),
  quiz: z.object({
    questions: z.array(z.object({
      question: z.string(),
      choices: z.array(z.string()).length(4),
      correct_index: z.number().int().min(0).max(3),
      explanation: z.string(),
    })),
  }).passthrough(),
  podcast: z.object({
    title: z.string(),
    segments: z.array(z.object({
      speaker: z.string(),
      voice: z.string().optional(),
      text: z.string(),
    }).passthrough()),
  }).passthrough(),
  mindmap: z.object({
    topic: z.string(),
    nodes: z.array(z.object({
      id: z.string(),
      label: z.string(),
      group: z.string().optional(),
      level: z.number().optional(),
    })),
    edges: z.array(z.object({
      from: z.string(),
      to: z.string(),
      label: z.string().optional(),
    })),
  }).passthrough(),
  briefing: z.object({
    title: z.string(),
    overview: z.string(),
    key_themes: z.array(z.object({ theme: z.string(), detail: z.string() })),
    notable_details: stringArray,
    conclusion: z.string(),
  }).passthrough(),
};

export function normalizeOutputKind(kind: string): string {
  const normalized = kind.trim().toLowerCase();
  return KIND_ALIASES[normalized] ?? normalized;
}

export function isSupportedOutputKind(kind: string): boolean {
  return Boolean(OUTPUT_PROMPTS[normalizeOutputKind(kind)]);
}

export function defaultResourceQuery(kind: string): string {
  switch (normalizeOutputKind(kind)) {
    case "podcast":
      return "the most interesting and important ideas across these sources, worth discussing aloud";
    case "mindmap":
      return "the central topic and the key concepts and how they relate";
    case "flashcards":
      return "key terms, testable facts, definitions, examples, distinctions, and likely exam questions";
    case "script":
      return "the strongest hook, narrative arc, key claims, examples, and source-grounded takeaway";
    case "briefing":
      return "main findings, strategic implications, key themes, notable details, and bottom-line conclusion";
    case "summary":
      return "main ideas, key arguments, structure, conclusions, and important definitions";
    default:
      return "main ideas, key arguments, structure, conclusions";
  }
}

export function buildGroundedSystemPrompt(opts: {
  baseSystem: string;
  chunks: CitedChunk[];
  task?: string;
  contextLabel?: string;
}): string {
  const context = opts.chunks.length > 0
    ? contextBlock(opts.chunks)
    : "(no relevant passages were retrieved)";

  return [
    opts.baseSystem,
    "Use the retrieved context below as the sole source of factual claims. The chunks are already filtered by vector/keyword search and are delimited with chunk ids, source titles, and page numbers.",
    `${opts.contextLabel ?? "RETRIEVED CONTEXT"}:\n${context}`,
    opts.task ? `TASK:\n${opts.task}` : "",
  ].filter(Boolean).join("\n\n");
}

export function buildGroundedChatMessages(query: string): ChatMessage[] {
  return [{ role: "user", content: `USER QUERY:\n${query}` }];
}

export function estimateTokens(...texts: string[]): number {
  return Math.ceil(texts.join("\n").length / 4);
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = unfenced.indexOf("{");
  const lastBrace = unfenced.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return unfenced.slice(firstBrace, lastBrace + 1);
  }

  return unfenced;
}

function parseAndValidate(raw: string, kind: string): unknown {
  const parsed = JSON.parse(stripJsonFences(raw));
  const schema = OUTPUT_SCHEMAS[normalizeOutputKind(kind)];
  return schema ? schema.parse(parsed) : parsed;
}

async function repairJson(opts: {
  llm: LLMAdapter;
  kind: string;
  prompt: string;
  raw: string;
}): Promise<unknown> {
  const repaired = await opts.llm.complete({
    system: "You repair malformed JSON for BOOK.NOTE. Return valid JSON only. Do not add markdown fences, comments, explanations, or new unsupported fields.",
    messages: [{
      role: "user",
      content: [
        `OUTPUT_KIND: ${normalizeOutputKind(opts.kind)}`,
        "EXPECTED SHAPE FROM PROMPT:",
        opts.prompt,
        "MALFORMED_OUTPUT:",
        opts.raw,
      ].join("\n\n"),
    }],
    tier: "fast",
    maxTokens: 2500,
    temperature: 0,
    responseFormat: "json",
  });

  return parseAndValidate(repaired, opts.kind);
}

export async function generateStudyResource(opts: {
  chunks: CitedChunk[];
  kind: string;
  mode?: string;
  focus?: string;
  llm?: LLMAdapter;
  maxTokens?: number;
}): Promise<{ kind: string; content: unknown; raw: string; inputTokens: number; outputTokens: number }> {
  const kind = normalizeOutputKind(opts.kind);
  const promptFn = OUTPUT_PROMPTS[kind];
  if (!promptFn) throw new Error(`Unknown output kind: ${opts.kind}`);

  const mode = opts.mode ?? "student";
  const prompt = promptFn(mode);
  const system = buildGroundedSystemPrompt({
    baseSystem: [
      "You are the BOOK.NOTE Studio Engine.",
      "You generate tailored study resources from retrieved notebook/document chunks.",
      "Stay strictly grounded in the retrieved context and do not use outside facts.",
      "Return valid JSON only — no markdown fences, no preamble.",
    ].join(" "),
    chunks: opts.chunks,
    contextLabel: "VECTOR RETRIEVAL CONTEXT",
    task: prompt,
  });

  const messages = [{
    role: "user" as const,
    content: [
      `OUTPUT_KIND: ${kind}`,
      `AUDIENCE_MODE: ${mode}`,
      opts.focus ? `USER_FOCUS: ${opts.focus}` : "",
      "Generate the requested resource now.",
    ].filter(Boolean).join("\n"),
  }];

  const llm = opts.llm ?? getLLM();
  const raw = await llm.complete({
    system,
    messages,
    tier: "smart",
    maxTokens: opts.maxTokens ?? 4000,
    temperature: 0.15,
    responseFormat: "json",
  });

  let content: unknown;
  try {
    content = parseAndValidate(raw, kind);
  } catch {
    try {
      content = await repairJson({ llm, kind, prompt, raw });
    } catch {
      throw new GenerationParseError();
    }
  }

  return {
    kind,
    content,
    raw,
    inputTokens: estimateTokens(system, ...messages.map((m) => m.content)),
    outputTokens: estimateTokens(raw),
  };
}
