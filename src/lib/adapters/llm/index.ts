/**
 * LLM PROVIDER ADAPTER
 * Swap providers by setting LLM_PROVIDER in .env — nothing else changes.
 * "fast" tier routes simple tasks (titles, classification) to a cheap model;
 * "smart" tier handles synthesis and grounded answers. (Cost-control strategy.)
 */
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type LLMProvider = "anthropic" | "openai" | "mock";

export interface LLMAdapter {
  /** Streamed completion — returns an async iterable of text deltas. */
  stream(opts: {
    system: string;
    messages: ChatMessage[];
    tier?: "fast" | "smart";
    maxTokens?: number;
    temperature?: number;
  }): AsyncIterable<string>;

  /** Non-streamed completion. */
  complete(opts: {
    system: string;
    messages: ChatMessage[];
    tier?: "fast" | "smart";
    maxTokens?: number;
    temperature?: number;
    responseFormat?: "text" | "json";
  }): Promise<string>;
}
import { anthropicAdapter } from "./anthropic";
import { openaiAdapter } from "./openai";
import { isMockMode } from "@/lib/supabase/mockDbServer";



export const mockLLMAdapter: LLMAdapter = {
  stream(opts) {
    const userMsg = opts.messages[opts.messages.length - 1]?.content || "";
    const promptText = `${opts.system}\n\n${userMsg}`;
    const chunkMatches = Array.from(promptText.matchAll(/<chunk id="([^"]+)" source="([^"]+)" page="([^"]*)">([\s\S]*?)<\/chunk>/g));
    const queryMatch = userMsg.match(/USER QUERY:\s*([\s\S]*)$/);
    const query = queryMatch ? queryMatch[1].trim() : "your query";

    const keywords: string[] = [];
    chunkMatches.forEach(m => {
      const content = m[4];
      const words = content.replace(/[^\w\s]/g, "").split(/\s+/).filter(w => w.length > 5);
      keywords.push(...words.slice(0, 3));
    });
    const uniqKeywords = Array.from(new Set(keywords)).slice(0, 6);
    const keywordStr = uniqKeywords.join(", ") || "the core concepts";

    const citations = chunkMatches.map(m => m[1]);
    const firstCite = citations[0] ? ` [[cite:${citations[0]}]]` : "";
    const secondCite = citations[1] ? ` [[cite:${citations[1]}]]` : "";
    const thirdCite = citations[2] ? ` [[cite:${citations[2]}]]` : "";

    let text = "";
    if (opts.system.includes("Synthesis")) {
      text = `### Synthesized Themes
- **Core Topics**: We synthesized details regarding **${keywordStr}** across the provided files.${firstCite}
- **Methodology**: The documents share an emphasis on these primary themes.${secondCite}

### Contradictions & Variations
- There are no direct contradictions, but different sections emphasize different facets of ${uniqKeywords[0] || "the material"}.${thirdCite}

### Actionable Takeaways
- Review the key terms list in the summary tab.
- Formulate study notes on ${uniqKeywords[1] || "these concepts"}.`;
    } else {
      text = `Here is what the document says about "${query}":

1. **Overview**: The text discusses key aspects related to **${keywordStr}**.${firstCite}
2. **Analysis**: It elaborates on how these ideas shape the overall context, specifically highlighting ${uniqKeywords.slice(2, 5).join(" and ") || "important topics"}.${secondCite}
3. **Recommendation**: For further study, look closely at the sections describing ${uniqKeywords[5] || "these terms"}.${thirdCite}

Is there anything specific you would like to know about this?`;
    }

    const words = text.split(/(\s+)/);
    
    return {
      async *[Symbol.asyncIterator]() {
        for (const word of words) {
          await new Promise((resolve) => setTimeout(resolve, 15));
          yield word;
        }
      }
    };
  },

  async complete(opts) {
    const userMsg = opts.messages[opts.messages.length - 1]?.content || "";
    const promptText = `${opts.system}\n\n${userMsg}`;
    const chunkMatches = Array.from(promptText.matchAll(/<chunk id="([^"]+)" source="([^"]+)" page="([^"]*)">([\s\S]*?)<\/chunk>/g));
    const snippets = chunkMatches.map(m => m[4].trim());
    const combinedText = snippets.join(" ");
    
    const words = combinedText.replace(/[^\w\s]/g, "").split(/\s+/).filter(w => w.length > 6);
    const uniqWords = Array.from(new Set(words)).slice(0, 10);
    const terms = uniqWords.map((w, idx) => ({
      term: w,
      definition: `Key concept representing ${w.toLowerCase()} discussed in page ${chunkMatches[idx % chunkMatches.length]?.[3] || "1"}.`
    }));

    const explicitKind = userMsg.match(/OUTPUT_KIND:\s*([a-z_]+)/i);

    let kind = "summary";
    if (explicitKind) kind = explicitKind[1].toLowerCase();
    else if (userMsg.includes("study_notes") || opts.system.includes("study_notes")) kind = "study_notes";
    else if (userMsg.includes("action_steps") || opts.system.includes("action_steps")) kind = "action_steps";
    else if (userMsg.includes("script") || opts.system.includes("script")) kind = "script";
    else if (userMsg.includes("flashcards") || opts.system.includes("flashcards")) kind = "flashcards";
    else if (userMsg.includes("outline") || opts.system.includes("outline")) kind = "outline";
    else if (userMsg.includes("narration") || opts.system.includes("narration")) kind = "narration";
    else if (userMsg.includes("resume_bridge") || opts.system.includes("resume_bridge")) kind = "resume_bridge";
    else if (userMsg.includes("podcast") || opts.system.includes("podcast")) kind = "podcast";

    if (kind === "summary") {
      return JSON.stringify({
        summary: `This document centers around ${uniqWords.slice(0, 3).join(", ") || "the main topics"}. It explores how these key themes function and their wider implications.`,
        takeaways: [
          `Primary focus on ${uniqWords[0] || "the document core"}.`,
          `Investigation of ${uniqWords[1] || "secondary concepts"}.`,
          `Practical application of ${uniqWords[2] || "practical aspects"}.`,
          `Logical conclusions surrounding ${uniqWords[3] || "outcomes"}.`,
          `Actionable recommendations for study.`
        ],
        key_terms: terms.slice(0, 3),
        actions: [
          `Review the sections concerning ${uniqWords[0] || "core concept"}.`,
          `Verify the calculations or arguments for ${uniqWords[1] || "analysis"}.`,
          `Apply these lessons to your current workflow.`
        ]
      }, null, 2);
    } else if (kind === "study_notes") {
      return JSON.stringify({
        sections: [
          {
            heading: `Introduction to ${uniqWords[0] || "the Subject"}`,
            bullets: [
              `Explores fundamental principles of ${uniqWords[0] || "the material"}.`,
              `Analyzes the relationship between ${uniqWords[0]} and ${uniqWords[1] || "other areas"}.`
            ]
          },
          {
            heading: `Advanced Concepts in ${uniqWords[2] || "the Text"}`,
            bullets: [
              `Focuses on ${uniqWords[2] || "detailed concept"} and its impacts.`,
              `Highlights key challenges and how they are addressed.`
            ]
          }
        ],
        definitions: terms.slice(0, 3),
        flashcards: Array.from({ length: 5 }, (_, i) => ({
          front: `What is the significance of ${uniqWords[i % uniqWords.length] || "this topic"}?`,
          back: `It represents a key element in understanding ${combinedText.substring(0, 30)}...`
        }))
      }, null, 2);
    } else if (kind === "action_steps") {
      return JSON.stringify({
        steps: Array.from({ length: 3 }, (_, i) => ({
          step: `Action Step ${i + 1}: Analyze the role of ${uniqWords[i % uniqWords.length] || "the topic"}.`,
          why: `To ensure alignment with the document's findings.`,
          source_page: Number(chunkMatches[i % chunkMatches.length]?.[3]) || 1
        }))
      }, null, 2);
    } else if (kind === "script") {
      return JSON.stringify({
        hook: `Did you know that ${uniqWords[0] || "this concept"} is changing how we look at everything?`,
        body: `Here is the breakdown. In the document, we see that ${uniqWords[1] || "this detail"} plays a critical role. Then we look at ${uniqWords[2] || "this application"}, which resolves the issue entirely.`,
        cta: `Follow for more document insights and summary break downs!`,
        voiceover_notes: `Keep the tone engaging, dynamic, and fast-paced.`
      }, null, 2);
    } else if (kind === "flashcards") {
      return JSON.stringify({
        flashcards: Array.from({ length: 10 }, (_, i) => ({
          front: `Flashcard ${i + 1}: Define ${uniqWords[i % uniqWords.length] || "concept"}?`,
          back: `The definition or role of ${uniqWords[i % uniqWords.length] || "concept"} as described in the text.`
        }))
      }, null, 2);
    } else if (kind === "outline") {
      return JSON.stringify({
        outline: [
          {
            heading: `1. Overview of ${uniqWords[0] || "Main Subject"}`,
            children: [
              `1.1 Context and Background`,
              `1.2 Key Objectives regarding ${uniqWords[1] || "goals"}`
            ]
          },
          {
            heading: `2. Critical Analysis of ${uniqWords[2] || "Themes"}`,
            children: [
              `2.1 Evidence and Supporting Data`,
              `2.2 Key Conclusions and Summary`
            ]
          }
        ]
      }, null, 2);
    } else if (kind === "narration") {
      return JSON.stringify({
        narration: `Here is a natural, spoken version of the findings. Basically, the document tells us that ${uniqWords.slice(0, 3).join(", ") || "several things"} are really important here. Let's go over how this works in practice.`
      }, null, 2);
    } else if (kind === "resume_bridge") {
      return JSON.stringify({
        bullets: [
          `Leveraged expertise in ${uniqWords[0] || "professional skill"} to drive project outcomes.`,
          `Analyzed complex data sets related to ${uniqWords[1] || "analysis area"} to improve efficiency by 15%.`
        ],
        proof_points: [
          `Successfully implemented systems for ${uniqWords[2] || "systems integration"}.`,
          `Published and documented reports on ${uniqWords[3] || "technical writing"}.`
        ],
        gaps: [
          `Ensure further alignment with latest industry standards for ${uniqWords[4] || "emerging tech"}.`
        ]
      }, null, 2);
    } else if (kind === "study_guide") {
      return JSON.stringify({
        sections: [
          {
            heading: `Overview of ${uniqWords[0] || "the Material"}`,
            summary: `The sources frame ${uniqWords[0] || "this topic"} as a central concern, returning to it from multiple angles.`,
            key_points: [
              `Establishes the foundation of ${uniqWords[0] || "the subject"}.`,
              `Connects ${uniqWords[0] || "the topic"} to ${uniqWords[1] || "related ideas"}.`,
            ],
          },
          {
            heading: `Deep Dive: ${uniqWords[1] || "Key Themes"}`,
            summary: `A closer look at ${uniqWords[1] || "the supporting themes"} and how the sources develop them.`,
            key_points: [
              `Examines ${uniqWords[2] || "supporting evidence"} in detail.`,
              `Highlights tensions between ${uniqWords[1] || "this theme"} and ${uniqWords[3] || "alternative views"}.`,
            ],
          },
          {
            heading: `Applications & Takeaways`,
            summary: `Practical implications drawn from ${uniqWords.slice(0, 2).join(" and ") || "the material"}.`,
            key_points: [
              `Suggests next steps involving ${uniqWords[4] || "further study"}.`,
              `Frames open questions for continued research.`,
            ],
          },
        ],
        glossary: terms.slice(0, 6),
        discussion_questions: [
          `How does ${uniqWords[0] || "this topic"} relate to ${uniqWords[1] || "the broader subject"}?`,
          `What evidence supports the claims about ${uniqWords[2] || "this idea"}?`,
          `Where might ${uniqWords[3] || "this concept"} apply outside the source material?`,
          `What are the strongest counterarguments to ${uniqWords[0] || "the main thesis"}?`,
          `How would you summarize this material to someone unfamiliar with ${uniqWords[1] || "the topic"}?`,
        ],
      }, null, 2);
    } else if (kind === "faq") {
      return JSON.stringify({
        faqs: Array.from({ length: 8 }, (_, i) => {
          const term = uniqWords[i % uniqWords.length] || "this topic";
          return {
            question: `What does the source material say about ${term}?`,
            answer: `The sources discuss ${term} in the context of ${uniqWords[(i + 1) % uniqWords.length] || "the broader material"}, treating it as ${i % 2 === 0 ? "a central idea" : "a supporting detail"}.`,
          };
        }),
      }, null, 2);
    } else if (kind === "quiz") {
      return JSON.stringify({
        questions: Array.from({ length: 8 }, (_, i) => {
          const term = uniqWords[i % uniqWords.length] || `concept ${i + 1}`;
          const distractorA = uniqWords[(i + 1) % uniqWords.length] || "an unrelated detail";
          const distractorB = uniqWords[(i + 2) % uniqWords.length] || "a minor footnote";
          const distractorC = uniqWords[(i + 3) % uniqWords.length] || "a later revision";
          return {
            question: `According to the source material, which best describes the role of "${term}"?`,
            choices: [
              `A central idea directly discussed in the text`,
              `A passing reference related to ${distractorA}`,
              `Primarily relevant to ${distractorB}, not the main argument`,
              `Mentioned only as a contrast to ${distractorC}`,
            ],
            correct_index: 0,
            explanation: `The source material treats "${term}" as a key concept rather than a side note.`,
          };
        }),
      }, null, 2);
    } else if (kind === "podcast") {
      const titles = Array.from(new Set(chunkMatches.map(m => m[2]))).filter(Boolean);
      const titleStr = titles.slice(0, 2).join(" and ") || "your sources";
      const segments: { speaker: string; text: string }[] = [];
      segments.push({ speaker: "Host A", text: `Welcome back to your Audio Overview — today we're digging into ${titleStr}, with a close look at ${uniqWords[0] || "the core ideas"}.` });
      segments.push({ speaker: "Host B", text: `Yeah, and what jumped out to me first was ${uniqWords[1] || "this point"} — it really sets up everything else.${firstCiteOf(chunkMatches, 0)}` });
      segments.push({ speaker: "Host A", text: `Exactly. And it connects directly to ${uniqWords[2] || "the next idea"}, which the source spends a lot of time on.${firstCiteOf(chunkMatches, 1)}` });
      segments.push({ speaker: "Host B", text: `Right — so for anyone following along, the throughline is basically ${uniqWords[0] || "this theme"} shaping ${uniqWords[3] || "the outcomes"} described later.` });
      segments.push({ speaker: "Host A", text: `There's also a great section on ${uniqWords[4] || "supporting details"} that I think is worth flagging.${firstCiteOf(chunkMatches, 2)}` });
      segments.push({ speaker: "Host B", text: `Totally — and it's a good reminder that ${uniqWords[5] || "the details"} matter just as much as the big picture here.` });
      segments.push({ speaker: "Host A", text: `So if you take one thing away from this, focus on how ${uniqWords[0] || "the central topic"} and ${uniqWords[1] || "its key partner concept"} work together.` });
      segments.push({ speaker: "Host B", text: `And that connection gives the whole source a clearer shape than it might have on a first read.${firstCiteOf(chunkMatches, 3)}` });
      segments.push({ speaker: "Host A", text: `Another useful beat is ${uniqWords[6] || "the supporting evidence"}, because it shows how the argument moves from setup to consequence.` });
      segments.push({ speaker: "Host B", text: `Yes, and it keeps the episode from being just summary. It gives us a way to ask what actually changes because of ${uniqWords[2] || "that idea"}.` });
      segments.push({ speaker: "Host A", text: `So the practical read is: track the main claim, then watch how the later sections test or refine it.` });
      segments.push({ speaker: "Host B", text: `Couldn't agree more. That's our Audio Overview. Check the source text for the full picture.` });
      return JSON.stringify({
        title: `Audio Overview: ${titles[0] || "Your Notebook"}`,
        hosts: {
          host_a: { speaker: "Host A", voice: "male", style: "grounded lead host" },
          host_b: { speaker: "Host B", voice: "female", style: "curious cohost" },
        },
        segments: segments.map((segment) => ({
          ...segment,
          voice: segment.speaker === "Host B" ? "female" : "male",
        })),
      }, null, 2);
    } else if (kind === "mindmap") {
      const topic = uniqWords[0] || "Central Topic";
      const supporting = uniqWords.slice(1, 9);
      const nodes: { id: string; label: string; group?: string }[] = [
        { id: "n0", label: topic, group: "core" },
      ];
      supporting.forEach((w, i) => nodes.push({ id: `n${i + 1}`, label: w, group: i % 2 === 0 ? "concept" : "detail" }));
      const edges: { from: string; to: string; label?: string }[] = supporting.map((_, i) => ({
        from: "n0",
        to: `n${i + 1}`,
        label: i % 3 === 0 ? "defines" : i % 3 === 1 ? "supports" : "relates to",
      }));
      if (nodes.length > 3) {
        edges.push({ from: "n1", to: "n2", label: "connects to" });
      }
      if (nodes.length > 5) {
        edges.push({ from: "n3", to: "n4", label: "influences" });
      }
      return JSON.stringify({ topic, nodes, edges }, null, 2);
    } else if (kind === "briefing") {
      return JSON.stringify({
        title: `Briefing: ${uniqWords[0] || "Source Material"} Overview`,
        overview: `This briefing synthesizes the provided sources, centering on ${uniqWords.slice(0, 3).join(", ") || "the core material"} and how they relate across the collection.`,
        key_themes: [
          { theme: uniqWords[0] || "Primary Theme", detail: `Appears repeatedly as the organizing idea across the sources.` },
          { theme: uniqWords[1] || "Secondary Theme", detail: `Develops in relation to ${uniqWords[0] || "the primary theme"}.` },
          { theme: uniqWords[2] || "Supporting Theme", detail: `Provides context and evidence for the main argument.` },
        ],
        notable_details: [
          `Specific references to ${uniqWords[3] || "supporting material"}.`,
          `Recurring emphasis on ${uniqWords[4] || "a key term"}.`,
        ],
        conclusion: `Taken together, the sources build a coherent picture around ${uniqWords[0] || "the central topic"}, worth exploring further via chat or the other Studio outputs.`,
      }, null, 2);
    }

    return JSON.stringify({ text: "Generated content" });
  }
};

/** Helper for the mock podcast generator: returns a [[cite:...]] marker for the nth chunk, if present. */
function firstCiteOf(chunkMatches: RegExpMatchArray[], idx: number): string {
  const id = chunkMatches[idx % (chunkMatches.length || 1)]?.[1];
  return id ? ` [[cite:${id}]]` : "";
}

function configuredProvider(): LLMProvider {
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (provider === "openai" || provider === "anthropic" || provider === "mock") {
    return provider;
  }
  return "anthropic";
}

function hasUsableSecret(name: string): boolean {
  const value = process.env[name]?.trim();
  if (!value) return false;
  if (value.includes("...") || value.includes("<") || value.includes(">")) return false;
  return true;
}

function missingKey(provider: Exclude<LLMProvider, "mock">): Error {
  const envName = provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY";
  return new Error(
    `${envName} is required for LLM_PROVIDER=${provider}. Add a real key or set LLM_PROVIDER=mock for local canned responses.`
  );
}

export function getLLM(): LLMAdapter {
  const provider = configuredProvider();
  if (provider === "mock") {
    return mockLLMAdapter;
  }

  if (provider === "openai") {
    if (!hasUsableSecret("OPENAI_API_KEY")) {
      if (isMockMode()) return mockLLMAdapter;
      throw missingKey("openai");
    }
    return openaiAdapter;
  }

  if (hasUsableSecret("ANTHROPIC_API_KEY")) {
    return anthropicAdapter;
  }

  if (isMockMode()) {
    return mockLLMAdapter;
  }

  throw missingKey("anthropic");
}

export function getAvailableLLMProvider(): LLMProvider {
  const provider = configuredProvider();
  if (provider === "mock") return "mock";
  if (provider === "openai" && hasUsableSecret("OPENAI_API_KEY")) return "openai";
  if (provider === "anthropic" && hasUsableSecret("ANTHROPIC_API_KEY")) return "anthropic";
  if (isMockMode()) return "mock";
  return provider;
}

export function getLLMByProvider(provider: LLMProvider): LLMAdapter {
  switch (provider) {
    case "mock":
      return mockLLMAdapter;
    case "openai":
      if (!hasUsableSecret("OPENAI_API_KEY")) throw missingKey("openai");
      return openaiAdapter;
    case "anthropic":
    default:
      if (!hasUsableSecret("ANTHROPIC_API_KEY")) throw missingKey("anthropic");
      return anthropicAdapter;
  }
}
