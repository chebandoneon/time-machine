import Foundation

/// A span of history. `end == nil` means "continues to the present".
public struct HistoricalDateRange: Hashable, Codable, Sendable {
    public let start: HistoricalDate
    public let end: HistoricalDate?

    public init(start: HistoricalDate, end: HistoricalDate? = nil) {
        if let end, end < start {
            // Normalise accidental inversions rather than produce an empty range.
            self.start = end
            self.end = start
        } else {
            self.start = start
            self.end = end
        }
    }

    public init(_ start: String, _ end: String? = nil) {
        guard let s = HistoricalDateParser.parse(start) else {
            preconditionFailure("Invalid start date literal: \(start)")
        }
        let e = end.flatMap { $0.lowercased() == "present" ? nil : HistoricalDateParser.parse($0) }
        self.init(start: s, end: e)
    }

    public var isOngoing: Bool { end == nil }

    /// Effective last year: the present for open-ended ranges.
    public var endYear: Int { end?.astronomicalYear ?? HistoricalNow.year }

    /// Certain membership: the year falls inside the range ignoring uncertainty.
    public func contains(year: Int) -> Bool {
        year >= start.astronomicalYear && year <= endYear
    }

    /// Possible membership once date uncertainty is taken into account.
    public func possiblyContains(year: Int) -> Bool {
        let lower = start.earliestPossibleYear
        let upper = end?.latestPossibleYear ?? HistoricalNow.year
        return year >= lower && year <= upper
    }

    /// Membership that holds whichever way the uncertain endpoints resolve.
    public func definitelyContains(year: Int) -> Bool {
        let lower = start.latestPossibleYear
        let upper = end?.earliestPossibleYear ?? HistoricalNow.year
        return year >= lower && year <= upper
    }

    public func overlaps(_ other: HistoricalDateRange) -> Bool {
        start.astronomicalYear <= other.endYear && other.start.astronomicalYear <= endYear
    }

    public var durationYears: Int { endYear - start.astronomicalYear }

    // Codable as { "start": "...", "end": "..." | null } with "present" accepted for end.
    private enum CodingKeys: String, CodingKey { case start, end }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let start = try c.decode(HistoricalDate.self, forKey: .start)
        var end: HistoricalDate? = nil
        if let raw = try? c.decodeIfPresent(String.self, forKey: .end), raw.lowercased() == "present" {
            end = nil
        } else {
            end = try c.decodeIfPresent(HistoricalDate.self, forKey: .end)
        }
        self.init(start: start, end: end)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(start, forKey: .start)
        if let end { try c.encode(end, forKey: .end) } else { try c.encode("present", forKey: .end) }
    }
}
