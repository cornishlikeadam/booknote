import Anthropic from "@anthropic-ai/sdk";
import type { LLMAdapter } from "./index";

const client = () => new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

const model = (tier?: "fast" | "smart") =>
  tier === "fast"
    ? process.env.ANTHROPIC_MODEL_FAST ?? "claude-haiku-4-5"
    : process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";

export const anthropicAdapter: LLMAdapter = {
  async *stream({ system, messages, tier, maxTokens = 2048, temperature = 0.2 }) {
    const stream = client().messages.stream({
      model: model(tier),
      max_tokens: maxTokens,
      temperature,
      system,
      messages,
    });
    for await (const event of stream) {
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        yield event.delta.text;
      }
    }
  },

  async complete({ system, messages, tier, maxTokens = 2048, temperature = 0.2 }) {
    const res = await client().messages.create({
      model: model(tier),
      max_tokens: maxTokens,
      temperature,
      system,
      messages,
    });
    return res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
  },
};
