import Foundation
import Observation
import TimeMachineKit

enum AppTab: Hashable { case explore, timeline, discover, compare, profile }

enum LoadState: Equatable {
    case loading
    case loaded
    case failed(String)
}

/// Shared exploration state: which city, year and place the user is looking at, plus the dataset.
/// Views read from it; feature view models handle their own transient state.
@MainActor
@Observable
final class AppModel {
    // Data
    private(set) var loadState: LoadState = .loading
    private(set) var dataset: HistoricalDataset?
    private(set) var placesById: [String: HistoricalPlace] = [:]
    private(set) var eventsById: [String: HistoricalEvent] = [:]
    private(set) var searchIndex: SearchIndex?
    private(set) var dataOrigin: String = DataProvenance.curatedSeed.displayName

    // Exploration state
    var selectedTab: AppTab = .explore
    var selectedCityId: String? = "zurich"
    /// Astronomical year shown on the map; nil = "all periods".
    var selectedYear: Int? = HistoricalNow.year
    var filter = HistoricalFilter()
    var presentedPlace: HistoricalPlace?
    var presentedEvent: HistoricalEvent?
    var isAssistantPresented = false
    /// Set by "Compare images" on a place; the Compare tab picks it up.
    var compareSubject: HistoricalPlace?
    /// Incremented to ask the map to fly to the selected city.
    var mapFocusRequest = 0

    // Preferences (persisted)
    var preferences = Preferences.load() { didSet { preferences.save() } }

    // Services
    let config = AppConfiguration.current
    let wikimedia: WikimediaService
    let assistant: HistorianAssistant
    let fallbackAssistant = RecordOnlyHistorianAssistant()
    private let repository: HistoricalRepository

    init() {
        let http = HTTPClient(userAgent: config.userAgent, throttle: WikimediaService.sharedThrottle)
        wikimedia = WikimediaService(http: http)
        if let url = config.askHistorianURL, let key = config.supabaseAnonKey {
            assistant = RemoteHistorianAssistant(endpoint: url, anonKey: key,
                                                 http: HTTPClient(userAgent: config.userAgent, retry: RetryPolicy(maxAttempts: 2)))
        } else {
            assistant = RecordOnlyHistorianAssistant()
        }
        do {
            repository = try BundledHistoricalRepository()
        } catch {
            repository = BundledHistoricalRepository(urls: [])
            loadState = .failed(error.localizedDescription)
        }
    }

    var isAIConfigured: Bool { config.askHistorianURL != nil && config.supabaseAnonKey != nil }

    func load() async {
        guard dataset == nil else { return }
        loadState = .loading
        do {
            let d = try await repository.loadDataset()
            #if DEBUG
            let issues = DatasetValidator.validate(d)
            if !issues.isEmpty { print("Dataset validation issues:\n" + issues.map(\.description).joined(separator: "\n")) }
            #endif
            dataset = d
            placesById = Dictionary(uniqueKeysWithValues: d.places.map { ($0.id, $0) })
            eventsById = Dictionary(uniqueKeysWithValues: d.events.map { ($0.id, $0) })
            searchIndex = SearchIndex(cities: d.cities, places: d.places, events: d.events)
            filter.includeUncertainDates = preferences.showUncertainDates
            loadState = .loaded
            applyLaunchOverrides()
        } catch {
            loadState = .failed(error.localizedDescription)
        }
    }

    /// Debug builds only: lets CI open a given tab or place at launch to take screenshots
    /// (TM_UI_TAB=explore|timeline|discover|compare|profile, TM_UI_PLACE=<place id>).
    private func applyLaunchOverrides() {
        #if DEBUG
        let env = ProcessInfo.processInfo.environment
        switch env["TM_UI_TAB"] {
        case "timeline": selectedTab = .timeline
        case "discover": selectedTab = .discover
        case "compare": selectedTab = .compare
        case "profile": selectedTab = .profile
        default: break
        }
        if let id = env["TM_UI_PLACE"], let place = placesById[id] { presentedPlace = place }
        #endif
    }

    // MARK: Derived data

    var cities: [City] { dataset?.cities ?? [] }
    var selectedCity: City? { cities.first { $0.id == selectedCityId } }

    var effectiveFilter: HistoricalFilter {
        var f = filter
        f.year = selectedYear
        f.includeUncertainDates = preferences.showUncertainDates
        return f
    }

    /// Everything the map should draw for the current year and filters (all cities: the map can pan).
    var visibleSnapshots: [PlaceSnapshot] {
        HistoricalQuery.snapshots(of: dataset?.places ?? [], filter: effectiveFilter)
    }

    var visibleEvents: [HistoricalEvent] {
        guard let d = dataset else { return [] }
        let f = effectiveFilter
        return d.events.filter { f.matches($0, yearWindow: preferences.eventWindowYears) }
    }

    func coordinate(of event: HistoricalEvent) -> GeoCoordinate? {
        event.coordinate ?? event.placeId.flatMap { placesById[$0]?.coordinate }
    }

    func cityName(for place: HistoricalPlace) -> String? {
        cities.first { $0.id == place.cityId }?.name
    }

    var selectedYearLabel: String {
        selectedYear.map { HistoricalYearFormatter.string(forAstronomicalYear: $0) } ?? "All periods"
    }

    // MARK: Actions

    func focus(city: City) {
        selectedCityId = city.id
        mapFocusRequest += 1
        selectedTab = .explore
    }

    func open(_ place: HistoricalPlace) {
        presentedPlace = place
    }

    func open(_ event: HistoricalEvent) {
        presentedEvent = event
    }

    func showOnMap(year: Int, cityId: String?) {
        selectedYear = year
        if let cityId { selectedCityId = cityId; mapFocusRequest += 1 }
        selectedTab = .explore
    }

    func historianContext(question: String, placeId: String? = nil) -> HistorianContext? {
        guard let d = dataset else { return nil }
        return HistorianContextBuilder.build(dataset: d, cityId: selectedCityId, year: selectedYear,
                                             selectedPlaceId: placeId ?? presentedPlace?.id, question: question)
    }
}

/// User preferences, stored in UserDefaults (no personal data).
struct Preferences: Codable, Equatable {
    enum MapLayer: String, Codable, CaseIterable, Identifiable {
        case atlas, modern, satellite
        var id: String { rawValue }
        var title: String {
            switch self {
            case .atlas: return "Atlas"
            case .modern: return "Modern"
            case .satellite: return "Satellite"
            }
        }
    }

    var mapLayer: MapLayer = .atlas
    var showUncertainDates = true
    var showUncertaintyCircles = true
    var showEvents = true
    var eventWindowYears = 25
    var historyRetentionDays = 0          // 0 = keep until cleared
    var loadOnlineImages = true

    private static let key = "tm.preferences.v1"

    static func load() -> Preferences {
        guard let data = UserDefaults.standard.data(forKey: key),
              let p = try? JSONDecoder().decode(Preferences.self, from: data) else { return Preferences() }
        return p
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) { UserDefaults.standard.set(data, forKey: Self.key) }
    }
}
