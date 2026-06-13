"use client";
import { useEffect, useState } from "react";

/** Polaroid Holo (light) ⇄ Holo Chronicles (NVH dark). */
export function ThemeToggle() {
  const [nvh, setNvh] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = nvh ? "nvh" : "";
  }, [nvh]);
  return (
    <button onClick={() => setNvh(!nvh)} className="bn-sys rounded-chip border border-hairline px-3 py-1.5">
      {nvh ? "daylight" : "chronicle"}
    </button>
  );
}
