import SwiftUI
import TimeMachineKit

/// The global timeline: 3000 BCE to today. For the chosen year it shows the era, the civilizations
/// active then (by region, as text: no invented borders), the four cities' rulers, and events.
struct HistoryTimelineView: View {
    @Environment(AppModel.self) private var model
    @State private var year: Int? = 1000

    private var y: Int { year ?? HistoricalNow.year }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    TimeSliderView(year: $year)
                    eraSection
                    PeriodBar(periods: model.dataset?.periods ?? [], year: y)
                    civilizationsSection
                    citiesSection
                    eventsSection
                }
                .padding(16)
            }
            .background(Theme.Colors.paper)
            .navigationTitle("Timeline")
            .onAppear { if year == nil { year = 1000 } }
        }
    }

    private var eraSection: some View {
        let periods = (model.dataset?.periods ?? []).filter { $0.range.contains(year: y) }
        return VStack(alignment: .leading, spacing: 8) {
            SectionHeader(title: "ERA")
            if periods.isEmpty {
                Text("No curated period covers this year.").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
            ForEach(periods) { p in
                Card {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(p.name).font(Theme.Fonts.headline)
                            Spacer()
                            Text(p.region).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                        }
                        Text(HistoricalYearFormatter.string(p.range)).font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                        Text(p.summary).font(Theme.Fonts.body)
                    }
                }
            }
        }
    }

    private var civilizationsSection: some View {
        let active = (model.dataset?.civilizations ?? []).filter { $0.range.contains(year: y) }
        let byRegion = Dictionary(grouping: active.flatMap { c in c.regions.map { ($0, c) } }, by: { $0.0 })
        return VStack(alignment: .leading, spacing: 8) {
            SectionHeader(title: "ACTIVE CIVILIZATIONS · \(active.count)")
            if active.isEmpty {
                Text("No curated civilization record for this year.").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
            ForEach(Civilization.Region.allCases.filter { byRegion[$0] != nil }, id: \.self) { region in
                VStack(alignment: .leading, spacing: 6) {
                    Text(region.displayName).font(Theme.Fonts.caption.weight(.semibold)).foregroundStyle(Theme.Colors.secondaryInk)
                    ForEach(byRegion[region]!.map { $0.1 }) { civ in
                        CivilizationRow(civilization: civ)
                    }
                }
            }
            Text("Extents are described in words. Time Machine does not draw historical borders it cannot source.")
                .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
        }
    }

    private var citiesSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionHeader(title: "THE CITIES IN \(HistoricalYearFormatter.string(forAstronomicalYear: y).uppercased())")
            ForEach(model.cities) { city in
                Button { model.showOnMap(year: y, cityId: city.id) } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(city.name(inYear: y)).font(Theme.Fonts.body.weight(.medium)).foregroundStyle(Theme.Colors.ink)
                            Text(city.control(inYear: y).map(\.polity).joined(separator: " / ").nilIfEmpty ?? "No record")
                                .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                        }
                        Spacer()
                        Image(systemName: "map").foregroundStyle(Theme.Colors.accent)
                    }
                }
                .accessibilityHint("Shows \(city.name) on the map in this year")
            }
        }
    }

    private var eventsSection: some View {
        let window = max(25, Int(Double(abs(HistoricalNow.year - y)) * 0.05))
        let events = (model.dataset?.events ?? [])
            .filter { abs($0.date.start.astronomicalYear - y) <= window || $0.date.contains(year: y) }
            .sorted { $0.date.start < $1.date.start }
        return VStack(alignment: .leading, spacing: 8) {
            SectionHeader(title: "EVENTS WITHIN ±\(window) YEARS")
            if events.isEmpty {
                Text("No curated events near this year.").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
            ForEach(events) { e in
                Button { model.open(e) } label: { EventRow(event: e) }.buttonStyle(.plain)
            }
        }
    }
}

struct CivilizationRow: View {
    let civilization: Civilization
    @State private var expanded = false
    var body: some View {
        DisclosureGroup(isExpanded: $expanded) {
            VStack(alignment: .leading, spacing: 6) {
                Text(civilization.summary).font(Theme.Fonts.body)
                Text("Extent: \(civilization.geographicalExtent)").font(Theme.Fonts.caption)
                if let capital = civilization.capitalName { Text("Capital: \(capital)").font(Theme.Fonts.caption) }
                EvidenceBadge(evidence: civilization.evidence, compact: true)
                SourceList(sources: civilization.sources)
            }
            .padding(.top, 4)
        } label: {
            HStack {
                Text(civilization.name).font(Theme.Fonts.body.weight(.medium))
                Spacer()
                Text(HistoricalYearFormatter.string(civilization.range)).font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
            }
        }
        .tint(Theme.Colors.ink)
    }
}

/// Horizontal band of periods on the global time scale with a marker at the selected year.
struct PeriodBar: View {
    let periods: [HistoricalPeriod]
    let year: Int
    private let scale = TimeScale.global()

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            ZStack(alignment: .topLeading) {
                ForEach(Array(periods.enumerated()), id: \.element.id) { i, p in
                    let x0 = scale.position(for: p.range.start.astronomicalYear) * w
                    let x1 = scale.position(for: p.range.endYear) * w
                    RoundedRectangle(cornerRadius: 3)
                        .fill(Theme.Colors.accent.opacity(p.range.contains(year: year) ? 0.55 : 0.18))
                        .frame(width: max(2, x1 - x0), height: 8)
                        .offset(x: x0, y: CGFloat(i % 3) * 11)
                }
                Rectangle().fill(Theme.Colors.ink).frame(width: 2, height: 36)
                    .offset(x: scale.position(for: year) * w - 1)
            }
        }
        .frame(height: 36)
        .accessibilityHidden(true)
    }
}

extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
