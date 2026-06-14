/** BOOK.NOTE shared domain types. Database types: run `npm run db:types` after migrating. */

export type Plan = "free" | "pro" | "creator" | "career";
export type Persona = "student" | "creator" | "researcher" | "job_seeker" | "founder";
export type DocumentStatus = "uploading" | "processing" | "ready" | "error";
export type OutputKind =
  | "summary" | "notes" | "flashcards" | "actions"
  | "script" | "narration" | "resume_bullets"
  | "study_guide" | "faq" | "quiz" | "podcast" | "mindmap" | "briefing";

export interface BNDocument {
  id: string;
  user_id: string;
  title: string;
  file_type: string;
  status: DocumentStatus;
  storage_path: string;
  page_count: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Chunk {
  id: string;
  document_id: string;
  content: string;
  page: number | null;
  section: string | null;
  token_count: number;
}

export interface Citation {
  n: number;
  chunk_id: string;
  document_id: string;
  title: string;
  page: number | null;
  snippet: string;
}

export interface RetrievedChunk extends Chunk {
  score: number;
  document_title: string;
}

export interface PlanLimits {
  uploadsPerMonth: number;
  chatsPerDay: number;
  ttsMinutesPerMonth: number;
  maxFileMB: number;
  crossBookSynthesis: boolean;
  exports: boolean;
}

/** A "Notebook" groups one or more documents into a shared workspace —
 *  the BOOK.NOTE answer to NotebookLM's multi-source notebooks. */
export interface Notebook {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  icon: string | null;
  created_at: string;
  updated_at?: string;
}

/** Join row linking a document into a notebook's source list. */
export interface NotebookSource {
  id: string;
  notebook_id: string;
  document_id: string;
  added_at: string;
}

export interface NotebookSourceWithDoc extends NotebookSource {
  document: BNDocument;
}

/** A single line in an Audio Overview ("Studio" podcast) script. */
export interface PodcastSegment {
  speaker: string;
  voice?: "male" | "female" | string;
  text: string;
}

export interface PodcastScript {
  title: string;
  hosts?: {
    host_a?: { speaker: "Host A" | string; voice?: "male" | string; style?: string };
    host_b?: { speaker: "Host B" | string; voice?: "female" | string; style?: string };
  };
  segments: PodcastSegment[];
}

export interface MindMapNode {
  id: string;
  label: string;
  group?: string;
  level?: number;
}

export interface MindMapEdge {
  from: string;
  to: string;
  label?: string;
}

export interface MindMap {
  topic: string;
  nodes: MindMapNode[];
  edges: MindMapEdge[];
}

/** A generated Studio/output row (summary, podcast, mindmap, quiz, ...). */
export interface Output {
  id: string;
  owner: string;
  document_id: string | null;
  notebook_id?: string | null;
  kind: string;
  mode: string;
  content: any;
  created_at: string;
}
