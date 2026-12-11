import Foundation

/// Converts astronomical years to the forms shown to people.
public enum HistoricalYearFormatter {
    public enum Style: Sendable {
        /// "44 BCE", "1218" (CE suffix only when ambiguous, i.e. below 1000).
        case standard
        /// Always shows the era: "44 BCE", "1218 CE".
        case explicit
    }

    /// Display string for a bare astronomical year.
    public static func string(forAstronomicalYear year: Int, style: Style = .standard) -> String {
        if year >= 1 {
            switch style {
            case .standard: return year < 1000 ? "\(year) CE" : "\(year)"
            case .explicit: return "\(year) CE"
            }
        }
        return "\(1 - year) BCE"
    }

    /// Display string honouring precision and approximation: "c. 1100", "4th century", "1850s".
    public static func string(_ date: HistoricalDate, style: Style = .standard) -> String {
        switch date.precision {
        case .century:
            return ordinalSpan(date, unit: 100, noun: "century")
        case .millennium:
            return ordinalSpan(date, unit: 1000, noun: "millennium")
        case .decade where date.era == .ce:
            let decade = (date.astronomicalYear / 10) * 10
            return (date.isApproximate ? "c. " : "") + "\(decade)s"
        default:
            let base = string(forAstronomicalYear: date.astronomicalYear, style: style)
            return date.isApproximate ? "c. \(base)" : base
        }
    }

    /// "1100 – 1220", "c. 70 – 80 CE", "4th century – present".
    public static func string(_ range: HistoricalDateRange) -> String {
        let start = string(range.start)
        guard let end = range.end else { return "\(start) – present" }
        return "\(start) – \(string(end))"
    }

    /// Round-trippable representation used when encoding seed/cache data.
    public static func machineString(_ date: HistoricalDate) -> String {
        switch date.precision {
        case .century, .millennium:
            return string(date)
        case .decade where date.era == .ce:
            return string(date)
        default:
            let core = date.era == .ce ? "\(date.astronomicalYear)" : "\(date.conventionalYear) BCE"
            return date.isApproximate ? "c. \(core)" : core
        }
    }

    public static func ordinal(_ n: Int) -> String {
        let tens = (n / 10) % 10
        let suffix: String
        if tens == 1 { suffix = "th" } else {
            switch n % 10 {
            case 1: suffix = "st"
            case 2: suffix = "nd"
            case 3: suffix = "rd"
            default: suffix = "th"
            }
        }
        return "\(n)\(suffix)"
    }

    private static func ordinalSpan(_ date: HistoricalDate, unit: Int, noun: String) -> String {
        let y = date.conventionalYear
        let n = (y - 1) / unit + 1
        let era = date.era == .bce ? " BCE" : ""
        return "\(ordinal(n)) \(noun)\(era)"
    }
}
