import SwiftUI
import TimeMachineKit

/// Local, offline search across cities, places (incl. historical names) and events.
struct SearchView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private var results: [SearchResult] {
        guard let index = model.searchIndex, !query.trimmingCharacters(in: .whitespaces).isEmpty else { return [] }
        return index.search(query)
    }

    var body: some View {
        NavigationStack {
            List {
                if query.isEmpty {
                    Section("Cities with curated data") {
                        ForEach(model.cities) { city in
                            Button { select(.city(city)) } label: { cityRow(city) }
                        }
                    }
                } else if results.isEmpty {
                    ContentUnavailableView.search(text: query)
                } else {
                    ForEach(results) { result in
                        Button { select(result.kind) } label: { row(result) }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always),
                        prompt: "Zurich, Hagia Sophia, Serdica, 1453…")
            .navigationTitle("Search")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
    }

    @ViewBuilder private func row(_ result: SearchResult) -> some View {
        switch result.kind {
        case .city(let c): cityRow(c)
        case .place(let p):
            Label {
                VStack(alignment: .leading) {
                    Text(p.name).foregroundStyle(Theme.Colors.ink)
                    Text([model.cityName(for: p), HistoricalYearFormatter.string(p.existence)].compactMap { $0 }.joined(separator: " · "))
                        .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                }
            } icon: { Image(systemName: p.category.symbolName).foregroundStyle(Theme.Colors.category(p.category)) }
        case .event(let e):
            Label {
                VStack(alignment: .leading) {
                    Text(e.title).foregroundStyle(Theme.Colors.ink)
                    Text(HistoricalYearFormatter.string(e.date)).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                }
            } icon: { Image(systemName: e.category.symbolName).foregroundStyle(Theme.Colors.accent) }
        }
    }

    private func cityRow(_ c: City) -> some View {
        Label {
            VStack(alignment: .leading) {
                Text(c.name).foregroundStyle(Theme.Colors.ink)
                Text(c.country).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
        } icon: { Image(systemName: "building.columns").foregroundStyle(Theme.Colors.accent) }
    }

    private func select(_ kind: SearchResult.Kind) {
        dismiss()
        switch kind {
        case .city(let c): model.focus(city: c)
        case .place(let p):
            if let cityId = p.cityId { model.selectedCityId = cityId; model.mapFocusRequest += 1 }
            model.open(p)
        case .event(let e):
            model.showOnMap(year: e.date.start.astronomicalYear, cityId: e.cityId)
            model.open(e)
        }
    }
}

struct FilterSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Form {
                Section {
                    ForEach(PlaceCategory.allCases) { category in
                        Toggle(isOn: Binding(
                            get: { model.filter.categories.contains(category) },
                            set: { on in
                                if on { model.filter.categories.insert(category) } else { model.filter.categories.remove(category) }
                            })) {
                            Label(category.displayName, systemImage: category.symbolName)
                        }
                    }
                } header: { Text("Categories") } footer: { Text("No category selected shows everything.") }

                Section {
                    Picker("Show evidence up to", selection: $model.filter.weakestEvidence) {
                        Text("Documented facts only").tag(EvidenceClass.documentedFact)
                        Text("Include interpretation").tag(EvidenceClass.interpretation)
                        Text("Include speculative").tag(EvidenceClass.speculative)
                    }
                    Toggle("Show places with uncertain dates", isOn: $model.preferences.showUncertainDates)
                    Toggle("Only lost / vanished places", isOn: $model.filter.onlyLost)
                } header: { Text("Evidence") } footer: {
                    Text("Places whose existence in the selected year cannot be confirmed from their dating precision are drawn with dashed outlines.")
                }

                Section("Events") {
                    Stepper("Show events within ±\(model.preferences.eventWindowYears) years",
                            value: $model.preferences.eventWindowYears, in: 0...200, step: 5)
                }

                Section {
                    Button("Reset filters", role: .destructive) {
                        model.filter = HistoricalFilter()
                        model.preferences.showUncertainDates = true
                    }
                }
            }
            .navigationTitle("Filters")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

/// "What stood here?" — curated records near the user's location, plus (online) Wikidata items with
/// an inception date, clearly labelled as live external data that has not been curated.
struct NearbyView: View {
    @Environment(AppModel.self) private var model
    let point: GeoCoordinate

    enum LiveState { case idle, loading, loaded([WikidataNearbyItem]), failed(String) }
    @State private var live: LiveState = .idle

    var body: some View {
        let curated = HistoricalQuery.places(near: point, radiusMeters: 1500, in: model.dataset?.places ?? [])
        NavigationStack {
            List {
                Section {
                    if curated.isEmpty {
                        Text("No curated places within 1.5 km. Curated data currently covers Zurich, Sofia, Rome and Istanbul.")
                            .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                    ForEach(curated.map { NearbyPlace(place: $0.place, distance: $0.distance) }) { item in
                        Button { model.open(item.place) } label: {
                            HStack {
                                Image(systemName: item.place.category.symbolName).foregroundStyle(Theme.Colors.category(item.place.category))
                                VStack(alignment: .leading) {
                                    Text(item.place.name).foregroundStyle(Theme.Colors.ink)
                                    Text(HistoricalYearFormatter.string(item.place.existence)).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                                }
                                Spacer()
                                Text(distance(item.distance)).font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                            }
                        }
                    }
                } header: { Text("Curated places nearby") }

                Section {
                    switch live {
                    case .idle:
                        Button("Look up Wikidata (online)") { Task { await loadLive() } }
                    case .loading:
                        HStack { ProgressView(); Text("Querying Wikidata…") }
                    case .failed(let message):
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Wikidata is unavailable: \(message)").font(Theme.Fonts.caption)
                            Button("Try again") { Task { await loadLive() } }
                        }
                    case .loaded(let items):
                        if items.isEmpty { Text("No dated items found nearby.").font(Theme.Fonts.caption) }
                        ForEach(items) { item in
                            VStack(alignment: .leading, spacing: 2) {
                                if let url = item.articleURL { Link(item.label, destination: url) } else { Text(item.label) }
                                Text(["Inception " + (item.inception.map { HistoricalYearFormatter.string($0) } ?? "unknown"), item.id].joined(separator: " · "))
                                    .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                            }
                        }
                    }
                } header: { Text("Live from Wikidata") } footer: {
                    Text("Live external data (CC0), not curated or classified by Time Machine. Your location is sent to Wikidata only as rounded coordinates in this query.")
                }
            }
            .navigationTitle("What stood here?")
            .navigationBarTitleDisplayMode(.inline)
        }
    }

    private func loadLive() async {
        live = .loading
        // Round to ~100 m so the exact position is never sent.
        let rounded = GeoCoordinate(latitude: (point.latitude * 1000).rounded() / 1000, longitude: (point.longitude * 1000).rounded() / 1000)
        do {
            live = .loaded(try await model.wikimedia.nearbyHistoricalItems(around: rounded, radiusKm: 1, limit: 40))
        } catch {
            live = .failed(error.localizedDescription)
        }
    }

    private func distance(_ m: Double) -> String { m < 1000 ? "\(Int(m.rounded())) m" : String(format: "%.1f km", m / 1000) }
}

struct NearbyPlace: Identifiable {
    let place: HistoricalPlace
    let distance: Double
    var id: String { place.id }
}
