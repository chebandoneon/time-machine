import { Compass, Hourglass, Library, Map as MapIcon, RefreshCw, SplitSquareHorizontal, UserRound } from "lucide-react";
import { ReactElement, useEffect } from "react";
import { href, navigate, useRoute } from "./state/router";
import { useApp } from "./state/store";
import { Explore } from "./views/Explore";
import { PlacePage } from "./views/PlacePage";
import { EventPage } from "./views/EventPage";
import { Timeline } from "./views/Timeline";
import { Discover, CollectionPage, CategoryPage } from "./views/Discover";
import { Compare } from "./views/Compare";
import { Ask } from "./views/Ask";
import { Profile } from "./views/Profile";
import { About } from "./views/About";
import { MyCollectionPage, SharedCollectionPage } from "./views/MyCollections";

const TABS = [
  { id: "explore", label: "Explore", Icon: MapIcon },
  { id: "timeline", label: "Timeline", Icon: Hourglass },
  { id: "discover", label: "Discover", Icon: Library },
  { id: "compare", label: "Compare", Icon: SplitSquareHorizontal },
  { id: "profile", label: "Profile", Icon: UserRound },
] as const;

// Explore stays mounted under every page; it must only read the parameters of its own links.
const NO_PARAMS = new URLSearchParams();

export function App() {
  const { load, retry } = useApp();
  const route = useRoute();
  const [head, id] = route.path;

  useEffect(() => { if (!head) navigate(href("explore"), true); }, [head]);

  if (load.status === "loading") {
    return <div className="loading-screen"><Compass size={40} className="faint" /><div className="spinner" /><div className="muted">Loading records…</div></div>;
  }
  if (load.status === "failed") {
    return (
      <div className="loading-screen">
        <h2>The records could not be loaded</h2>
        <p className="muted">{load.message}</p>
        <button className="btn primary" onClick={retry}><RefreshCw size={16} />Try again</button>
      </div>
    );
  }

  // Detail pages cover the tab content; Explore stays mounted underneath so the map keeps its state.
  let overlay: ReactElement | null = null;
  switch (head) {
    case "place": overlay = <PlacePage id={id} />; break;
    case "event": overlay = <EventPage id={id} />; break;
    case "collection": overlay = <CollectionPage id={id} />; break;
    case "category": overlay = <CategoryPage id={id} />; break;
    case "ask": overlay = <Ask params={route.params} />; break;
    case "about": overlay = <About />; break;
    case "my": overlay = <MyCollectionPage id={id} />; break;
    case "shared": overlay = <SharedCollectionPage params={route.params} />; break;
  }
  const tab = TABS.some((t) => t.id === head) ? head : overlay ? null : "explore";
  const exploreVisible = tab === "explore" && !overlay;

  return (
    <div className="app">
      <div className="screen">
        <div style={{ display: exploreVisible ? "block" : "none", height: "100%" }}>
          <Explore visible={exploreVisible} params={head === "explore" ? route.params : NO_PARAMS} />
        </div>
        {!overlay && tab !== "explore" && (
          <div className="scroll" key={tab}>
            {tab === "timeline" && <Timeline />}
            {tab === "discover" && <Discover />}
            {tab === "compare" && <Compare params={route.params} />}
            {tab === "profile" && <Profile />}
          </div>
        )}
        {overlay && <div className="scroll" key={route.path.join("/")}>{overlay}</div>}
      </div>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(({ id: t, label, Icon }) => (
          <a key={t} href={href(t)} aria-current={tab === t ? "page" : undefined}>
            <Icon size={22} aria-hidden />{label}
          </a>
        ))}
      </nav>
    </div>
  );
}
