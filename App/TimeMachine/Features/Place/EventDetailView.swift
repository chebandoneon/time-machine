import SwiftUI
import SwiftData
import TimeMachineKit

struct EventDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss
    let event: HistoricalEvent

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Label(event.category.displayName, systemImage: event.category.symbolName)
                    .font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.accent)
                Text(event.title).font(Theme.Fonts.title)
                Text(HistoricalYearFormatter.string(event.date)).font(Theme.Fonts.headline).foregroundStyle(Theme.Colors.secondaryInk)
                HStack {
                    EvidenceBadge(evidence: event.evidence)
                    ConfidenceBadge(confidence: event.confidence)
                }
                Text(event.summary).font(Theme.Fonts.body)

                if let placeId = event.placeId, let place = model.placesById[placeId] {
                    SectionHeader(title: "WHERE")
                    Button {
                        dismiss()
                        Task { @MainActor in
                            try? await Task.sleep(for: .milliseconds(350))
                            model.open(place)
                        }
                    } label: {
                        Label(place.name, systemImage: place.category.symbolName)
                    }
                    if event.locationPrecision.showsUncertaintyIndicator {
                        Text(event.locationPrecision.explanation).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                }

                Button {
                    dismiss()
                    model.showOnMap(year: event.date.start.astronomicalYear, cityId: event.cityId)
                } label: { Label("Show the city in \(HistoricalYearFormatter.string(event.date.start))", systemImage: "map") }
                    .buttonStyle(.borderedProminent)

                SectionHeader(title: "SOURCES")
                SourceList(sources: event.sources)
                ProvenanceTag(provenance: event.provenance)
            }
            .padding(16)
        }
        .background(Theme.Colors.paper)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        .task {
            LibraryStore(context: context).recordVisit(kind: .event, id: event.id, title: event.title,
                                                       year: event.date.start.astronomicalYear)
        }
    }
}
