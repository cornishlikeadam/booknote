"use client";
import { useMemo, useState } from "react";
import type { MindMap } from "@/types/domain";

const GROUP_COLORS: Record<string, string> = {
  core: "var(--bn-accent)",
  concept: "var(--bn-accent-2)",
  detail: "var(--bn-lilac)",
};
const FALLBACK_COLORS = ["var(--bn-accent-2)", "var(--bn-lilac)", "var(--bn-blush)"];

function colorFor(group: string | undefined, idx: number): string {
  if (group && GROUP_COLORS[group]) return GROUP_COLORS[group];
  return FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
}

const VIEW = 640;
const CENTER = VIEW / 2;

/** Radial concept map for a Studio "Mind Map" output — BOOK.NOTE's
 *  visual source map, the analogue of NotebookLM's mind maps. */
export function MindMapView({ map }: { map: MindMap }) {
  const [selected, setSelected] = useState<string | null>(null);

  const { nodes, positions } = useMemo(() => {
    const nodes = map.nodes?.length ? map.nodes : [{ id: "n0", label: map.topic || "Topic" }];
    const centerIdx = Math.max(0, nodes.findIndex((n) => n.group === "core" || n.id === "n0"));
    const peripheral = nodes.filter((_, i) => i !== centerIdx);
    const radius = Math.min(260, 140 + peripheral.length * 12);

    const positions = new Map<string, { x: number; y: number }>();
    positions.set(nodes[centerIdx].id, { x: CENTER, y: CENTER });
    peripheral.forEach((n, i) => {
      const angle = (i / peripheral.length) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: CENTER + radius * Math.cos(angle),
        y: CENTER + radius * Math.sin(angle),
      });
    });
    return { nodes, positions, centerIdx };
  }, [map]);

  const byId = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="bn-polaroid bn-holo-edge p-5">
      <p className="bn-sys">Mind Map</p>
      <h3 className="bn-book-text text-xl">{map.topic}</h3>

      <div className="mt-4 overflow-x-auto">
        <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="mx-auto h-auto w-full max-w-xl">
          {(map.edges ?? []).map((e, i) => {
            const a = positions.get(e.from);
            const b = positions.get(e.to);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const dim = selected && e.from !== selected && e.to !== selected;
            return (
              <g key={i} opacity={dim ? 0.18 : 1}>
                <line
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="var(--bn-hairline)"
                  strokeWidth={1.5}
                />
                {e.label && (
                  <text x={mx} y={my} textAnchor="middle" className="select-none"
                    style={{ fontFamily: "var(--bn-font-system)", fontSize: 9, fill: "var(--bn-ink-3)" }}>
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}

          {nodes.map((n, i) => {
            const p = positions.get(n.id);
            if (!p) return null;
            const isCore = n.group === "core" || n.id === "n0";
            const w = Math.min(160, Math.max(64, n.label.length * 7 + 24));
            const h = isCore ? 52 : 40;
            const dim = selected && selected !== n.id && !(map.edges ?? []).some(
              (e) => (e.from === selected && e.to === n.id) || (e.to === selected && e.from === n.id)
            );
            return (
              <g
                key={n.id}
                opacity={dim ? 0.35 : 1}
                style={{ cursor: "pointer" }}
                onClick={() => setSelected(selected === n.id ? null : n.id)}
              >
                <rect
                  x={p.x - w / 2} y={p.y - h / 2} width={w} height={h} rx={isCore ? 16 : 12}
                  fill={isCore ? "var(--bn-card)" : "var(--bn-frame)"}
                  stroke={colorFor(n.group, i)}
                  strokeWidth={isCore ? 2.5 : 1.5}
                />
                <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle"
                  style={{
                    fontFamily: isCore ? "var(--bn-font-display)" : "var(--bn-font-book)",
                    fontWeight: isCore ? 600 : 400,
                    fontSize: isCore ? 13 : 12,
                    fill: "var(--bn-ink)",
                  }}>
                  {n.label.length > 22 ? n.label.slice(0, 21) + "…" : n.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selected && byId.get(selected) && (
        <p className="bn-sys mt-2">
          {byId.get(selected)!.label}
          {byId.get(selected)!.group ? ` · ${byId.get(selected)!.group}` : ""}
        </p>
      )}
      <p className="bn-sys mt-1" style={{ color: "var(--bn-ink-3)" }}>Click a node to highlight its connections.</p>
    </div>
  );
}
