import XCTest
@testable import TimeMachineKit
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

private func fixture(_ name: String) throws -> Data {
    let url = try XCTUnwrap(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures")
        ?? Bundle.module.url(forResource: name, withExtension: "json"))
    return try Data(contentsOf: url)
}

final class ParsingTests: XCTestCase {
    func testWikipediaSummary() throws {
        let s = try WikimediaService.parseSummary(fixture("wikipedia_summary"))
        XCTAssertEqual(s.title, "Grossmünster")
        XCTAssertEqual(s.wikidataId, "Q_FIXTURE")
        XCTAssertEqual(s.leadImageFileName, "Fixture_Image.jpg")
        XCTAssertEqual(s.coordinate?.latitude, 47.37)
        XCTAssertEqual(s.provenance, .liveExternal)
    }

    func testCommonsImageInfo() throws {
        let info = try XCTUnwrap(WikimediaService.parseImageInfo(fixture("commons_imageinfo")))
        XCTAssertEqual(info.fileName, "Fixture_Image.jpg")
        XCTAssertEqual(info.artist, "Example Photographer", "HTML is stripped")
        XCTAssertEqual(info.objectName, "Fixture & test")
        XCTAssertEqual(info.licenceShortName, "CC BY-SA 4.0")
        XCTAssertTrue(info.attributionRequired)
        XCTAssertTrue(info.isFreelyLicensed)
        XCTAssertTrue(info.attributionLine.contains("Example Photographer"))
    }

    func testNonCommercialImagesAreRejected() throws {
        let info = try XCTUnwrap(WikimediaService.parseImageInfo(fixture("commons_nc")))
        XCTAssertFalse(info.isFreelyLicensed)
        XCTAssertFalse(info.attributionRequired)
    }

    func testCommonsSearchListAndYears() throws {
        let list = try WikimediaService.parseImageInfoList(fixture("commons_search"))
        XCTAssertEqual(list.count, 3)
        XCTAssertEqual(list.filter(\.isFreelyLicensed).map(\.fileName), ["Old_view.jpg", "New_view.jpg"])
        XCTAssertEqual(list[0].approximateYear?.astronomicalYear, 1895)
        XCTAssertEqual(list[0].approximateYear?.isApproximate, false)
        XCTAssertEqual(list[1].approximateYear?.isApproximate, true, "'circa' dates stay approximate")
        XCTAssertNil(list[2].approximateYear)
    }

    func testMissingCommonsFile() throws {
        XCTAssertNil(try WikimediaService.parseImageInfo(fixture("commons_missing")))
    }

    func testWikidataNearby() throws {
        let items = try WikimediaService.parseNearby(fixture("wikidata_nearby"))
        XCTAssertEqual(items.map(\.id), ["Q100001", "Q100002"], "duplicates and malformed points are dropped")
        XCTAssertEqual(items[0].coordinate.longitude, 8.544)
        XCTAssertEqual(items[0].inception?.astronomicalYear, 1100)
        XCTAssertEqual(items[1].inception?.conventionalYear, 15, "XSD year -0014 is 15 BCE")
        XCTAssertEqual(items[1].label, "Q100002")
    }

    func testWKTAndTimeParsing() {
        XCTAssertEqual(WikimediaService.parseWKTPoint("Point(12.4922 41.8902)")?.latitude, 41.8902)
        XCTAssertNil(WikimediaService.parseWKTPoint("Point(200 100)"))
        XCTAssertEqual(WikimediaService.parseWikidataTime("+0330-05-11T00:00:00Z")?.astronomicalYear, 330)
        XCTAssertNil(WikimediaService.parseWikidataTime("not a date"))
        XCTAssertTrue(WikimediaService.nearbyQuery(around: .init(latitude: 47.37, longitude: 8.54), radiusKm: 1, limit: 5000).hasSuffix("LIMIT 200"))
    }

    func testWikipediaURLEncoding() {
        XCTAssertEqual(WikipediaReference(language: "en", title: "Pantheon, Rome").articleURL?.absoluteString,
                       "https://en.wikipedia.org/wiki/Pantheon,_Rome")
        XCTAssertEqual(WikipediaReference(language: "de", title: "St. Peter (Zürich)").articleURL?.absoluteString,
                       "https://de.wikipedia.org/wiki/St._Peter_(Z%C3%BCrich)")
    }
}

/// Scripted transport for HTTP behaviour tests — never touches the network.
private final class ScriptedTransport: HTTPTransport, @unchecked Sendable {
    var responses: [(Int, [String: String], Data)]
    private(set) var requests: [URLRequest] = []
    private let lock = NSLock()
    init(_ responses: [(Int, [String: String], Data)]) { self.responses = responses }
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (code, headers, body) = lock.withLock { () -> (Int, [String: String], Data) in
            requests.append(request)
            return responses.removeFirst()
        }
        return (body, HTTPURLResponse(url: request.url!, statusCode: code, httpVersion: nil, headerFields: headers)!)
    }
}

private final class SleepRecorder: @unchecked Sendable {
    private let lock = NSLock()
    private var _values: [TimeInterval] = []
    var values: [TimeInterval] { lock.lock(); defer { lock.unlock() }; return _values }
    func record(_ v: TimeInterval) { lock.lock(); _values.append(v); lock.unlock() }
}

final class HTTPClientTests: XCTestCase {
    func testRetriesRateLimitHonouringRetryAfter() async throws {
        let transport = ScriptedTransport([(429, ["Retry-After": "2"], Data()), (200, [:], Data("{}".utf8))])
        let sleeps = SleepRecorder()
        let client = HTTPClient(transport: transport, userAgent: "TimeMachineTests/1.0", sleeper: { sleeps.record($0) })
        _ = try await client.data(for: URLRequest(url: URL(string: "https://example.org")!))
        XCTAssertEqual(transport.requests.count, 2)
        XCTAssertEqual(sleeps.values, [2])
        XCTAssertEqual(transport.requests.first?.value(forHTTPHeaderField: "User-Agent"), "TimeMachineTests/1.0")
    }

    func testDoesNotRetryClientErrors() async {
        let transport = ScriptedTransport([(404, [:], Data("nope".utf8))])
        let client = HTTPClient(transport: transport, userAgent: "t", sleeper: { _ in })
        do {
            _ = try await client.data(for: URLRequest(url: URL(string: "https://example.org")!))
            XCTFail("expected error")
        } catch let error as HTTPError {
            XCTAssertEqual(error, .status(404, body: "nope"))
        } catch { XCTFail("\(error)") }
        XCTAssertEqual(transport.requests.count, 1)
    }

    func testGivesUpAfterMaxAttempts() async {
        let transport = ScriptedTransport(Array(repeating: (503, [:], Data()), count: 5))
        let sleeps = SleepRecorder()
        let client = HTTPClient(transport: transport, userAgent: "t", retry: RetryPolicy(maxAttempts: 3, baseDelay: 0.5),
                                sleeper: { sleeps.record($0) })
        do { _ = try await client.data(for: URLRequest(url: URL(string: "https://example.org")!)); XCTFail() } catch {}
        XCTAssertEqual(transport.requests.count, 3)
        XCTAssertEqual(sleeps.values, [0.5, 1.0], "exponential backoff")
    }

    func testThrottleSpacesRequests() async {
        let throttle = RequestThrottle(requestsPerSecond: 2)
        let now = Date()
        let w1 = await throttle.reserve(now: now)
        let w2 = await throttle.reserve(now: now)
        let w3 = await throttle.reserve(now: now)
        XCTAssertEqual(w1, 0, accuracy: 0.001)
        XCTAssertEqual(w2, 0.5, accuracy: 0.001)
        XCTAssertEqual(w3, 1.0, accuracy: 0.001)
    }
}

final class AssistantTests: XCTestCase {
    var dataset: HistoricalDataset { SeedDatasetTests.dataset ?? (try! BundledHistoricalRepository().loadSynchronously()) }

    func testContextIncludesSelectionControlAndSources() {
        let ctx = HistorianContextBuilder.build(dataset: dataset, cityId: "zurich", year: 1519,
                                                selectedPlaceId: "zurich-grossmuenster", question: "Why was this church important?")
        XCTAssertEqual(ctx.records.first?.id, "place:zurich-grossmuenster")
        XCTAssertEqual(ctx.selectedYearLabel, "1519")
        let city = ctx.records.first { $0.id == "city:zurich" }!
        XCTAssertTrue(city.text.contains("Old Swiss Confederacy"))
        XCTAssertTrue(ctx.records.allSatisfy { !$0.sources.isEmpty })
        XCTAssertLessThanOrEqual(ctx.records.count, 24)
    }

    func testComparisonQuestionPullsBothCities() {
        let ctx = HistorianContextBuilder.build(dataset: dataset, cityId: "zurich", year: 1500, selectedPlaceId: nil,
                                                question: "Compare Zurich in 1500 with Sofia in 1500")
        XCTAssertTrue(ctx.records.contains { $0.id == "city:sofia" })
        XCTAssertTrue(ctx.records.first { $0.id == "city:sofia" }!.text.contains("Ottoman"))
    }

    func testKeywordExtractionDropsStopWordsAndYears() {
        XCTAssertEqual(RecordOnlyHistorianAssistant.keywords(in: "What was happening here in 1450?"), [])
        XCTAssertEqual(RecordOnlyHistorianAssistant.keywords(in: "Tell me about the Colosseum"), ["colosseum"])
    }

    func testRecordOnlyAssistantNeverGeneratesProse() async throws {
        let ctx = HistorianContextBuilder.build(dataset: dataset, cityId: "rome", year: 80, selectedPlaceId: nil,
                                                question: "Tell me about the Colosseum")
        let answer = try await RecordOnlyHistorianAssistant().answer(question: "Tell me about the Colosseum", context: ctx)
        XCTAssertEqual(answer.origin, .recordsOnly)
        XCTAssertNil(answer.model)
        XCTAssertTrue(answer.claims.first!.text.hasPrefix("Colosseum"))
        let recordTexts = Set(ctx.records.map(\.text))
        for claim in answer.claims {
            XCTAssertTrue(recordTexts.contains { claim.text.hasSuffix($0) }, "claims are verbatim records")
            XCTAssertEqual(claim.recordIds.count, 1)
        }
    }

    func testGroundingEnforcementDowngradesUnsupportedClaims() {
        let ctx = HistorianContextBuilder.build(dataset: dataset, cityId: "rome", year: -752, selectedPlaceId: nil, question: "founding")
        let answer = AssistantAnswer(origin: .aiGrounded, summary: "s", claims: [
            AssistantClaim(text: "Uncited claim", evidence: .documentedFact, recordIds: ["place:does-not-exist"], sourceURLs: []),
            AssistantClaim(text: "Rome founded 753 BCE", evidence: .documentedFact, recordIds: ["event:ev-rome-753bce"], sourceURLs: []),
            AssistantClaim(text: "Colosseum", evidence: .documentedFact, recordIds: ["place:rome-colosseum"], sourceURLs: []),
        ], insufficientEvidence: false, caveats: [], model: "m")
        let fixed = RemoteHistorianAssistant.enforceGrounding(answer, context: ctx)
        XCTAssertEqual(fixed.claims[0].evidence, .interpretation)
        XCTAssertEqual(fixed.claims[0].recordIds, [], "unknown record ids are removed")
        if ctx.records.contains(where: { $0.id == "event:ev-rome-753bce" }) {
            XCTAssertEqual(fixed.claims[1].evidence, .interpretation, "cannot exceed the evidence of the cited record")
        }
    }
}

final class ExplorationHistoryTests: XCTestCase {
    func testRecentsAreDedupedAndOrdered() {
        let t = Date(timeIntervalSince1970: 1_000_000)
        let visits = [
            ExplorationVisit(kind: .place, id: "a", title: "A", year: nil, visitedAt: t),
            ExplorationVisit(kind: .place, id: "b", title: "B", year: 1500, visitedAt: t.addingTimeInterval(10)),
            ExplorationVisit(kind: .place, id: "a", title: "A", year: 1200, visitedAt: t.addingTimeInterval(20)),
            ExplorationVisit(kind: .city, id: "a", title: "City A", year: nil, visitedAt: t.addingTimeInterval(5)),
        ]
        let r = ExplorationHistory.recents(from: visits)
        XCTAssertEqual(r.map(\.title), ["A", "B", "City A"])
        XCTAssertEqual(r.first?.year, 1200)
        XCTAssertEqual(ExplorationHistory.recents(from: visits, limit: 1).count, 1)
    }

    func testRetention() {
        let now = Date(timeIntervalSince1970: 10_000_000)
        let old = ExplorationVisit(kind: .place, id: "o", title: "o", year: nil, visitedAt: now.addingTimeInterval(-40 * 86_400))
        let fresh = ExplorationVisit(kind: .place, id: "f", title: "f", year: nil, visitedAt: now.addingTimeInterval(-86_400))
        XCTAssertEqual(ExplorationHistory.expired([old, fresh], retentionDays: 30, now: now).map(\.id), ["o"])
        XCTAssertTrue(ExplorationHistory.expired([old], retentionDays: 0, now: now).isEmpty, "0 = keep forever")
    }
}
