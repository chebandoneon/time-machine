import {
  BookOpen, Building2, Castle, Church, Cog, Drama, Flame, Gavel, Ghost, Hammer, Landmark, LucideIcon, Pickaxe, Pyramid, Route, Star, Swords, TrainFront, House,
} from "lucide-react";
import {
  createElement, BookOpen as vBookOpen, Building2 as vBuilding2, Castle as vCastle, Church as vChurch, Cog as vCog, Drama as vDrama, Flame as vFlame, Gavel as vGavel, Ghost as vGhost, Hammer as vHammer, Landmark as vLandmark, Pickaxe as vPickaxe, Pyramid as vPyramid, Route as vRoute, Star as vStar, Swords as vSwords, TrainFront as vTrainFront, House as vHouse,
} from "lucide";

/** Only the icons the map draws, as SVG for Leaflet markers. */
const vanilla = { BookOpen: vBookOpen, Building2: vBuilding2, Castle: vCastle, Church: vChurch, Cog: vCog, Drama: vDrama, Flame: vFlame, Gavel: vGavel, Ghost: vGhost, Hammer: vHammer, Landmark: vLandmark, Pickaxe: vPickaxe, Pyramid: vPyramid, Route: vRoute, Star: vStar, Swords: vSwords, TrainFront: vTrainFront, House: vHouse } as const;
import type { EventCategory, PlaceCategory } from "../core/model";

/** One icon per category, shared by the map, lists and filters. */
export const CATEGORY_ICON: Record<PlaceCategory, [LucideIcon, keyof typeof vanilla]> = {
  ancient_civilization: [Pyramid, "Pyramid"],
  roman_empire: [Landmark, "Landmark"],
  medieval_settlement: [House, "House"],
  religious_monument: [Church, "Church"],
  fortification: [Castle, "Castle"],
  archaeological_site: [Pickaxe, "Pickaxe"],
  historical_building: [Building2, "Building2"],
  battle_or_event: [Swords, "Swords"],
  trade_route: [Route, "Route"],
  lost_city: [Ghost, "Ghost"],
  infrastructure: [TrainFront, "TrainFront"],
};

export const EVENT_ICON: Record<EventCategory, [LucideIcon, keyof typeof vanilla]> = {
  political: [Gavel, "Gavel"],
  military: [Swords, "Swords"],
  religious: [BookOpen, "BookOpen"],
  cultural: [Drama, "Drama"],
  disaster: [Flame, "Flame"],
  construction: [Hammer, "Hammer"],
  founding: [Star, "Star"],
  technological: [Cog, "Cog"],
};

/** SVG markup for map markers (Leaflet needs HTML, not React elements). */
export function iconSVG(name: keyof typeof vanilla, size = 16): string {
  const el = createElement(vanilla[name], { width: size, height: size, "stroke-width": 2.25 });
  return el.outerHTML;
}

/** Marker colour per category (plain hex: Leaflet writes it into SVG attributes, where CSS variables do not resolve). */
const CATEGORY_HEX: Record<PlaceCategory, string> = {
  ancient_civilization: "#a0522d", roman_empire: "#a3352b", medieval_settlement: "#6b6b2a", religious_monument: "#5a4a9b",
  fortification: "#555b63", archaeological_site: "#9b6a2f", historical_building: "#2f5f7a", battle_or_event: "#8c2f4a",
  trade_route: "#3f7a5a", lost_city: "#6a6a6a", infrastructure: "#3c6e91",
};
export const categoryColor = (c: PlaceCategory) => CATEGORY_HEX[c];
