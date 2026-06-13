"use client";
import { useState } from "react";
import { AudioOverviewPlayer } from "./audio-overview-player";
import { MindMapView } from "./mind-map-view";

/** Renders any Studio/output `content` payload according to its `kind`. */
export function StudioOutputView({ kind, content }: { kind: string; content: any }) {
  switch (kind) {
    case "podcast":
      return <AudioOverviewPlayer script={content} />;
    case "mindmap":
      return <MindMapView map={content} />;
    case "study_guide":
      return <StudyGuideView content={content} />;
    case "faq":
      return <FaqView content={content} />;
    case "quiz":
      return <QuizView content={content} />;
    case "briefing":
      return <BriefingView content={content} />;
    case "summary":
      return <SummaryView content={content} />;
    default:
      return (
        <div className="bn-polaroid p-5">
          <pre className="bn-sys whitespace-pre-wrap">{JSON.stringify(content, null, 2)}</pre>
        </div>
      );
  }
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bn-polaroid bn-holo-edge p-5">
      <p className="bn-sys">{title}</p>
      {children}
    </div>
  );
}

function StudyGuideView({ content }: { content: any }) {
  return (
    <Card title="Study Guide">
      <div className="mt-2 space-y-5">
        {(content.sections ?? []).map((s: any, i: number) => (
          <div key={i}>
            <h3 className="bn-book-text text-lg">{s.heading}</h3>
            {s.summary && <p className="mt-1 text-sm text-graphite">{s.summary}</p>}
            {s.key_points?.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {s.key_points.map((p: string, j: number) => <li key={j}>{p}</li>)}
              </ul>
            )}
          </div>
        ))}

        {content.glossary?.length > 0 && (
          <div>
            <h3 className="bn-book-text text-lg">Glossary</h3>
            <dl className="mt-2 space-y-2 text-sm">
              {content.glossary.map((g: any, i: number) => (
                <div key={i}>
                  <dt className="font-display font-semibold">{g.term}</dt>
                  <dd className="text-graphite">{g.definition}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {content.discussion_questions?.length > 0 && (
          <div>
            <h3 className="bn-book-text text-lg">Discussion questions</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {content.discussion_questions.map((q: string, i: number) => <li key={i}>{q}</li>)}
            </ol>
          </div>
        )}
      </div>
    </Card>
  );
}

function FaqView({ content }: { content: any }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Card title="FAQ">
      <div className="mt-2 divide-y divide-hairline">
        {(content.faqs ?? []).map((f: any, i: number) => (
          <div key={i} className="py-3">
            <button
              onClick={() => setOpen(open === i ? null : i)}
              className="flex w-full items-center justify-between text-left font-display font-medium"
            >
              <span>{f.question}</span>
              <span className="bn-sys ml-3 shrink-0">{open === i ? "–" : "+"}</span>
            </button>
            {open === i && <p className="mt-2 text-sm text-graphite">{f.answer}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function QuizView({ content }: { content: any }) {
  const questions = content.questions ?? [];
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const answered = Object.keys(answers).length;
  const correct = questions.filter((q: any, i: number) => answers[i] === q.correct_index).length;

  return (
    <Card title={`Quiz${answered > 0 ? ` · ${correct}/${answered} correct` : ""}`}>
      <div className="mt-2 space-y-5">
        {questions.map((q: any, i: number) => {
          const picked = answers[i];
          return (
            <div key={i}>
              <p className="font-display font-medium">{i + 1}. {q.question}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {q.choices.map((c: string, j: number) => {
                  const isPicked = picked === j;
                  const isCorrect = j === q.correct_index;
                  let style: React.CSSProperties = { borderColor: "var(--bn-hairline)" };
                  if (picked !== undefined) {
                    if (isCorrect) style = { borderColor: "var(--bn-accent-2)", boxShadow: "var(--bn-glow)" };
                    else if (isPicked) style = { borderColor: "var(--bn-alert)" };
                  }
                  return (
                    <button
                      key={j}
                      onClick={() => picked === undefined && setAnswers((a) => ({ ...a, [i]: j }))}
                      disabled={picked !== undefined}
                      className="rounded-chip border px-3 py-2 text-left text-sm transition-colors"
                      style={style}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
              {picked !== undefined && q.explanation && (
                <p className="bn-sys mt-2" style={{ color: "var(--bn-ink-3)" }}>{q.explanation}</p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function BriefingView({ content }: { content: any }) {
  return (
    <Card title="Briefing Document">
      <div className="mt-2 space-y-4">
        <h3 className="bn-book-text text-xl">{content.title}</h3>
        <p className="text-sm">{content.overview}</p>
        {content.key_themes?.length > 0 && (
          <div>
            <h4 className="font-display font-semibold">Key themes</h4>
            <ul className="mt-2 space-y-2 text-sm">
              {content.key_themes.map((t: any, i: number) => (
                <li key={i}><span className="font-display font-medium">{t.theme}:</span> {t.detail}</li>
              ))}
            </ul>
          </div>
        )}
        {content.notable_details?.length > 0 && (
          <div>
            <h4 className="font-display font-semibold">Notable details</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {content.notable_details.map((d: string, i: number) => <li key={i}>{d}</li>)}
            </ul>
          </div>
        )}
        {content.conclusion && (
          <p className="text-sm text-graphite">{content.conclusion}</p>
        )}
      </div>
    </Card>
  );
}

function SummaryView({ content }: { content: any }) {
  return (
    <Card title="Summary">
      <div className="mt-2 space-y-4">
        {content.summary && <p className="text-sm">{content.summary}</p>}
        {content.takeaways?.length > 0 && (
          <div>
            <h4 className="font-display font-semibold">Takeaways</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {content.takeaways.map((t: string, i: number) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        )}
        {content.key_terms?.length > 0 && (
          <div>
            <h4 className="font-display font-semibold">Key terms</h4>
            <dl className="mt-2 space-y-2 text-sm">
              {content.key_terms.map((g: any, i: number) => (
                <div key={i}>
                  <dt className="font-display font-semibold">{g.term}</dt>
                  <dd className="text-graphite">{g.definition}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {content.actions?.length > 0 && (
          <div>
            <h4 className="font-display font-semibold">Suggested actions</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {content.actions.map((a: string, i: number) => <li key={i}>{a}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
