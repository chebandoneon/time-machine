import Foundation

/// The full historical dataset, as bundled in the app or cached from the backend.
public struct HistoricalDataset: Codable, Sendable {
    public struct Metadata: Codable, Sendable {
        public let datasetVersion: String
        public let provenance: DataProvenance
        public let description: String
        public let curationNotes: [String]
    }

    public let metadata: Metadata
    public let cities: [City]
    public let places: [HistoricalPlace]
    public let events: [HistoricalEvent]
    public let periods: [HistoricalPeriod]
    public let civilizations: [Civilization]
    public let collections: [EditorialCollection]

    public init(metadata: Metadata, cities: [City], places: [HistoricalPlace], events: [HistoricalEvent],
                periods: [HistoricalPeriod], civilizations: [Civilization], collections: [EditorialCollection]) {
        self.metadata = metadata; self.cities = cities; self.places = places; self.events = events
        self.periods = periods; self.civilizations = civilizations; self.collections = collections
    }

    /// Merges several dataset files (one per city plus a global file).
    public static func merged(_ parts: [HistoricalDataset]) -> HistoricalDataset {
        guard let first = parts.first else {
            return HistoricalDataset(metadata: .init(datasetVersion: "empty", provenance: .curatedSeed, description: "", curationNotes: []),
                                     cities: [], places: [], events: [], periods: [], civilizations: [], collections: [])
        }
        return HistoricalDataset(
            metadata: first.metadata,
            cities: parts.flatMap(\.cities), places: parts.flatMap(\.places), events: parts.flatMap(\.events),
            periods: parts.flatMap(\.periods), civilizations: parts.flatMap(\.civilizations),
            collections: parts.flatMap(\.collections))
    }

    public static func decode(from data: Data) throws -> HistoricalDataset {
        try JSONDecoder().decode(HistoricalDataset.self, from: data)
    }
}

/// Structural and integrity checks run in unit tests and at app start (debug builds).
public enum DatasetValidator {
    public struct Issue: Hashable, Sendable, CustomStringConvertible {
        public let recordId: String
        public let message: String
        public var description: String { "\(recordId): \(message)" }
    }

    public static func validate(_ d: HistoricalDataset) -> [Issue] {
        var issues: [Issue] = []
        func check(_ cond: Bool, _ id: String, _ msg: String) { if !cond { issues.append(Issue(recordId: id, message: msg)) } }

        let cityIds = Set(d.cities.map(\.id))
        let placeIds = Set(d.places.map(\.id))
        let eventIds = Set(d.events.map(\.id))
        let civIds = Set(d.civilizations.map(\.id))

        for (ids, label) in [(d.cities.map(\.id), "city"), (d.places.map(\.id), "place"), (d.events.map(\.id), "event"),
                             (d.civilizations.map(\.id), "civilization"), (d.collections.map(\.id), "collection")] {
            let dupes = Dictionary(grouping: ids, by: { $0 }).filter { $1.count > 1 }.keys
            for dupe in dupes { issues.append(Issue(recordId: dupe, message: "duplicate \(label) id")) }
        }

        for c in d.cities {
            check(c.coordinate.isValid, c.id, "invalid coordinate")
            check(!c.sources.isEmpty, c.id, "city has no sources")
            for pc in c.politicalControl {
                if let civ = pc.civilizationId { check(civIds.contains(civ), c.id, "unknown civilization \(civ)") }
            }
        }
        for p in d.places {
            check(p.coordinate.isValid, p.id, "invalid coordinate")
            check(!p.sources.isEmpty, p.id, "place has no sources")
            check(!p.summary.isEmpty, p.id, "empty summary")
            if let city = p.cityId { check(cityIds.contains(city), p.id, "unknown city \(city)") }
            check(p.sources.allSatisfy { $0.url != nil }, p.id, "a source has no URL")
            check(p.locationPrecision != .verified || p.sources.contains { $0.verification == .verified },
                  p.id, "location marked verified without a verified source")
            for phase in p.phases {
                check(phase.range.start.astronomicalYear >= p.existence.start.earliestPossibleYear,
                      p.id, "phase '\(phase.title)' starts before the place exists")
            }
            // A legend or tradition must never be the place's documented basis.
            if p.tags.contains("legend") { check(p.evidence != .documentedFact, p.id, "legend tagged as documented fact") }
        }
        for e in d.events {
            check(!e.sources.isEmpty, e.id, "event has no sources")
            check(e.coordinate != nil || e.placeId != nil, e.id, "event has no location")
            if let pid = e.placeId { check(placeIds.contains(pid), e.id, "unknown place \(pid)") }
            if let city = e.cityId { check(cityIds.contains(city), e.id, "unknown city \(city)") }
            if let c = e.coordinate { check(c.isValid, e.id, "invalid coordinate") }
        }
        for civ in d.civilizations {
            check(!civ.sources.isEmpty, civ.id, "civilization has no sources")
            if let cap = civ.capital { check(cap.isValid, civ.id, "invalid capital coordinate") }
        }
        for col in d.collections {
            check(!col.items.isEmpty, col.id, "empty collection")
            for item in col.items {
                let exists = item.kind == .place ? placeIds.contains(item.id) : eventIds.contains(item.id)
                check(exists, col.id, "collection references missing \(item.kind.rawValue) \(item.id)")
            }
        }
        return issues
    }
}
