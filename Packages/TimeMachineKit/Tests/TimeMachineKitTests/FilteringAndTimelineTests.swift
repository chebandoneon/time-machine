import XCTest
@testable import TimeMachineKit

final class FilteringAndTimelineTests: XCTestCase {
    private func place(_ id: String, _ start: String, _ end: String?, category: PlaceCategory = .historicalBuilding,
                       evidence: EvidenceClass = .documentedFact, city: String = "x", lost: Bool = false,
                       coord: GeoCoordinate = .init(latitude: 47.37, longitude: 8.54)) -> HistoricalPlace {
        HistoricalPlace(id: id, name: id, cityId: city, category: category, coordinate: coord, locationPrecision: .approximate,
                        existence: HistoricalDateRange(start, end), summary: "s", significance: "s",
                        phases: [], evidence: evidence, confidence: .high,
                        sources: [HistoricalSource(name: "n", url: URL(string: "https://example.org"), type: .academic)], isLost: lost)
    }

    func testTemporalStatus() {
        let r = HistoricalDateRange("1479", "1484")
        XCTAssertEqual(TemporalClassifier.status(of: r, inYear: 1400), .notYetExisting)
        XCTAssertEqual(TemporalClassifier.status(of: r, inYear: 1480), .present)
        XCTAssertEqual(TemporalClassifier.status(of: r, inYear: 1500), .gone)
        let fuzzy = HistoricalDateRange("c. 1100", nil)
        XCTAssertEqual(TemporalClassifier.status(of: fuzzy, inYear: 1090), .uncertain)
        XCTAssertEqual(TemporalClassifier.status(of: fuzzy, inYear: 1000), .notYetExisting)
        let century = HistoricalDateRange("4th century", nil)
        XCTAssertEqual(TemporalClassifier.status(of: century, inYear: 320), .uncertain)
        XCTAssertEqual(TemporalClassifier.status(of: century, inYear: 500), .present)
    }

    func testFilterByYearCategoryEvidenceAndCity() {
        let colosseum = place("colosseum", "c. 72", nil, category: .romanEmpire)
        let church = place("church", "1100", nil, category: .religiousMonument, evidence: .interpretation)
        let lost = place("lost", "c. 320", "1506", category: .lostCity, lost: true)
        let other = place("other", "1000", nil, city: "y")
        let all = [colosseum, church, lost, other]

        XCTAssertEqual(all.filter(HistoricalFilter(year: 1000).matches).map(\.id).sorted(), ["colosseum", "lost", "other"])
        XCTAssertEqual(all.filter(HistoricalFilter(year: 2026).matches).map(\.id).sorted(), ["church", "colosseum", "other"])
        XCTAssertEqual(all.filter(HistoricalFilter(categories: [.religiousMonument]).matches).map(\.id), ["church"])
        XCTAssertEqual(all.filter(HistoricalFilter(weakestEvidence: .documentedFact).matches).map(\.id).sorted(), ["colosseum", "lost", "other"])
        XCTAssertEqual(all.filter(HistoricalFilter(cityId: "y").matches).map(\.id), ["other"])
        XCTAssertEqual(all.filter(HistoricalFilter(onlyLost: true).matches).map(\.id), ["lost"])
        // Uncertain dates can be excluded.
        XCTAssertTrue(HistoricalFilter(year: 60).matches(colosseum))
        XCTAssertFalse(HistoricalFilter(year: 60, includeUncertainDates: false).matches(colosseum))
    }

    func testSecondaryCategoryMatches() {
        let p = HistoricalPlace(id: "p", name: "p", cityId: nil, category: .religiousMonument, secondaryCategories: [.historicalBuilding],
                                coordinate: .init(latitude: 0, longitude: 0), locationPrecision: .area,
                                existence: HistoricalDateRange("1500", nil), summary: "s", significance: "s",
                                evidence: .documentedFact, confidence: .high, sources: [])
        XCTAssertTrue(HistoricalFilter(categories: [.historicalBuilding]).matches(p))
    }

    func testEventYearWindow() {
        let e = HistoricalEvent(id: "e", title: "t", summary: "s", date: HistoricalDateRange("1453", "1453"), cityId: "x",
                                placeId: nil, coordinate: .init(latitude: 41, longitude: 28.9), locationPrecision: .area,
                                category: .military, evidence: .documentedFact, confidence: .high, sources: [])
        XCTAssertTrue(HistoricalFilter(year: 1453).matches(e))
        XCTAssertFalse(HistoricalFilter(year: 1460).matches(e))
        XCTAssertTrue(HistoricalFilter(year: 1460).matches(e, yearWindow: 10))
    }

    func testActivePhaseAndSnapshots() {
        let p = HistoricalPlace(id: "hs", name: "hs", cityId: nil, category: .religiousMonument,
                                coordinate: .init(latitude: 41, longitude: 28.98), locationPrecision: .approximate,
                                existence: HistoricalDateRange("532", nil), summary: "s", significance: "s",
                                phases: [PlacePhase(title: "Church", kind: .inUse, range: HistoricalDateRange("537", "1453"), summary: "", evidence: .documentedFact),
                                         PlacePhase(title: "Mosque", kind: .conversion, range: HistoricalDateRange("1453", "1934"), summary: "", evidence: .documentedFact)],
                                evidence: .documentedFact, confidence: .high, sources: [])
        XCTAssertEqual(TemporalClassifier.activePhase(of: p, inYear: 1000)?.title, "Church")
        XCTAssertEqual(TemporalClassifier.activePhase(of: p, inYear: 1453)?.title, "Mosque", "latest-started phase wins on overlap")
        XCTAssertNil(TemporalClassifier.activePhase(of: p, inYear: 2000))
        let snaps = HistoricalQuery.snapshots(of: [p], filter: HistoricalFilter(year: 1600))
        XCTAssertEqual(snaps.first?.stateLabel, "Mosque")
    }

    func testPeriodComparison() {
        let a = place("a", "100", "500")
        let b = place("b", "800", nil)
        let c = place("c", "50", nil)
        let d = place("d", "c. 600", nil)
        let cmp = HistoricalQuery.compare(places: [a, b, c, d], from: 1000, to: 300)
        XCTAssertEqual(cmp.earlierYear, 300)
        XCTAssertEqual(cmp.appeared.map(\.id), ["d", "b"])
        XCTAssertTrue(cmp.uncertain.isEmpty)
        XCTAssertEqual(cmp.disappeared.map(\.id), ["a"])
        XCTAssertEqual(cmp.persisted.map(\.id), ["c"])
    }

    func testProximity() {
        let zurich = GeoCoordinate(latitude: 47.3700, longitude: 8.5440)
        let near = place("near", "1000", nil, coord: .init(latitude: 47.3730, longitude: 8.5409))
        let far = place("far", "1000", nil, coord: .init(latitude: 42.6977, longitude: 23.3219))
        let d = GeoMath.distance(zurich, near.coordinate)
        XCTAssertTrue((350...500).contains(d), "≈410 m, got \(d)")
        XCTAssertEqual(HistoricalQuery.places(near: zurich, radiusMeters: 500, in: [near, far]).map(\.place.id), ["near"])
        // Zurich to Sofia is roughly 1,300 km.
        XCTAssertTrue((1_250_000...1_350_000).contains(GeoMath.distance(zurich, far.coordinate)))
    }

    func testTimeScaleIsMonotonicAndInvertible() {
        let scale = TimeScale.global(presentYear: 2026)
        XCTAssertEqual(scale.year(at: 0), -2999)
        XCTAssertEqual(scale.year(at: 1), 2026)
        var last = Int.min
        for i in 0...200 {
            let y = scale.year(at: Double(i) / 200)
            XCTAssertGreaterThanOrEqual(y, last)
            last = y
        }
        for year in [-2999, -999, -43, 1, 800, 1453, 1900, 2026] {
            XCTAssertEqual(scale.year(at: scale.position(for: year)), year, accuracy: 1)
        }
        // Recent history gets more room than deep time.
        let deepWidth = scale.position(for: -999) - scale.position(for: -2999)   // 2000 years
        let recentWidth = scale.position(for: 2026) - scale.position(for: 1800)  // 226 years
        XCTAssertGreaterThan(recentWidth / 226, deepWidth / 2000)
    }

    func testSnapping() {
        let scale = TimeScale.global(presentYear: 2026)
        XCTAssertEqual(scale.snapped(-1234), -1250)
        XCTAssertEqual(scale.snapped(1453), 1455)
        XCTAssertEqual(scale.snapped(1917), 1917)
        XCTAssertEqual(scale.snapped(5000), 2026)
    }

    func testCityStops() {
        let stops = TimeStops.cityStops(presentYear: 2026)
        XCTAssertEqual(stops.first, -999)
        XCTAssertEqual(stops.last, 2026)
        XCTAssertEqual(stops, stops.sorted())
        XCTAssertEqual(TimeStops.nearest(to: 1449, in: stops), 1400)
        XCTAssertEqual(TimeStops.nearest(to: 1450, in: stops), 1400, "ties resolve to the earlier stop")
    }
}
