import SwiftUI
import TimeMachineKit

struct DiscoverView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    SectionHeader(title: "COLLECTIONS")
                    ForEach(model.dataset?.collections ?? []) { collection in
                        NavigationLink(value: collection) { CollectionCard(collection: collection) }
                            .buttonStyle(.plain)
                    }
                    SectionHeader(title: "BY CATEGORY")
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], spacing: 10) {
                        ForEach(PlaceCategory.allCases) { category in
                            let count = (model.dataset?.places ?? []).filter { $0.allCategories.contains(category) }.count
                            NavigationLink(value: category) {
                                VStack(alignment: .leading, spacing: 6) {
                                    Image(systemName: category.symbolName).font(.title3).foregroundStyle(Theme.Colors.category(category))
                                    Text(category.displayName).font(Theme.Fonts.body.weight(.medium)).foregroundStyle(Theme.Colors.ink)
                                    Text("\(count) place\(count == 1 ? "" : "s")").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                                }
                                .padding(12).frame(maxWidth: .infinity, minHeight: 96, alignment: .topLeading)
                                .background(Theme.Colors.card, in: RoundedRectangle(cornerRadius: 12))
                                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.Colors.hairline, lineWidth: 0.5))
                            }
                            .disabled(count == 0)
                            .opacity(count == 0 ? 0.5 : 1)
                        }
                    }
                }
                .padding(16)
            }
            .background(Theme.Colors.paper)
            .navigationTitle("Discover")
            .navigationDestination(for: EditorialCollection.self) { CollectionDetailView(collection: $0) }
            .navigationDestination(for: PlaceCategory.self) { CategoryListView(category: $0) }
        }
    }
}

struct CollectionCard: View {
    let collection: EditorialCollection
    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 6) {
                Text(collection.theme.uppercased()).font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.accent)
                Text(collection.title).font(Theme.Fonts.title).foregroundStyle(Theme.Colors.ink)
                Text(collection.subtitle).font(Theme.Fonts.body).foregroundStyle(Theme.Colors.secondaryInk)
                Text("\(collection.items.count) stops").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
        }
    }
}

struct CollectionDetailView: View {
    @Environment(AppModel.self) private var model
    let collection: EditorialCollection

    var body: some View {
        List {
            Section { Text(collection.subtitle).font(Theme.Fonts.body) }
            Section("Stops") {
                ForEach(Array(collection.items.enumerated()), id: \.offset) { _, item in
                    switch item.kind {
                    case .place:
                        if let place = model.placesById[item.id] {
                            Button { model.open(place) } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    Label(place.name, systemImage: place.category.symbolName).foregroundStyle(Theme.Colors.ink)
                                    Text([model.cityName(for: place), HistoricalYearFormatter.string(place.existence)].compactMap { $0 }.joined(separator: " · "))
                                        .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                                    if let note = item.note { Text(note).font(Theme.Fonts.caption) }
                                }
                            }
                        }
                    case .event:
                        if let event = model.eventsById[item.id] {
                            Button { model.open(event) } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    EventRow(event: event)
                                    if let note = item.note { Text(note).font(Theme.Fonts.caption) }
                                }
                            }
                        }
                    }
                }
            }
        }
        .navigationTitle(collection.title)
    }
}

struct CategoryListView: View {
    @Environment(AppModel.self) private var model
    let category: PlaceCategory

    var body: some View {
        let places = (model.dataset?.places ?? []).filter { $0.allCategories.contains(category) }
            .sorted { $0.existence.start < $1.existence.start }
        List(places) { place in
            Button { model.open(place) } label: {
                HStack {
                    VStack(alignment: .leading) {
                        Text(place.name).foregroundStyle(Theme.Colors.ink)
                        Text([model.cityName(for: place), HistoricalYearFormatter.string(place.existence)].compactMap { $0 }.joined(separator: " · "))
                            .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                    Spacer()
                    EvidenceBadge(evidence: place.evidence, compact: true)
                }
            }
        }
        .navigationTitle(category.displayName)
        .toolbar {
            Button("Show on map") {
                model.filter.categories = [category]
                model.selectedYear = nil
                model.selectedTab = .explore
            }
        }
    }
}
