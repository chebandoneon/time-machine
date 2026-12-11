import XCTest
import TimeMachineKit
@testable import TimeMachine

/// Runs inside the iOS app on a simulator: checks the bundled dataset loads through the app's own
/// wiring and that the app falls back to the records-only assistant when no backend is configured.
@MainActor
final class AppSmokeTests: XCTestCase {
    func testDatasetLoadsInApp() async {
        let model = AppModel()
        await model.load()
        XCTAssertEqual(model.loadState, .loaded)
        XCTAssertEqual(Set(model.cities.map(\.id)), ["zurich", "sofia", "rome", "istanbul"])
        XCTAssertFalse(model.visibleSnapshots.isEmpty)
    }

    func testTimeSliderYearChangesVisiblePlaces() async {
        let model = AppModel()
        await model.load()
        model.selectedYear = -500
        let ancient = model.visibleSnapshots.count
        model.selectedYear = 1900
        XCTAssertNotEqual(ancient, model.visibleSnapshots.count)
    }

    func testAssistantWorksWithoutBackend() async throws {
        let model = AppModel()
        await model.load()
        model.selectedCityId = "istanbul"
        model.selectedYear = 600
        let context = try XCTUnwrap(model.historianContext(question: "Hagia Sophia"))
        let answer = try await model.fallbackAssistant.answer(question: "Hagia Sophia", context: context)
        XCTAssertEqual(answer.origin, .recordsOnly)
        XCTAssertFalse(answer.claims.isEmpty)
    }
}
