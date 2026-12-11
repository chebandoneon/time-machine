import Foundation

/// A visit to a place or city, recorded for the "Recently explored" list.
public struct ExplorationVisit: Hashable, Codable, Sendable {
    public enum Kind: String, Codable, Sendable { case place, city, event }
    public let kind: Kind
    public let id: String
    public let title: String
    public let year: Int?
    public let visitedAt: Date

    public init(kind: Kind, id: String, title: String, year: Int?, visitedAt: Date) {
        self.kind = kind; self.id = id; self.title = title; self.year = year; self.visitedAt = visitedAt
    }
}

public enum ExplorationHistory {
    /// Most recent first, one entry per (kind, id), capped. Pure so it is testable without SwiftData.
    public static func recents(from visits: [ExplorationVisit], limit: Int = 30) -> [ExplorationVisit] {
        var seen = Set<String>()
        var out: [ExplorationVisit] = []
        for v in visits.sorted(by: { $0.visitedAt > $1.visitedAt }) where seen.insert("\(v.kind.rawValue):\(v.id)").inserted {
            out.append(v)
            if out.count == limit { break }
        }
        return out
    }

    /// Visits older than the retention window, for the privacy setting "keep history for N days".
    public static func expired(_ visits: [ExplorationVisit], retentionDays: Int, now: Date = Date()) -> [ExplorationVisit] {
        guard retentionDays > 0 else { return [] }
        let cutoff = now.addingTimeInterval(-Double(retentionDays) * 86_400)
        return visits.filter { $0.visitedAt < cutoff }
    }

    /// Counts visited places per civilisation-relevant category, for "favourite civilisations" style stats.
    public static func categoryCounts(visits: [ExplorationVisit], places: [String: HistoricalPlace]) -> [(PlaceCategory, Int)] {
        var counts: [PlaceCategory: Int] = [:]
        for v in visits where v.kind == .place { if let p = places[v.id] { counts[p.category, default: 0] += 1 } }
        return counts.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key.rawValue < $1.key.rawValue }
    }
}
