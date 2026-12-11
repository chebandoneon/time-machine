import SwiftUI
import MapKit
import SwiftData
import TimeMachineKit

/// Everything known about one place, with every claim labelled by evidence class and backed by sources.
/// Curated text comes from the bundled dataset; the Wikipedia extract and lead image are fetched live and
/// labelled as such, with licence and attribution.
struct PlaceDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let place: HistoricalPlace

    @State private var isSaved = false
    @State private var isAskPresented = false
    @State private var live = LivePlaceContent()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                LeadImageView(state: live.image)
                if let year = model.selectedYear { stateInSelectedYear(year) }

                section("Overview") { Text(place.summary).font(Theme.Fonts.body) }
                section("Why it matters") { Text(place.significance).font(Theme.Fonts.body) }
                if let architecture = place.architecture, !architecture.isEmpty {
                    section("Architecture") { Text(architecture).font(Theme.Fonts.body) }
                }
                if !place.phases.isEmpty {
                    section("How it changed") { EvolutionTimelineView(place: place, highlightYear: model.selectedYear) }
                }
                if !place.people.isEmpty {
                    section("People") {
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach(place.people, id: \.name) { person in
                                HStack(alignment: .firstTextBaseline) {
                                    VStack(alignment: .leading) {
                                        Text(person.name).font(Theme.Fonts.body.weight(.medium))
                                        Text(person.role).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                                    }
                                    Spacer()
                                    EvidenceBadge(evidence: person.evidence, compact: true)
                                }
                            }
                        }
                    }
                }
                let events = relatedEvents
                if !events.isEmpty {
                    section("Events here") {
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach(events) { event in
                                Button { dismiss(); model.open(event) } label: { EventRow(event: event) }.buttonStyle(.plain)
                            }
                        }
                    }
                }
                section("Location") { locationSection }
                WikipediaExtractView(state: live.summary)
                section("Sources") { SourceList(sources: place.sources) }
                ProvenanceTag(provenance: place.provenance)
            }
            .padding(16)
        }
        .background(Theme.Colors.paper)
        .navigationTitle(place.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            ToolbarItemGroup(placement: .primaryAction) {
                Button { isAskPresented = true } label: { Image(systemName: "text.bubble") }
                    .accessibilityLabel("Ask about this place")
                Button {
                    LibraryStore(context: context).toggleSaved(place, cityName: model.cityName(for: place))
                    isSaved.toggle()
                } label: { Image(systemName: isSaved ? "bookmark.fill" : "bookmark") }
                    .accessibilityLabel(isSaved ? "Remove from saved" : "Save place")
            }
        }
        .sheet(isPresented: $isAskPresented) { NavigationStack { AssistantView(placeId: place.id) } }
        .task {
            let store = LibraryStore(context: context)
            isSaved = store.isSaved(place.id)
            store.recordVisit(kind: .place, id: place.id, title: place.name, year: model.selectedYear)
            if model.preferences.loadOnlineImages { await live.load(place: place, service: model.wikimedia) }
            else { live.markDisabled() }
        }
    }

    // MARK: Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(place.category.displayName, systemImage: place.category.symbolName)
                .font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.category(place.category))
            Text(place.name).font(Theme.Fonts.display)
            if !place.alternateNames.isEmpty {
                Text("Also: " + place.alternateNames.joined(separator: ", "))
                    .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
            HStack(spacing: 8) {
                Text(HistoricalYearFormatter.string(place.existence)).font(Theme.Fonts.headline)
                if let city = model.cityName(for: place) { Text("· \(city)").font(Theme.Fonts.headline).foregroundStyle(Theme.Colors.secondaryInk) }
            }
            HStack(spacing: 8) {
                EvidenceBadge(evidence: place.evidence)
                ConfidenceBadge(confidence: place.confidence)
            }
            HStack(spacing: 10) {
                Button {
                    dismiss()
                    if let cityId = place.cityId { model.selectedCityId = cityId; model.mapFocusRequest += 1 }
                    model.selectedYear = place.existence.start.astronomicalYear + max(1, place.existence.start.toleranceYears)
                    model.selectedTab = .explore
                } label: { Label("Show in its time", systemImage: "clock.arrow.circlepath") }
                Button {
                    dismiss()
                    model.compareSubject = place
                    model.selectedTab = .compare
                } label: { Label("Compare images", systemImage: "rectangle.split.2x1") }
            }
            .buttonStyle(.bordered).font(Theme.Fonts.caption)
        }
    }

    private func stateInSelectedYear(_ year: Int) -> some View {
        let status = TemporalClassifier.status(of: place.existence, inYear: year)
        let phase = TemporalClassifier.activePhase(of: place, inYear: year)
        let label = HistoricalYearFormatter.string(forAstronomicalYear: year)
        let text: String
        switch status {
        case .present: text = phase.map { "In \(label): \($0.title.lowercased())." } ?? "Stood here in \(label)."
        case .uncertain: text = "In \(label) its existence is uncertain: the dating is only known to the \(place.existence.start.precision.rawValue)."
        case .notYetExisting: text = "In \(label) this did not exist yet."
        case .gone: text = "By \(label) this no longer stood."
        }
        return Card {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "hourglass").foregroundStyle(Theme.Colors.accent)
                VStack(alignment: .leading, spacing: 4) {
                    Text(text).font(Theme.Fonts.body)
                    if let phase { EvidenceBadge(evidence: phase.evidence, compact: true) }
                }
            }
        }
    }

    private var locationSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Map(initialPosition: .region(MKCoordinateRegion(center: place.coordinate.clCoordinate,
                                                             latitudinalMeters: 1200, longitudinalMeters: 1200)),
                interactionModes: []) {
                if place.locationPrecision.showsUncertaintyIndicator {
                    MapCircle(center: place.coordinate.clCoordinate, radius: place.locationPrecision.uncertaintyRadiusMeters)
                        .foregroundStyle(Theme.Colors.accent.opacity(0.12))
                        .stroke(Theme.Colors.accent, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                }
                Marker(place.name, systemImage: place.category.symbolName, coordinate: place.coordinate.clCoordinate)
                    .tint(Theme.Colors.category(place.category))
            }
            .mapStyle(.standard(emphasis: .muted, pointsOfInterest: .excludingAll))
            .frame(height: 180)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            Text(place.locationPrecision.explanation).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            Text(String(format: "%.5f, %.5f", place.coordinate.latitude, place.coordinate.longitude))
                .font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                .textSelection(.enabled)
        }
    }

    private var relatedEvents: [HistoricalEvent] {
        (model.dataset?.events ?? []).filter { $0.placeId == place.id }.sorted { $0.date.start < $1.date.start }
    }

    private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionHeader(title: title.uppercased())
            content()
        }
    }
}

// MARK: - Evolution timeline

struct EvolutionTimelineView: View {
    let place: HistoricalPlace
    let highlightYear: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(place.phases.sorted { $0.range.start < $1.range.start }.enumerated()), id: \.element.id) { index, phase in
                let active = highlightYear.map { phase.range.contains(year: $0) } ?? false
                HStack(alignment: .top, spacing: 12) {
                    VStack(spacing: 0) {
                        Circle().fill(active ? Theme.Colors.accent : Theme.Colors.hairline).frame(width: 12, height: 12)
                        if index < place.phases.count - 1 {
                            Rectangle().fill(Theme.Colors.hairline).frame(width: 2).frame(maxHeight: .infinity)
                        }
                    }
                    .frame(width: 12)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(HistoricalYearFormatter.string(phase.range)).font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                        Text(phase.title).font(Theme.Fonts.headline)
                        Text(phase.summary).font(Theme.Fonts.body)
                        EvidenceBadge(evidence: phase.evidence, compact: true)
                    }
                    .padding(.bottom, 16)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

struct EventRow: View {
    let event: HistoricalEvent
    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: event.category.symbolName).foregroundStyle(Theme.Colors.accent).frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(HistoricalYearFormatter.string(event.date)).font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                Text(event.title).font(Theme.Fonts.body.weight(.medium)).foregroundStyle(Theme.Colors.ink).multilineTextAlignment(.leading)
            }
            Spacer()
            EvidenceBadge(evidence: event.evidence, compact: true)
        }
    }
}

// MARK: - Live Wikimedia content

enum Loadable<Value> {
    case idle, loading, loaded(Value), empty, failed(String), disabled
}

@MainActor
@Observable
final class LivePlaceContent {
    var summary: Loadable<WikipediaSummary> = .idle
    var image: Loadable<CommonsImageInfo> = .idle

    func markDisabled() { summary = .disabled; image = .disabled }

    func load(place: HistoricalPlace, service: WikimediaService) async {
        guard let ref = place.wikipedia else { summary = .empty; image = .empty; return }
        summary = .loading
        image = .loading
        do {
            let s = try await service.summary(for: ref)
            summary = .loaded(s)
            guard let file = s.leadImageFileName else { image = .empty; return }
            // Only show the image if Commons confirms a free licence; otherwise show nothing rather than guess.
            if let info = try await service.imageInfo(fileName: file), info.isFreelyLicensed {
                image = .loaded(info)
            } else {
                image = .empty
            }
        } catch {
            if case .loading = summary { summary = .failed(error.localizedDescription) }
            image = .failed(error.localizedDescription)
        }
    }
}

struct LeadImageView: View {
    let state: Loadable<CommonsImageInfo>

    var body: some View {
        switch state {
        case .loading:
            RoundedRectangle(cornerRadius: 14).fill(Theme.Colors.hairline.opacity(0.4)).frame(height: 220)
                .overlay(ProgressView())
        case .loaded(let info):
            VStack(alignment: .leading, spacing: 6) {
                AsyncImage(url: info.thumbnailURL ?? info.imageURL) { phase in
                    switch phase {
                    case .success(let image): image.resizable().scaledToFill()
                    case .failure: Color.secondary.opacity(0.1).overlay(Image(systemName: "photo").foregroundStyle(.secondary))
                    default: Color.secondary.opacity(0.1).overlay(ProgressView())
                    }
                }
                .frame(height: 220).frame(maxWidth: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .accessibilityLabel(info.objectName ?? "Photograph from Wikimedia Commons")
                ImageAttributionView(info: info)
            }
        case .failed:
            Label("Images unavailable offline or the service is not responding.", systemImage: "wifi.slash")
                .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
        case .idle, .empty, .disabled:
            EmptyView()
        }
    }
}

struct ImageAttributionView: View {
    let info: CommonsImageInfo
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(info.attributionLine).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            HStack(spacing: 10) {
                if let date = info.approximateYear {
                    Text("Dated \(HistoricalYearFormatter.string(date))").font(Theme.Fonts.caption)
                }
                if let page = info.descriptionPageURL { Link("Wikimedia Commons", destination: page).font(Theme.Fonts.caption) }
                if let lic = info.licenceURL { Link("Licence", destination: lic).font(Theme.Fonts.caption) }
            }
        }
    }
}

struct WikipediaExtractView: View {
    let state: Loadable<WikipediaSummary>

    var body: some View {
        switch state {
        case .loading:
            HStack { ProgressView(); Text("Loading Wikipedia summary…").font(Theme.Fonts.caption) }
        case .loaded(let s):
            Card {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Label("From Wikipedia · live", systemImage: "antenna.radiowaves.left.and.right")
                            .font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.secondaryInk)
                        Spacer()
                        EvidenceBadge(evidence: .interpretation, compact: true)
                    }
                    Text(s.extract).font(Theme.Fonts.body)
                    HStack {
                        Text("Text: \(s.licence), Wikipedia contributors").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                        Spacer()
                        if let url = s.articleURL { Link("Read article", destination: url).font(Theme.Fonts.caption) }
                    }
                }
            }
        case .failed(let message):
            Label("Wikipedia summary unavailable (\(message)). The curated record above works offline.", systemImage: "wifi.slash")
                .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
        case .idle, .empty, .disabled:
            EmptyView()
        }
    }
}
