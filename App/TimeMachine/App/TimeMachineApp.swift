import SwiftUI
import SwiftData

@main
struct TimeMachineApp: App {
    @State private var model = AppModel()

    init() {
        // Generous HTTP cache for Wikimedia images and summaries (offline re-visits, fewer requests).
        URLCache.shared = URLCache(memoryCapacity: 64 * 1024 * 1024, diskCapacity: 512 * 1024 * 1024)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .task { await model.load() }
        }
        .modelContainer(for: [SavedPlace.self, Visit.self])
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.modelContext) private var context

    var body: some View {
        @Bindable var model = model
        Group {
            switch model.loadState {
            case .loading:
                ProgressView("Opening the archive…")
                    .font(Theme.Fonts.caption)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Theme.Colors.paper)
            case .failed(let message):
                ContentUnavailableView {
                    Label("The historical data could not be loaded", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(message)
                } actions: {
                    Button("Try again") { Task { await model.load() } }
                }
            case .loaded:
                TabView(selection: $model.selectedTab) {
                    ExploreView()
                        .tabItem { Label("Explore", systemImage: "map") }
                        .tag(AppTab.explore)
                    HistoryTimelineView()
                        .tabItem { Label("Timeline", systemImage: "calendar.day.timeline.left") }
                        .tag(AppTab.timeline)
                    DiscoverView()
                        .tabItem { Label("Discover", systemImage: "sparkle.magnifyingglass") }
                        .tag(AppTab.discover)
                    CompareView()
                        .tabItem { Label("Compare", systemImage: "rectangle.split.2x1") }
                        .tag(AppTab.compare)
                    ProfileView()
                        .tabItem { Label("Profile", systemImage: "person.crop.circle") }
                        .tag(AppTab.profile)
                }
                .tint(Theme.Colors.accent)
                .sheet(item: $model.presentedPlace) { place in
                    NavigationStack { PlaceDetailView(place: place) }
                        .presentationDragIndicator(.visible)
                }
                .sheet(item: $model.presentedEvent) { event in
                    NavigationStack { EventDetailView(event: event) }
                        .presentationDetents([.medium, .large])
                }
                .sheet(isPresented: $model.isAssistantPresented) {
                    NavigationStack { AssistantView() }
                }
                .onAppear { LibraryStore(context: context).applyRetention(days: model.preferences.historyRetentionDays) }
            }
        }
    }
}
