import { useEffect, useState } from "react";

/** Hash routes (#/place/rome-colosseum) work on any static host and make every page a shareable link. */
export interface Route { path: string[]; params: URLSearchParams }

function parse(): Route {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  return { path: path.split("/").filter(Boolean).map(decodeURIComponent), params: new URLSearchParams(query) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const href = (...parts: (string | number)[]) => `#/${parts.map((p) => encodeURIComponent(String(p))).join("/")}`;

export function navigate(to: string, replace = false) {
  if (replace) window.location.replace(to);
  else window.location.hash = to.replace(/^#/, "");
}

// Each in-app history entry gets an index, so "back" can tell whether there is an in-app page to
// return to (a shared link opened directly has none, and back would leave the site).
let current: number = window.history.state?.tmIdx ?? 0;
window.history.replaceState({ ...(window.history.state ?? {}), tmIdx: current }, "");
window.addEventListener("hashchange", () => {
  const idx = window.history.state?.tmIdx;
  if (typeof idx === "number") current = idx;
  else {
    current += 1;
    window.history.replaceState({ ...(window.history.state ?? {}), tmIdx: current }, "");
  }
});

/** Back to the previous in-app page, or to a fallback when the page was opened directly. */
export function goBack(fallback = href("explore")) {
  if (current > 0) window.history.back();
  else navigate(fallback, true);
}
