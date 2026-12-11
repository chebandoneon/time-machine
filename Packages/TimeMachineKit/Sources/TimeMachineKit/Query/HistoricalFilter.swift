import Foundation

/// What we can say about a record in a given year, given date uncertainty.
public enum TemporalStatus: String, Sendable, Hashable {
    /// The year is inside the range whichever way uncertain endpoints resolve.
    case present
    /// The year is near an uncertain start/end: it may or may not have existed yet/still.
    case uncertain
    case notYetExisting = "not_yet"
    case gone

    public var isVisibleOnMap: Bool { self == .present || self == .uncertain }
}

public enum TemporalClassifier {
    public static func status(of range: HistoricalDateRange, inYear year: Int) -> TemporalStatus {
        if range.definitelyContains(year: year) { return .present }
        if range.possiblyContains(year: year) { return .uncertain }
        return year < range.start.astronomicalYear ? .notYetExisting : .gone
    }

    /// The phase active in a year, preferring the most recently started one when phases overlap.
    public static func activePhase(of place: HistoricalPlace, inYear year: Int) -> PlacePhase? {
        place.phases
            .filter { $0.range.contains(year: year) }
            .max { $0.range.start < $1.range.start }
    }
}

/// User-selected filters for the map and lists.
public struct HistoricalFilter: Sendable, Hashable {
    /// `nil` = ignore time (show everything).
    public var year: Int?
    /// Empty set = all categories.
    public var categories: Set<PlaceCategory>
    /// Hide records weaker than this evidence class.
    public var weakestEvidence: EvidenceClass
    public var includeUncertainDates: Bool
    public var cityId: String?
    public var onlyLost: Bool

    public init(year: Int? = nil, categories: Set<PlaceCategory> = [], weakestEvidence: EvidenceClass = .speculative,
                includeUncertainDates: Bool = true, cityId: String? = nil, onlyLost: Bool = false) {
        self.year = year; self.categories = categories; self.weakestEvidence = weakestEvidence
        self.includeUncertainDates = includeUncertainDates; self.cityId = cityId; self.onlyLost = onlyLost
    }

    public static let everything = HistoricalFilter()

    public func matches(_ place: HistoricalPlace) -> Bool {
        if let cityId, place.cityId != cityId { return false }
        if onlyLost && !place.isLost { return false }
        if !categories.isEmpty && categories.isDisjoint(with: place.allCategories) { return false }
        if place.evidence > weakestEvidence { return false }
        if let year {
            let status = TemporalClassifier.status(of: place.existence, inYear: year)
            switch status {
            case .present: break
            case .uncertain: if !includeUncertainDates { return false }
            case .notYetExisting, .gone: return false
            }
        }
        return true
    }

    public func matches(_ event: HistoricalEvent, yearWindow: Int = 0) -> Bool {
        if let cityId, event.cityId != cityId { return false }
        if event.evidence > weakestEvidence { return false }
        if let year {
            let lower = event.date.start.earliestPossibleYear - yearWindow
            let upper = (event.date.end?.latestPossibleYear ?? event.date.start.latestPossibleYear) + yearWindow
            if year < lower || year > upper { return false }
        }
        return true
    }

    /// Number of active (non-default) constraints, for the filter badge.
    public var activeConstraintCount: Int {
        var n = 0
        if !categories.isEmpty { n += 1 }
        if weakestEvidence != .speculative { n += 1 }
        if !includeUncertainDates { n += 1 }
        if onlyLost { n += 1 }
        return n
    }
}

/// A place together with its status in the selected year — the unit the map renders.
public struct PlaceSnapshot: Hashable, Sendable, Identifiable {
    public let place: HistoricalPlace
    public let status: TemporalStatus
    public let activePhase: PlacePhase?
    public var id: String { place.id }

    /// "Ruin", "Under construction", etc. — derived from the active phase.
    public var stateLabel: String? { activePhase?.title }
}

public enum HistoricalQuery {
    public static func snapshots(of places: [HistoricalPlace], filter: HistoricalFilter) -> [PlaceSnapshot] {
        places.filter(filter.matches).map { place in
            guard let year = filter.year else {
                return PlaceSnapshot(place: place, status: .present, activePhase: nil)
            }
            return PlaceSnapshot(place: place,
                                 status: TemporalClassifier.status(of: place.existence, inYear: year),
                                 activePhase: TemporalClassifier.activePhase(of: place, inYear: year))
        }
    }

    /// Events within `radiusMeters` of a point (events without their own coordinate use their place's).
    public static func events(near point: GeoCoordinate, radiusMeters: Double, events: [HistoricalEvent],
                              places: [String: HistoricalPlace]) -> [(event: HistoricalEvent, distance: Double)] {
        events.compactMap { event in
            guard let coord = event.coordinate ?? event.placeId.flatMap({ places[$0]?.coordinate }) else { return nil }
            let d = GeoMath.distance(point, coord)
            return d <= radiusMeters ? (event, d) : nil
        }
        .sorted { $0.distance < $1.distance }
    }

    public static func places(near point: GeoCoordinate, radiusMeters: Double, in places: [HistoricalPlace]) -> [(place: HistoricalPlace, distance: Double)] {
        let box = GeoMath.boundingBox(center: point, radiusMeters: radiusMeters)
        return places.lazy
            .filter { box.contains($0.coordinate) }
            .map { ($0, GeoMath.distance(point, $0.coordinate)) }
            .filter { $0.1 <= radiusMeters }
            .sorted { $0.1 < $1.1 }
    }

    /// Compare a city between two years: what appeared, disappeared and persisted.
    public static func compare(places: [HistoricalPlace], from yearA: Int, to yearB: Int) -> PeriodComparison {
        let (early, late) = yearA <= yearB ? (yearA, yearB) : (yearB, yearA)
        func visible(_ p: HistoricalPlace, _ y: Int) -> Bool {
            TemporalClassifier.status(of: p.existence, inYear: y) == .present
        }
        var appeared: [HistoricalPlace] = [], disappeared: [HistoricalPlace] = [], persisted: [HistoricalPlace] = []
        var uncertain: [HistoricalPlace] = []
        for p in places {
            let sa = TemporalClassifier.status(of: p.existence, inYear: early)
            let sb = TemporalClassifier.status(of: p.existence, inYear: late)
            if sa == .uncertain || sb == .uncertain {
                if sa.isVisibleOnMap || sb.isVisibleOnMap { uncertain.append(p) }
                continue
            }
            switch (visible(p, early), visible(p, late)) {
            case (false, true): appeared.append(p)
            case (true, false): disappeared.append(p)
            case (true, true): persisted.append(p)
            case (false, false): break
            }
        }
        let byStart: (HistoricalPlace, HistoricalPlace) -> Bool = { $0.existence.start < $1.existence.start }
        return PeriodComparison(earlierYear: early, laterYear: late, appeared: appeared.sorted(by: byStart),
                                disappeared: disappeared.sorted(by: byStart), persisted: persisted.sorted(by: byStart),
                                uncertain: uncertain.sorted(by: byStart))
    }
}

public struct PeriodComparison: Sendable, Hashable {
    public let earlierYear: Int
    public let laterYear: Int
    public let appeared: [HistoricalPlace]
    public let disappeared: [HistoricalPlace]
    public let persisted: [HistoricalPlace]
    /// Places whose dates are too uncertain at one of the two years to classify honestly.
    public let uncertain: [HistoricalPlace]
}
