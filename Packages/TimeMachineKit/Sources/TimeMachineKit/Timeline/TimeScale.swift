import Foundation

/// Maps a 0…1 slider position to an astronomical year on a non-linear scale.
///
/// 5,000 years on a phone-width slider would make the last 500 years — where most data lives —
/// a few pixels wide. The scale is piecewise linear between anchor years whose slider positions
/// are chosen by hand, so recent centuries get more room while deep time stays reachable.
public struct TimeScale: Sendable {
    public struct Anchor: Sendable, Hashable {
        public let position: Double   // 0…1
        public let year: Int          // astronomical
    }

    public let anchors: [Anchor]

    public init(anchors: [Anchor]) {
        precondition(anchors.count >= 2, "A time scale needs at least two anchors")
        let sorted = anchors.sorted { $0.position < $1.position }
        for (a, b) in zip(sorted, sorted.dropFirst()) {
            precondition(a.year < b.year, "Anchor years must increase with position")
        }
        self.anchors = sorted
    }

    /// Global explorer scale: c. 3000 BCE to the present.
    public static func global(presentYear: Int = HistoricalNow.year) -> TimeScale {
        TimeScale(anchors: [
            Anchor(position: 0.00, year: -2999),   // 3000 BCE
            Anchor(position: 0.20, year: -999),    // 1000 BCE
            Anchor(position: 0.35, year: 1),       // 1 CE
            Anchor(position: 0.55, year: 1000),
            Anchor(position: 0.80, year: 1800),
            Anchor(position: 0.92, year: 1950),
            Anchor(position: 1.00, year: presentYear),
        ])
    }

    public var minYear: Int { anchors.first!.year }
    public var maxYear: Int { anchors.last!.year }

    public func year(at position: Double) -> Int {
        let p = min(1, max(0, position))
        guard let upperIndex = anchors.firstIndex(where: { $0.position >= p }) else { return maxYear }
        if upperIndex == 0 { return anchors[0].year }
        let lo = anchors[upperIndex - 1], hi = anchors[upperIndex]
        let t = (p - lo.position) / (hi.position - lo.position)
        return Int((Double(lo.year) + t * Double(hi.year - lo.year)).rounded())
    }

    public func position(for year: Int) -> Double {
        let y = min(maxYear, max(minYear, year))
        guard let upperIndex = anchors.firstIndex(where: { $0.year >= y }) else { return 1 }
        if upperIndex == 0 { return anchors[0].position }
        let lo = anchors[upperIndex - 1], hi = anchors[upperIndex]
        let t = Double(y - lo.year) / Double(hi.year - lo.year)
        return lo.position + t * (hi.position - lo.position)
    }

    /// Rounds a raw slider year to a "nice" step for its region of the scale, so the label doesn't
    /// flicker through every single year in deep time.
    public func snapped(_ year: Int) -> Int {
        let step: Int
        switch year {
        case ..<(-999): step = 50
        case ..<1: step = 25
        case ..<1000: step = 10
        case ..<1800: step = 5
        default: step = 1
        }
        let snapped = Int((Double(year) / Double(step)).rounded()) * step
        return min(maxYear, max(minYear, snapped))
    }
}

/// The quick-jump stops on the city time slider (from the product specification).
public enum TimeStops {
    public static func cityStops(presentYear: Int = HistoricalNow.year) -> [Int] {
        // 1000 BCE is astronomical -999.
        [-999, 1, 800, 1000, 1200, 1400, 1500, 1600, 1700, 1800, 1900, 1950, 2000, presentYear]
    }

    /// Nearest stop to a year (ties resolve to the earlier stop).
    public static func nearest(to year: Int, in stops: [Int]) -> Int? {
        stops.min { abs($0 - year) < abs($1 - year) || (abs($0 - year) == abs($1 - year) && $0 < $1) }
    }
}
