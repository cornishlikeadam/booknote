import OpenAI from "openai";
import type { LLMAdapter } from "./index";

const client = () => new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
const model = (tier?: "fast" | "smart") =>
  tier === "fast"
    ? process.env.OPENAI_MODEL_FAST ?? "gpt-4o-mini"
    : process.env.OPENAI_MODEL ?? "gpt-4o";

export const openaiAdapter: LLMAdapter = {
  async *stream({ system, messages, tier, maxTokens = 2048, temperature = 0.2 }) {
    const stream = await client().chat.completions.create({
      model: model(tier),
      max_tokens: maxTokens,
      temperature,
      stream: true,
      messages: [{ role: "system", content: system }, ...messages],
    });
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) yield delta;
    }
  },

  async complete({ system, messages, tier, maxTokens = 2048, temperature = 0.2, responseFormat = "text" }) {
    const res = await client().chat.completions.create({
      model: model(tier),
      max_tokens: maxTokens,
      temperature,
      ...(responseFormat === "json" ? { response_format: { type: "json_object" as const } } : {}),
      messages: [{ role: "system", content: system }, ...messages],
    });
    return res.choices[0]?.message?.content ?? "";
  },
};
