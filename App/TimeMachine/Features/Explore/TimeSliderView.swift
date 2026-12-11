import SwiftUI
import TimeMachineKit

/// The signature control: drag through ~5,000 years on a non-linear scale, or jump to a stop.
/// `year == nil` means "all periods".
struct TimeSliderView: View {
    @Binding var year: Int?
    @State private var position: Double = 1
    @State private var isDragging = false
    private let scale = TimeScale.global()
    private let stops = TimeStops.cityStops()

    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(year.map { HistoricalYearFormatter.string(forAstronomicalYear: $0) } ?? "All periods")
                        .font(Theme.Fonts.year)
                        .contentTransition(.numericText())
                        .animation(.snappy, value: year)
                        .accessibilityAddTraits(.updatesFrequently)
                    if let year, let era = eraName(for: year) {
                        Text(era).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                }
                Spacer()
                Button(year == nil ? "By year" : "All periods") {
                    withAnimation { year = year == nil ? scale.year(at: position) : nil }
                }
                .font(Theme.Fonts.caption.weight(.semibold))
                .buttonStyle(.bordered)
            }

            Slider(value: $position, in: 0...1, onEditingChanged: { editing in
                isDragging = editing
            })
            .tint(Theme.Colors.accent)
            .disabled(year == nil)
            .onChange(of: position) { _, p in
                guard year != nil else { return }
                let snapped = scale.snapped(scale.year(at: p))
                if snapped != year {
                    year = snapped
                    if isDragging { UISelectionFeedbackGenerator().selectionChanged() }
                }
            }
            .accessibilityLabel("Year")
            .accessibilityValue(year.map { HistoricalYearFormatter.string(forAstronomicalYear: $0) } ?? "All periods")
            .accessibilityAdjustableAction { direction in
                guard let y = year else { return }
                let next: Int?
                switch direction {
                case .increment: next = stops.first { $0 > y }
                case .decrement: next = stops.last { $0 < y }
                @unknown default: next = nil
                }
                if let next { jump(to: next) }
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(stops, id: \.self) { stop in
                        Button(label(for: stop)) { jump(to: stop) }
                            .font(Theme.Fonts.caption.monospacedDigit())
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .foregroundStyle(year == stop ? Color.white : Theme.Colors.ink)
                            .background(year == stop ? AnyShapeStyle(Theme.Colors.accent) : AnyShapeStyle(Theme.Colors.hairline.opacity(0.4)), in: Capsule())
                    }
                }
            }
        }
        .padding(14)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .onAppear { if let year { position = scale.position(for: year) } }
        .onChange(of: year) { _, newYear in
            // Keep the thumb in sync when the year is set elsewhere (stops, Timeline tab, collections).
            if let newYear, !isDragging { position = scale.position(for: newYear) }
        }
    }

    private func jump(to stop: Int) {
        withAnimation(.easeInOut(duration: 0.3)) {
            year = stop
            position = scale.position(for: stop)
        }
    }

    private func label(for stop: Int) -> String {
        stop <= 0 ? HistoricalYearFormatter.string(forAstronomicalYear: stop) : (stop < 1000 ? "\(stop) CE" : "\(stop)")
    }

    @Environment(AppModel.self) private var model
    private func eraName(for year: Int) -> String? {
        model.dataset?.periods
            .filter { $0.range.contains(year: year) && $0.region != "Global" }
            .max { $0.range.start < $1.range.start }?.name
    }
}
