import Foundation

public struct SearchResult: Hashable, Sendable, Identifiable {
    public enum Kind: Hashable, Sendable {
        case city(City)
        case place(HistoricalPlace)
        case event(HistoricalEvent)
    }
    public let kind: Kind
    public let score: Int

    public var id: String {
        switch kind {
        case .city(let c): return "city:\(c.id)"
        case .place(let p): return "place:\(p.id)"
        case .event(let e): return "event:\(e.id)"
        }
    }

    public var title: String {
        switch kind {
        case .city(let c): return c.name
        case .place(let p): return p.name
        case .event(let e): return e.title
        }
    }
}

/// Diacritic- and case-insensitive local search across cities, places and events.
/// Handles historical names ("Byzantion", "Turicum", "Serdica") via alternate names.
public struct SearchIndex: Sendable {
    private struct Entry: Sendable {
        let kind: SearchResult.Kind
        let primary: String
        let secondary: [String]
        let body: String
    }
    private let entries: [Entry]

    public init(cities: [City], places: [HistoricalPlace], events: [HistoricalEvent]) {
        var e: [Entry] = []
        for c in cities {
            e.append(Entry(kind: .city(c), primary: Self.normalize(c.name),
                           secondary: c.historicalNames.map { Self.normalize($0.name) } + [Self.normalize(c.country)],
                           body: Self.normalize(c.summary)))
        }
        for p in places {
            e.append(Entry(kind: .place(p), primary: Self.normalize(p.name),
                           secondary: p.alternateNames.map(Self.normalize) + p.tags.map(Self.normalize),
                           body: Self.normalize(p.summary)))
        }
        for ev in events {
            e.append(Entry(kind: .event(ev), primary: Self.normalize(ev.title), secondary: [], body: Self.normalize(ev.summary)))
        }
        entries = e
    }

    public static func normalize(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .replacingOccurrences(of: "ß", with: "ss")
            .replacingOccurrences(of: "ı", with: "i") // Turkish dotless i (e.g. "Topkapı")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    public func search(_ query: String, limit: Int = 30) -> [SearchResult] {
        let q = Self.normalize(query)
        guard q.count >= 2 else { return [] }
        let tokens = q.split(separator: " ").map(String.init)
        var results: [SearchResult] = []
        for entry in entries {
            var score = 0
            if entry.primary == q { score = 100 }
            else if entry.primary.hasPrefix(q) { score = 80 }
            else if entry.secondary.contains(q) { score = 75 }
            else if entry.secondary.contains(where: { $0.hasPrefix(q) }) { score = 60 }
            else if entry.primary.contains(q) { score = 50 }
            else if tokens.allSatisfy({ t in entry.primary.contains(t) || entry.secondary.contains { $0.contains(t) } }) { score = 40 }
            else if tokens.allSatisfy({ entry.body.contains($0) }) { score = 15 }
            guard score > 0 else { continue }
            // Cities first among equals: "Rome" should surface the city before "Sack of Rome".
            if case .city = entry.kind { score += 5 }
            results.append(SearchResult(kind: entry.kind, score: score))
        }
        return Array(results.sorted { $0.score != $1.score ? $0.score > $1.score : $0.title < $1.title }.prefix(limit))
    }
}
