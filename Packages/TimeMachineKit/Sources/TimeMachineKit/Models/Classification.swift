import Foundation

/// Map categories from the product specification.
public enum PlaceCategory: String, Codable, Sendable, CaseIterable, Identifiable {
    case ancientCivilization = "ancient_civilization"
    case romanEmpire = "roman_empire"
    case medievalSettlement = "medieval_settlement"
    case religiousMonument = "religious_monument"
    case fortification = "fortification"
    case archaeologicalSite = "archaeological_site"
    case historicalBuilding = "historical_building"
    case battleOrEvent = "battle_or_event"
    case tradeRoute = "trade_route"
    case lostCity = "lost_city"
    case infrastructure = "infrastructure"

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .ancientCivilization: return "Ancient civilizations"
        case .romanEmpire: return "Roman Empire"
        case .medievalSettlement: return "Medieval settlements"
        case .religiousMonument: return "Churches & religious monuments"
        case .fortification: return "Castles & fortifications"
        case .archaeologicalSite: return "Archaeological sites"
        case .historicalBuilding: return "Historical buildings"
        case .battleOrEvent: return "Battles & events"
        case .tradeRoute: return "Ancient trade routes"
        case .lostCity: return "Lost cities & buildings"
        case .infrastructure: return "Historical infrastructure"
        }
    }

    /// SF Symbol name; kept here so map, lists and filters agree.
    public var symbolName: String {
        switch self {
        case .ancientCivilization: return "building.columns"
        case .romanEmpire: return "laurel.leading"
        case .medievalSettlement: return "house.lodge"
        case .religiousMonument: return "cross"
        case .fortification: return "shield.lefthalf.filled"
        case .archaeologicalSite: return "hammer"
        case .historicalBuilding: return "building.2"
        case .battleOrEvent: return "flag"
        case .tradeRoute: return "point.topleft.down.to.point.bottomright.curvepath"
        case .lostCity: return "questionmark.diamond"
        case .infrastructure: return "tram"
        }
    }
}

/// The three evidence classes the product requires every claim to carry.
public enum EvidenceClass: String, Codable, Sendable, CaseIterable, Comparable {
    /// A. Supported by reliable historical evidence.
    case documentedFact = "documented_fact"
    /// B. A reasonable interpretation supported by available evidence (includes traditions and legends
    /// reported *as* traditions).
    case interpretation = "historical_interpretation"
    /// C. A plausible visualisation or scenario where evidence is incomplete (incl. all AI output).
    case speculative = "speculative_reconstruction"

    public var displayName: String {
        switch self {
        case .documentedFact: return "Documented fact"
        case .interpretation: return "Historical interpretation"
        case .speculative: return "Speculative reconstruction"
        }
    }

    public var shortLabel: String {
        switch self {
        case .documentedFact: return "Documented"
        case .interpretation: return "Interpretation"
        case .speculative: return "Speculative"
        }
    }

    /// Lower rank == stronger evidence.
    var strengthRank: Int {
        switch self {
        case .documentedFact: return 0
        case .interpretation: return 1
        case .speculative: return 2
        }
    }

    /// Ordered from strongest to weakest evidence.
    public static func < (lhs: EvidenceClass, rhs: EvidenceClass) -> Bool { lhs.strengthRank < rhs.strengthRank }

    /// The weaker of two classes: evidence can only be downgraded by combination.
    public static func weakest(_ a: EvidenceClass, _ b: EvidenceClass) -> EvidenceClass { max(a, b) }
}

/// Numeric confidence attached to a record (separate from evidence class: a documented fact
/// can still have a poorly known date or location).
public enum ConfidenceLevel: String, Codable, Sendable, CaseIterable, Comparable {
    case high, medium, low

    var rank: Int { self == .high ? 0 : self == .medium ? 1 : 2 }
    public static func < (lhs: ConfidenceLevel, rhs: ConfidenceLevel) -> Bool { lhs.rank < rhs.rank }

    public var displayName: String { rawValue.capitalized }
}

/// How well the record's coordinates are known.
public enum LocationPrecision: String, Codable, Sendable, CaseIterable {
    /// Verified against an authoritative coordinate source (e.g. Wikidata P625) within ~25 m.
    case verified
    /// Building-level position, believed accurate to roughly ±150 m but not yet verified.
    case approximate
    /// The record describes an area (settlement, district, complex); the point is its rough centre.
    case area
    /// A linear or very large feature (walls, roads); the point is only a representative location.
    case representative
    /// The site is known to have existed nearby but its position is disputed or lost.
    case uncertain

    /// Radius, in metres, of the uncertainty circle drawn on the map.
    public var uncertaintyRadiusMeters: Double {
        switch self {
        case .verified: return 0
        case .approximate: return 150
        case .area: return 400
        case .representative: return 600
        case .uncertain: return 1_000
        }
    }

    public var showsUncertaintyIndicator: Bool { self != .verified }

    public var explanation: String {
        switch self {
        case .verified: return "Position verified against an authoritative coordinate source."
        case .approximate: return "Approximate position (about ±150 m); not yet verified against an authoritative source."
        case .area: return "This record describes an area. The marker shows its approximate centre."
        case .representative: return "A linear or extensive feature. The marker is a representative point, not its full course."
        case .uncertain: return "The exact location is uncertain or disputed. The circle shows the likely vicinity."
        }
    }
}
