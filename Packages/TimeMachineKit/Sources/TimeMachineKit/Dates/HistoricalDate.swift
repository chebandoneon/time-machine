import Foundation

/// A point in history, stored as an **astronomical year number**.
///
/// Historians count `… 2 BCE, 1 BCE, 1 CE, 2 CE …` with no year zero, which makes
/// arithmetic error-prone. Internally we use astronomical numbering (ISO 8601 style):
///
/// | Historical | Astronomical |
/// |-----------:|-------------:|
/// |   44 BCE   |     -43      |
/// |    1 BCE   |       0      |
/// |    1 CE    |       1      |
/// | 2026 CE    |    2026      |
///
/// so `b - a` is always the true number of years between two dates. Conversion to the
/// historical form happens only at the presentation edge (`HistoricalYearFormatter`)
/// and in the parser. The database stores the same astronomical integer.
public struct HistoricalDate: Hashable, Comparable, Codable, Sendable {
    /// How precisely the year is known. Drives the uncertainty window used by filters.
    public enum Precision: String, Codable, Sendable, CaseIterable, Comparable {
        case year, decade, century, millennium

        /// Half-width, in years, of the window within which the true date probably lies.
        public var toleranceYears: Int {
            switch self {
            case .year: return 0
            case .decade: return 5
            case .century: return 50
            case .millennium: return 500
            }
        }

        private var rank: Int {
            switch self {
            case .year: return 0
            case .decade: return 1
            case .century: return 2
            case .millennium: return 3
            }
        }
        public static func < (lhs: Precision, rhs: Precision) -> Bool { lhs.rank < rhs.rank }
    }

    /// Astronomical year (year 0 == 1 BCE).
    public let astronomicalYear: Int
    public let precision: Precision
    /// True for "c."/"circa" dates. An approximate year has at least a ±25 year tolerance.
    public let isApproximate: Bool

    public init(astronomicalYear: Int, precision: Precision = .year, isApproximate: Bool = false) {
        self.astronomicalYear = astronomicalYear
        self.precision = precision
        self.isApproximate = isApproximate
    }

    /// Creates a date from a conventional year. Use negative-free input with `era`.
    /// `HistoricalDate(year: 44, era: .bce)` == astronomical -43.
    public init(year: Int, era: Era, precision: Precision = .year, isApproximate: Bool = false) {
        precondition(year > 0, "Conventional years start at 1; there is no year 0 in BCE/CE numbering")
        let astro = era == .ce ? year : 1 - year
        self.init(astronomicalYear: astro, precision: precision, isApproximate: isApproximate)
    }

    public enum Era: String, Codable, Sendable { case bce, ce }

    public var era: Era { astronomicalYear >= 1 ? .ce : .bce }

    /// The year as written by historians (always positive), paired with `era`.
    public var conventionalYear: Int { astronomicalYear >= 1 ? astronomicalYear : 1 - astronomicalYear }

    /// Years either side of `astronomicalYear` within which the real date may fall.
    public var toleranceYears: Int {
        max(precision.toleranceYears, isApproximate ? 25 : 0)
    }

    public var earliestPossibleYear: Int { astronomicalYear - toleranceYears }
    public var latestPossibleYear: Int { astronomicalYear + toleranceYears }

    public var isExact: Bool { precision == .year && !isApproximate }

    public static func < (lhs: HistoricalDate, rhs: HistoricalDate) -> Bool {
        lhs.astronomicalYear < rhs.astronomicalYear
    }

    /// The real number of years between two dates (handles the missing year 0).
    public static func yearsBetween(_ a: HistoricalDate, _ b: HistoricalDate) -> Int {
        b.astronomicalYear - a.astronomicalYear
    }

    /// Codable as the human-readable string grammar understood by `HistoricalDateParser`
    /// (e.g. `"c. 1100"`, `"44 BCE"`, `"4th century"`), so seed files stay curator-friendly.
    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if let int = try? container.decode(Int.self) {
            self.init(astronomicalYear: int)
            return
        }
        let string = try container.decode(String.self)
        guard let parsed = HistoricalDateParser.parse(string) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unparseable historical date: \(string)")
        }
        self = parsed
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(HistoricalYearFormatter.machineString(self))
    }
}

/// Today, as the upper bound of the timeline. Computed, never hard-coded.
public enum HistoricalNow {
    public static var year: Int {
        Calendar(identifier: .gregorian).component(.year, from: Date())
    }
    public static var date: HistoricalDate { HistoricalDate(astronomicalYear: year) }
}
