"use client";
import { useEffect, useState } from "react";

/** Polaroid Holo (light) ⇄ Holo Chronicles (NVH dark). */
export function ThemeToggle() {
  const [nvh, setNvh] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = nvh ? "nvh" : "";
  }, [nvh]);
  return (
    <button type="button" onClick={() => setNvh(!nvh)} className="bn-filter-chip">
      {nvh ? "daylight" : "chronicle"}
    </button>
  );
}
