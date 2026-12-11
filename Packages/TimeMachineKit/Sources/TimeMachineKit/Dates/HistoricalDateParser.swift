import Foundation

/// Parses curator-friendly date strings into `HistoricalDate`.
///
/// Supported grammar (case-insensitive, surrounding whitespace ignored):
/// - `1218`, `1218 CE`, `1218 AD`, `AD 1218`
/// - `44 BCE`, `44 BC`, `-43` (a bare negative is an *astronomical* year)
/// - `c. 1100`, `ca. 1100`, `circa 1100`, `~1100`
/// - `1850s` (decade), `4th century`, `4th century BCE`, `1st millennium BCE`
/// - `early 4th century` / `mid 4th century` / `late 4th century` (thirds of a century)
///
/// Centuries resolve to their midpoint with `.century` precision: "4th century" → 350.
/// Returns `nil` for anything it does not understand: callers must treat that as an
/// error rather than guess.
public enum HistoricalDateParser {
    public static func parse(_ raw: String) -> HistoricalDate? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !s.isEmpty else { return nil }

        // Approximation markers.
        var approximate = false
        for prefix in ["circa ", "ca. ", "ca ", "c. ", "c.", "~"] where s.hasPrefix(prefix) {
            approximate = true
            s = String(s.dropFirst(prefix.count)).trimmingCharacters(in: .whitespaces)
            break
        }

        // Era markers.
        var era: HistoricalDate.Era? = nil
        for suffix in [" bce", " bc", "bce", "bc"] where s.hasSuffix(suffix) {
            era = .bce
            s = String(s.dropLast(suffix.count)).trimmingCharacters(in: .whitespaces)
            break
        }
        if era == nil {
            for suffix in [" ce", " ad"] where s.hasSuffix(suffix) {
                era = .ce
                s = String(s.dropLast(suffix.count)).trimmingCharacters(in: .whitespaces)
                break
            }
        }
        if era == nil, s.hasPrefix("ad ") {
            era = .ce
            s = String(s.dropFirst(3)).trimmingCharacters(in: .whitespaces)
        }

        // Centuries / millennia, optionally qualified.
        if let date = parseOrdinalSpan(s, era: era ?? .ce, approximate: approximate) {
            return date
        }

        // Decades: "1850s".
        if s.hasSuffix("s"), let decade = Int(s.dropLast()), decade > 0, decade % 10 == 0, era != .bce {
            return HistoricalDate(astronomicalYear: decade + 5, precision: .decade, isApproximate: approximate)
        }

        // Plain integers.
        guard let value = Int(s) else { return nil }
        if value < 0 {
            // A bare negative number is astronomical; mixing it with an era marker is ambiguous.
            guard era == nil else { return nil }
            return HistoricalDate(astronomicalYear: value, isApproximate: approximate)
        }
        if value == 0 {
            // Year 0 only exists astronomically; reject it when written with an era.
            guard era == nil else { return nil }
            return HistoricalDate(astronomicalYear: 0, isApproximate: approximate)
        }
        return HistoricalDate(year: value, era: era ?? .ce, isApproximate: approximate)
    }

    private static func parseOrdinalSpan(_ s: String, era: HistoricalDate.Era, approximate: Bool) -> HistoricalDate? {
        var text = s
        var third: Int? = nil // 0 early, 1 mid, 2 late
        for (word, index) in [("early ", 0), ("mid ", 1), ("mid-", 1), ("late ", 2)] where text.hasPrefix(word) {
            third = index
            text = String(text.dropFirst(word.count))
            break
        }

        let unitYears: Int
        let precision: HistoricalDate.Precision
        if text.hasSuffix(" century") {
            unitYears = 100; precision = .century
            text = String(text.dropLast(" century".count))
        } else if text.hasSuffix(" millennium") {
            unitYears = 1000; precision = .millennium
            text = String(text.dropLast(" millennium".count))
        } else {
            return nil
        }

        let digits = text.prefix { $0.isNumber }
        let suffix = text.dropFirst(digits.count)
        guard let n = Int(digits), n > 0, ["st", "nd", "rd", "th"].contains(String(suffix)) else { return nil }

        // Conventional span of the Nth unit: CE: (n-1)*u+1 ... n*u ; BCE: n*u ... (n-1)*u+1
        let firstYear: Int, lastYear: Int // conventional years, in chronological order
        if era == .ce {
            firstYear = (n - 1) * unitYears + 1
            lastYear = n * unitYears
        } else {
            firstYear = n * unitYears
            lastYear = (n - 1) * unitYears + 1
        }
        let startAstro = era == .ce ? firstYear : 1 - firstYear
        let endAstro = era == .ce ? lastYear : 1 - lastYear

        if let third {
            // Thirds of a century; precision stays .century but narrower than the whole span.
            let span = endAstro - startAstro + 1
            let mid = startAstro + span * (2 * third + 1) / 6
            return HistoricalDate(astronomicalYear: mid, precision: unitYears == 100 ? .decade : .century, isApproximate: true)
        }
        let mid = startAstro + (endAstro - startAstro + 1) / 2
        return HistoricalDate(astronomicalYear: mid, precision: precision, isApproximate: approximate)
    }
}
