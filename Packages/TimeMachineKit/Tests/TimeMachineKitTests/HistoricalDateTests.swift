import XCTest
@testable import TimeMachineKit

final class HistoricalDateTests: XCTestCase {
    func testBCEConversionHasNoYearZero() {
        XCTAssertEqual(HistoricalDate(year: 1, era: .bce).astronomicalYear, 0)
        XCTAssertEqual(HistoricalDate(year: 44, era: .bce).astronomicalYear, -43)
        XCTAssertEqual(HistoricalDate(year: 1, era: .ce).astronomicalYear, 1)
        XCTAssertEqual(HistoricalDate(astronomicalYear: 0).conventionalYear, 1)
        XCTAssertEqual(HistoricalDate(astronomicalYear: 0).era, .bce)
        XCTAssertEqual(HistoricalDate(astronomicalYear: -43).conventionalYear, 44)
    }

    func testYearsBetweenAcrossEraBoundary() {
        // From 44 BCE to 14 CE is 57 years (not 58): there is no year 0.
        let caesar = HistoricalDate(year: 44, era: .bce)
        let augustus = HistoricalDate(year: 14, era: .ce)
        XCTAssertEqual(HistoricalDate.yearsBetween(caesar, augustus), 57)
        // 1 BCE → 1 CE is a single year.
        XCTAssertEqual(HistoricalDate.yearsBetween(HistoricalDate(year: 1, era: .bce), HistoricalDate(year: 1, era: .ce)), 1)
    }

    func testOrdering() {
        let dates = ["1453", "44 BCE", "c. 657 BCE", "330", "1 BCE", "1"].compactMap(HistoricalDateParser.parse)
        XCTAssertEqual(dates.sorted().map(\.astronomicalYear), [-656, -43, 0, 1, 330, 1453])
    }

    func testParserPlainAndEraForms() {
        XCTAssertEqual(HistoricalDateParser.parse("1218")?.astronomicalYear, 1218)
        XCTAssertEqual(HistoricalDateParser.parse("1218 CE")?.astronomicalYear, 1218)
        XCTAssertEqual(HistoricalDateParser.parse("AD 800")?.astronomicalYear, 800)
        XCTAssertEqual(HistoricalDateParser.parse("800 AD")?.astronomicalYear, 800)
        XCTAssertEqual(HistoricalDateParser.parse("44 BC")?.astronomicalYear, -43)
        XCTAssertEqual(HistoricalDateParser.parse("  44 bce ")?.astronomicalYear, -43)
        XCTAssertEqual(HistoricalDateParser.parse("-43")?.astronomicalYear, -43, "bare negatives are astronomical")
        XCTAssertEqual(HistoricalDateParser.parse("0")?.astronomicalYear, 0)
    }

    func testParserRejectsAmbiguousOrInvalid() {
        XCTAssertNil(HistoricalDateParser.parse(""))
        XCTAssertNil(HistoricalDateParser.parse("Middle Ages"))
        XCTAssertNil(HistoricalDateParser.parse("0 BCE"), "year 0 does not exist in BCE/CE numbering")
        XCTAssertNil(HistoricalDateParser.parse("-44 BCE"), "sign plus era is ambiguous")
        XCTAssertNil(HistoricalDateParser.parse("12x"))
        XCTAssertNil(HistoricalDateParser.parse("0th century"))
    }

    func testParserApproximation() {
        let d = HistoricalDateParser.parse("c. 1100")!
        XCTAssertEqual(d.astronomicalYear, 1100)
        XCTAssertTrue(d.isApproximate)
        XCTAssertEqual(d.toleranceYears, 25)
        XCTAssertEqual(HistoricalDateParser.parse("circa 657 BCE")?.astronomicalYear, -656)
        XCTAssertEqual(HistoricalDateParser.parse("~300")?.isApproximate, true)
    }

    func testParserCenturiesAndMillennia() {
        let c4 = HistoricalDateParser.parse("4th century")!
        XCTAssertEqual(c4.precision, .century)
        XCTAssertTrue((301...400).contains(c4.astronomicalYear))
        let c1bce = HistoricalDateParser.parse("1st century BCE")!
        XCTAssertTrue((-99...0).contains(c1bce.astronomicalYear), "1st century BCE spans 100–1 BCE")
        let c7bce = HistoricalDateParser.parse("7th century BCE")!
        XCTAssertTrue((-699 ... -600).contains(c7bce.astronomicalYear))
        let m1bce = HistoricalDateParser.parse("1st millennium BCE")!
        XCTAssertEqual(m1bce.precision, .millennium)
        XCTAssertTrue((-999...0).contains(m1bce.astronomicalYear))
        let late15 = HistoricalDateParser.parse("late 15th century")!
        XCTAssertTrue((1467...1500).contains(late15.astronomicalYear))
        let early4 = HistoricalDateParser.parse("early 4th century")!
        XCTAssertTrue((301...334).contains(early4.astronomicalYear))
        XCTAssertEqual(HistoricalDateParser.parse("1850s")?.precision, .decade)
        XCTAssertEqual(HistoricalDateParser.parse("1850s")?.astronomicalYear, 1855)
    }

    func testFormatter() {
        XCTAssertEqual(HistoricalYearFormatter.string(forAstronomicalYear: -43), "44 BCE")
        XCTAssertEqual(HistoricalYearFormatter.string(forAstronomicalYear: 0), "1 BCE")
        XCTAssertEqual(HistoricalYearFormatter.string(forAstronomicalYear: 330), "330 CE")
        XCTAssertEqual(HistoricalYearFormatter.string(forAstronomicalYear: 1453), "1453")
        XCTAssertEqual(HistoricalYearFormatter.string(forAstronomicalYear: 1453, style: .explicit), "1453 CE")
        XCTAssertEqual(HistoricalYearFormatter.string(HistoricalDateParser.parse("c. 1100")!), "c. 1100")
        XCTAssertEqual(HistoricalYearFormatter.string(HistoricalDateParser.parse("4th century")!), "4th century")
        XCTAssertEqual(HistoricalYearFormatter.string(HistoricalDateParser.parse("1st century BCE")!), "1st century BCE")
        XCTAssertEqual(HistoricalYearFormatter.string(HistoricalDateParser.parse("21st century")!), "21st century")
        XCTAssertEqual(HistoricalYearFormatter.ordinal(11), "11th")
        XCTAssertEqual(HistoricalYearFormatter.ordinal(12), "12th")
        XCTAssertEqual(HistoricalYearFormatter.ordinal(22), "22nd")
        XCTAssertEqual(HistoricalYearFormatter.string(HistoricalDateRange("1100", nil)), "1100 – present")
    }

    func testCodableRoundTrip() throws {
        for literal in ["44 BCE", "c. 657 BCE", "1218", "4th century", "1st century BCE", "c. 1100", "1850s", "1 BCE"] {
            let date = HistoricalDateParser.parse(literal)!
            let data = try JSONEncoder().encode(date)
            let back = try JSONDecoder().decode(HistoricalDate.self, from: data)
            XCTAssertEqual(back, date, "round trip failed for \(literal)")
        }
        // Integers decode as astronomical years.
        XCTAssertEqual(try JSONDecoder().decode(HistoricalDate.self, from: Data("-43".utf8)).conventionalYear, 44)
    }

    func testRangeMembershipWithUncertainty() {
        let exact = HistoricalDateRange("532", "537")
        XCTAssertTrue(exact.contains(year: 535))
        XCTAssertFalse(exact.contains(year: 531))
        XCTAssertTrue(exact.definitelyContains(year: 532))

        let fuzzy = HistoricalDateRange("c. 1100", nil)
        XCTAssertTrue(fuzzy.possiblyContains(year: 1080))
        XCTAssertFalse(fuzzy.definitelyContains(year: 1080))
        XCTAssertTrue(fuzzy.definitelyContains(year: 1200))
        XCTAssertTrue(fuzzy.isOngoing)

        let inverted = HistoricalDateRange(start: HistoricalDate(astronomicalYear: 10), end: HistoricalDate(astronomicalYear: 5))
        XCTAssertEqual(inverted.start.astronomicalYear, 5)
    }

    func testRangeDecodesPresent() throws {
        let json = #"{"start": "c. 72", "end": "present"}"#
        let r = try JSONDecoder().decode(HistoricalDateRange.self, from: Data(json.utf8))
        XCTAssertNil(r.end)
        let json2 = #"{"start": "212", "end": "537"}"#
        XCTAssertEqual(try JSONDecoder().decode(HistoricalDateRange.self, from: Data(json2.utf8)).end?.astronomicalYear, 537)
    }
}
