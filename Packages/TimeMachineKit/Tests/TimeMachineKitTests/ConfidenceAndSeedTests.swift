import XCTest
@testable import TimeMachineKit

final class ConfidenceClassificationTests: XCTestCase {
    private func src(_ type: HistoricalSource.SourceType, _ v: HistoricalSource.Verification = .unverified) -> HistoricalSource {
        HistoricalSource(name: "s", url: URL(string: "https://example.org/\(type.rawValue)"), type: type, verification: v)
    }

    func testEvidenceOrdering() {
        XCTAssertLessThan(EvidenceClass.documentedFact, .interpretation)
        XCTAssertEqual(EvidenceClass.weakest(.documentedFact, .speculative), .speculative)
        XCTAssertEqual(EvidenceClass.weakest(.interpretation, .documentedFact), .interpretation)
    }

    func testSupportableClass() {
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: []), .speculative)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.aiGenerated)]), .speculative)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.userContributed)]), .speculative)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.encyclopedia)]), .interpretation)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.encyclopedia), src(.structuredData)]), .documentedFact)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.encyclopedia, .verified)]), .documentedFact)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.heritageRegister)]), .documentedFact)
        XCTAssertEqual(ConfidenceClassifier.supportableClass(for: [src(.aiGenerated), src(.primary)]), .documentedFact)
    }

    func testCannotUpgradeOnlyDowngrade() {
        let a = ConfidenceClassifier.assess(declared: .speculative, sources: [src(.primary)])
        XCTAssertEqual(a.effective, .speculative, "strong sources never upgrade a curator's weaker class")
        let b = ConfidenceClassifier.assess(declared: .documentedFact, sources: [src(.aiGenerated)])
        XCTAssertEqual(b.effective, .speculative)
        XCTAssertTrue(b.wasDowngraded)
        XCTAssertEqual(b.confidence, .low)
    }

    func testDisputedSourceCapsAtInterpretation() {
        let a = ConfidenceClassifier.assess(declared: .documentedFact, sources: [src(.academic, .disputed)])
        XCTAssertEqual(a.effective, .interpretation)
    }

    func testFuzzyDatesAndLocationsLowerConfidence() {
        let fuzzyDate = ConfidenceClassifier.assess(declared: .documentedFact, sources: [src(.academic)], datePrecision: .century)
        XCTAssertEqual(fuzzyDate.effective, .documentedFact)
        XCTAssertEqual(fuzzyDate.confidence, .medium)
        let lostSite = ConfidenceClassifier.assess(declared: .documentedFact, sources: [src(.academic)], locationPrecision: .uncertain)
        XCTAssertEqual(lostSite.confidence, .low)
    }

    func testAIImagesAreAlwaysLabelled() throws {
        let img = HistoricalImage(id: "i", placeId: nil, imageURL: URL(string: "https://example.org/a.png")!, type: .aiReconstruction,
                                  historicalDate: HistoricalDate(astronomicalYear: 1500), title: "Reconstruction",
                                  attribution: "Generated", licence: "n/a", sourceURL: nil, provenance: .mock)
        XCTAssertTrue(img.isAIGenerated)
        XCTAssertTrue(img.caption.hasPrefix(HistoricalImage.aiDisclaimer))
        // Even a tampered payload claiming otherwise cannot mark it authentic.
        let data = try JSONEncoder().encode(img)
        var obj = try JSONSerialization.jsonObject(with: data) as! [String: Any]
        obj["isAIGenerated"] = false
        let back = try JSONDecoder().decode(HistoricalImage.self, from: try JSONSerialization.data(withJSONObject: obj))
        XCTAssertTrue(back.isAIGenerated)
        let photo = HistoricalImage(id: "p", placeId: nil, imageURL: URL(string: "https://example.org/p.jpg")!, type: .historicalPhotograph,
                                    historicalDate: nil, title: nil, attribution: "A", licence: "PD", sourceURL: nil, provenance: .liveExternal)
        XCTAssertFalse(photo.caption.contains("AI-generated"))
    }
}

final class SeedDatasetTests: XCTestCase {
    static var dataset: HistoricalDataset!

    override class func setUp() {
        super.setUp()
        dataset = try! BundledHistoricalRepository().loadSynchronously()
    }
    var d: HistoricalDataset { Self.dataset }

    func testDatasetIsValid() {
        let issues = DatasetValidator.validate(d)
        XCTAssertTrue(issues.isEmpty, issues.map(\.description).joined(separator: "\n"))
    }

    func testEachDemoCityHasAtLeastTenPlaces() {
        for city in ["zurich", "sofia", "rome", "istanbul"] {
            let count = d.places.filter { $0.cityId == city }.count
            XCTAssertGreaterThanOrEqual(count, 10, city)
            XCTAssertLessThanOrEqual(count, 20, city)
        }
        XCTAssertEqual(Set(d.cities.map(\.id)), ["zurich", "sofia", "rome", "istanbul"])
    }

    func testRequiredLandmarksArePresent() {
        let names = Set(d.places.map(\.name))
        for required in ["Grossmünster", "Fraumünster", "Lindenhof", "St. Peter", "Bahnhofstrasse", "Church of St George (Rotunda)",
                         "Saint Sofia Church", "Boyana Church", "Alexander Nevsky Cathedral", "Colosseum", "Roman Forum", "Pantheon",
                         "Circus Maximus", "Baths of Caracalla", "Hagia Sophia", "Hippodrome of Constantinople", "Topkapı Palace",
                         "Theodosian Walls"] {
            XCTAssertTrue(names.contains(required), "missing \(required)")
        }
    }

    func testHonestyRules() {
        for p in d.places {
            XCTAssertFalse(p.sources.isEmpty, p.id)
            XCTAssertNotEqual(p.locationPrecision, .verified, "\(p.id): nothing in the seed has been machine-verified yet")
            XCTAssertEqual(p.provenance, .curatedSeed)
            XCTAssertTrue(p.sources.allSatisfy { $0.accessedOn == nil && $0.verification == .unverified },
                          "\(p.id): seed sources were not fetched, so they must not claim an access date")
            if p.tags.contains("legend") || p.tags.contains("tradition") { XCTAssertNotEqual(p.evidence, .documentedFact, p.id) }
        }
        // Traditional founding dates are never presented as fact.
        for id in ["ev-rome-753bce", "ev-istanbul-657bce"] {
            XCTAssertEqual(d.events.first { $0.id == id }?.evidence, .interpretation, id)
        }
        // The Charlemagne legend is recorded as interpretation.
        let gm = d.places.first { $0.id == "zurich-grossmuenster" }!
        XCTAssertEqual(gm.people.first { $0.name == "Charlemagne" }?.evidence, .interpretation)
        XCTAssertTrue(gm.summary.contains("legend"), "the Charlemagne story is presented as legend")
        XCTAssertTrue(gm.phases.allSatisfy { $0.range.start.astronomicalYear >= 1000 }, "no phase before the building existed")
        // Civilisations carry no invented borders: only an optional capital point.
        let akkad = d.civilizations.first { $0.id == "akkadian-empire" }!
        XCTAssertNil(akkad.capital, "Akkad's location is unknown and must not be placed on the map")
    }

    func testDatesSpanBCEtoPresent() {
        let earliest = d.places.map(\.existence.start.astronomicalYear).min()!
        XCTAssertLessThan(earliest, -4000, "pile dwellings c. 4300 BCE")
        XCTAssertTrue(d.places.contains { $0.existence.isOngoing })
        XCTAssertLessThan(d.civilizations.map(\.range.start.astronomicalYear).min()!, -2500)
    }

    func testTimeSliderShowsDifferentCities() {
        let zurich = d.places.filter { $0.cityId == "zurich" }
        let in1000 = zurich.filter(HistoricalFilter(year: 1000).matches).map(\.id)
        let in1900 = zurich.filter(HistoricalFilter(year: 1900).matches).map(\.id)
        XCTAssertTrue(in1000.contains("zurich-fraumuenster"))
        XCTAssertFalse(in1000.contains("zurich-bahnhofstrasse"))
        XCTAssertTrue(in1900.contains("zurich-bahnhofstrasse"))
        XCTAssertFalse(in1900.contains("zurich-pile-dwellings"))
        let istanbul = d.places.filter { $0.cityId == "istanbul" }
        XCTAssertFalse(istanbul.filter(HistoricalFilter(year: 1400).matches).map(\.id).contains("istanbul-topkapi"))
        XCTAssertTrue(istanbul.filter(HistoricalFilter(year: 1600).matches).map(\.id).contains("istanbul-topkapi"))
    }

    func testPoliticalControl() {
        let sofia = d.cities.first { $0.id == "sofia" }!
        XCTAssertEqual(sofia.control(inYear: 900).map(\.polity), ["First Bulgarian Empire"])
        XCTAssertEqual(sofia.control(inYear: 1600).first?.polity, "Ottoman Empire")
        XCTAssertEqual(sofia.name(inYear: 200), "Serdica")
        let istanbul = d.cities.first { $0.id == "istanbul" }!
        XCTAssertEqual(istanbul.control(inYear: 1230).map(\.polity), ["Latin Empire"])
        XCTAssertEqual(istanbul.name(inYear: 1000), "Constantinople")
        let zurich = d.cities.first { $0.id == "zurich" }!
        XCTAssertTrue(zurich.control(inYear: 1500).map(\.polity).contains("Old Swiss Confederacy (member)"))
    }

    func testSearch() {
        let index = SearchIndex(cities: d.cities, places: d.places, events: d.events)
        for (q, expected) in [("Zurich", "Zurich"), ("Sofia", "Sofia"), ("Rome", "Rome"), ("Istanbul", "Istanbul")] {
            XCTAssertEqual(index.search(q).first?.title, expected, q)
        }
        XCTAssertEqual(index.search("zürich").first?.title, "Zurich")
        XCTAssertEqual(index.search("Grossmunster").first?.title, "Grossmünster", "diacritic-insensitive")
        XCTAssertEqual(index.search("Byzantion").first?.title, "Istanbul", "historical names")
        XCTAssertEqual(index.search("Serdica").first.map { $0.title }, "Sofia")
        XCTAssertEqual(index.search("topkapi").first?.title, "Topkapı Palace")
        XCTAssertEqual(index.search("Ayasofya").first?.title, "Hagia Sophia")
        XCTAssertTrue(index.search("x").isEmpty)
    }

    func testNearbyEventsWithin500m() {
        let byId = Dictionary(uniqueKeysWithValues: d.places.map { ($0.id, $0) })
        let grossmuenster = byId["zurich-grossmuenster"]!.coordinate
        let nearby = HistoricalQuery.events(near: grossmuenster, radiusMeters: 500, events: d.events, places: byId).map(\.event.id)
        XCTAssertTrue(nearby.contains("ev-zurich-1519"))
        XCTAssertFalse(nearby.contains("ev-rome-64"))
    }
}
