import SwiftUI
import SwiftData
import TimeMachineKit

struct ProfileView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.modelContext) private var context
    @Query(sort: \SavedPlace.savedAt, order: .reverse) private var saved: [SavedPlace]
    @Query(sort: \Visit.visitedAt, order: .reverse) private var visits: [Visit]
    @State private var confirmClearHistory = false
    @State private var confirmClearSaved = false
    @State private var cacheCleared = false

    var body: some View {
        @Bindable var model = model
        let explorations = visits.map(\.asExplorationVisit)
        let recents = ExplorationHistory.recents(from: explorations, limit: 15)
        let favourites = ExplorationHistory.categoryCounts(visits: explorations, places: model.placesById)

        NavigationStack {
            List {
                Section("Saved places · \(saved.count)") {
                    if saved.isEmpty {
                        Text("Tap the bookmark on any place to save it here.").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                    ForEach(saved) { s in
                        Button { if let p = model.placesById[s.placeId] { model.open(p) } } label: {
                            VStack(alignment: .leading) {
                                Text(s.name).foregroundStyle(Theme.Colors.ink)
                                if let city = s.cityName { Text(city).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk) }
                            }
                        }
                        .disabled(model.placesById[s.placeId] == nil)
                    }
                    .onDelete { idx in for i in idx { context.delete(saved[i]) }; try? context.save() }
                }

                Section("Recently explored") {
                    if recents.isEmpty {
                        Text("Places and events you open appear here.").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                    ForEach(recents, id: \.visitedAt) { v in
                        Button { reopen(v) } label: {
                            HStack {
                                Image(systemName: v.kind == .event ? "calendar" : "mappin").foregroundStyle(Theme.Colors.accent)
                                VStack(alignment: .leading) {
                                    Text(v.title).foregroundStyle(Theme.Colors.ink)
                                    Text([v.year.map { "viewed in " + HistoricalYearFormatter.string(forAstronomicalYear: $0) },
                                          v.visitedAt.formatted(.relative(presentation: .named))].compactMap { $0 }.joined(separator: " · "))
                                        .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                                }
                            }
                        }
                    }
                }

                if !favourites.isEmpty {
                    Section("Your interests") {
                        ForEach(favourites.prefix(5).map { $0.0 }, id: \.self) { category in
                            let count = favourites.first { $0.0 == category }?.1 ?? 0
                            Label("\(category.displayName) · \(count)", systemImage: category.symbolName)
                        }
                    }
                }

                Section {
                    Picker("Map style", selection: $model.preferences.mapLayer) {
                        ForEach(Preferences.MapLayer.allCases) { Text($0.title).tag($0) }
                    }
                    Toggle("Uncertainty circles on map", isOn: $model.preferences.showUncertaintyCircles)
                    Toggle("Show events on map", isOn: $model.preferences.showEvents)
                    Toggle("Load online images and summaries", isOn: $model.preferences.loadOnlineImages)
                } header: { Text("Preferences") } footer: {
                    Text("With online content off, the app uses only its bundled, curated records and works fully offline.")
                }

                Section {
                    LabeledContent("Curated dataset", value: model.dataset?.metadata.datasetVersion ?? "–")
                    LabeledContent("Records", value: "\(model.dataset?.places.count ?? 0) places · \(model.dataset?.events.count ?? 0) events")
                    LabeledContent("Data origin", value: model.dataOrigin)
                    LabeledContent("Image & summary cache", value: ByteCountFormatter.string(fromByteCount: Int64(URLCache.shared.currentDiskUsage), countStyle: .file))
                    Button(cacheCleared ? "Cache cleared" : "Clear downloaded images") {
                        URLCache.shared.removeAllCachedResponses(); cacheCleared = true
                    }
                    .disabled(cacheCleared)
                } header: { Text("Offline data") } footer: {
                    Text("The curated records for Zurich, Sofia, Rome and Istanbul are bundled and always available offline. Images and Wikipedia summaries you have viewed are cached. Offline map tiles are not yet supported.")
                }

                Section {
                    Picker("Keep exploration history", selection: $model.preferences.historyRetentionDays) {
                        Text("Until I clear it").tag(0)
                        Text("30 days").tag(30)
                        Text("7 days").tag(7)
                        Text("1 day").tag(1)
                    }
                    Button("Clear exploration history", role: .destructive) { confirmClearHistory = true }
                    Button("Remove all saved places", role: .destructive) { confirmClearSaved = true }
                } header: { Text("Data & privacy") } footer: {
                    Text("Saved places and history are stored only on this device. Your location is used on-device to find nearby records; only a rounded position is sent to Wikidata when you ask for live results. Questions to the historian are sent with the relevant records to the AI service, without your location or identity.")
                }

                Section("About the data") {
                    NavigationLink("Evidence classes and sources") { DataPolicyView() }
                }
            }
            .navigationTitle("Profile")
            .confirmationDialog("Clear exploration history?", isPresented: $confirmClearHistory, titleVisibility: .visible) {
                Button("Clear history", role: .destructive) { LibraryStore(context: context).clearHistory() }
            }
            .confirmationDialog("Remove all saved places?", isPresented: $confirmClearSaved, titleVisibility: .visible) {
                Button("Remove all", role: .destructive) { LibraryStore(context: context).clearSaved() }
            }
            .onChange(of: model.preferences.historyRetentionDays) { _, days in LibraryStore(context: context).applyRetention(days: days) }
        }
    }

    private func reopen(_ v: ExplorationVisit) {
        switch v.kind {
        case .place: if let p = model.placesById[v.id] { model.open(p) }
        case .event: if let e = model.eventsById[v.id] { model.open(e) }
        case .city: if let c = model.cities.first(where: { $0.id == v.id }) { model.focus(city: c) }
        }
    }
}

struct DataPolicyView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        List {
            Section("Evidence classes") {
                ForEach(EvidenceClass.allCases, id: \.self) { e in
                    VStack(alignment: .leading, spacing: 4) {
                        EvidenceBadge(evidence: e)
                        Text(explanation(e)).font(Theme.Fonts.caption)
                    }
                }
            }
            Section("Where the data comes from") {
                Text(model.dataset?.metadata.description ?? "").font(Theme.Fonts.caption)
                ForEach(model.dataset?.metadata.curationNotes ?? [], id: \.self) { Text($0).font(Theme.Fonts.caption) }
                Text("Curated records cite Wikipedia and UNESCO pages; sources marked \"not yet machine-checked\" have not been verified by the automated source checker. Live content (Wikipedia summaries, Commons images, Wikidata) is labelled as such and shown with its licence.")
                    .font(Theme.Fonts.caption)
                Text("AI-generated imagery, if ever shown, is always labelled: \"\(HistoricalImage.aiDisclaimer)\"")
                    .font(Theme.Fonts.caption)
            }
        }
        .navigationTitle("About the data")
    }

    private func explanation(_ e: EvidenceClass) -> String {
        switch e {
        case .documentedFact: return "Supported by primary sources, archaeology or established scholarship."
        case .interpretation: return "A reasonable reading of incomplete evidence, or a tradition/legend. Not presented as fact."
        case .speculative: return "A reconstruction or hypothesis with little direct evidence, including any AI-generated material."
        }
    }
}
