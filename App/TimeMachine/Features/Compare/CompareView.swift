import SwiftUI
import TimeMachineKit

struct CompareView: View {
    enum Mode: String, CaseIterable, Identifiable { case periods = "Two periods", images = "Images"; var id: String { rawValue } }
    @Environment(AppModel.self) private var model
    @State private var mode: Mode = .periods

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Mode", selection: $mode) {
                    ForEach(Mode.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(16)
                switch mode {
                case .periods: PeriodCompareView()
                case .images: ImageCompareView()
                }
            }
            .background(Theme.Colors.paper)
            .navigationTitle("Compare")
            .onAppear { if model.compareSubject != nil { mode = .images } }
            .onChange(of: model.compareSubject) { _, s in if s != nil { mode = .images } }
        }
    }
}

// MARK: - Periods

struct PeriodCompareView: View {
    @Environment(AppModel.self) private var model
    @State private var earlier = 1000
    @State private var later = 1900
    private let stops = TimeStops.cityStops()

    var body: some View {
        let cityId = model.selectedCityId
        let places = (model.dataset?.places ?? []).filter { $0.cityId == cityId }
        let cmp = HistoricalQuery.compare(places: places, from: earlier, to: later)
        List {
            Section {
                Picker("City", selection: Binding(get: { model.selectedCityId ?? "" }, set: { model.selectedCityId = $0 })) {
                    ForEach(model.cities) { Text($0.name).tag($0.id) }
                }
                Picker("Earlier", selection: $earlier) { ForEach(stops, id: \.self) { Text(HistoricalYearFormatter.string(forAstronomicalYear: $0)).tag($0) } }
                Picker("Later", selection: $later) { ForEach(stops, id: \.self) { Text(HistoricalYearFormatter.string(forAstronomicalYear: $0)).tag($0) } }
            } footer: {
                if let city = model.selectedCity {
                    Text("\(city.name(inYear: cmp.earlierYear)) → \(city.name(inYear: cmp.laterYear)). Based on curated places only; absence means no record here, not proof that nothing stood.")
                }
            }
            group("Appeared", cmp.appeared, symbol: "plus.circle", color: Theme.Colors.documented)
            group("Disappeared", cmp.disappeared, symbol: "minus.circle", color: .red)
            group("Stood in both years", cmp.persisted, symbol: "equal.circle", color: Theme.Colors.secondaryInk)
            group("Uncertain in one of the years", cmp.uncertain, symbol: "questionmark.circle", color: Theme.Colors.interpretation)
        }
        .listStyle(.insetGrouped)
    }

    @ViewBuilder
    private func group(_ title: String, _ places: [HistoricalPlace], symbol: String, color: Color) -> some View {
        if !places.isEmpty {
            Section("\(title) · \(places.count)") {
                ForEach(places) { place in
                    Button { model.open(place) } label: {
                        HStack {
                            Image(systemName: symbol).foregroundStyle(color)
                            VStack(alignment: .leading) {
                                Text(place.name).foregroundStyle(Theme.Colors.ink)
                                Text(HistoricalYearFormatter.string(place.existence)).font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                            }
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Images

/// Before/after comparison using freely licensed Wikimedia Commons images. The app does not pair
/// images automatically as "the same view": the user picks both, and each shows its own date and
/// attribution. AI reconstructions are never mixed in here.
struct ImageCompareView: View {
    enum Style: String, CaseIterable, Identifiable { case slider = "Slider", sideBySide = "Side by side", overlay = "Overlay"; var id: String { rawValue } }
    enum LoadState { case idle, loading, loaded, failed(String) }

    @Environment(AppModel.self) private var model
    @State private var subject: HistoricalPlace?
    @State private var images: [CommonsImageInfo] = []
    @State private var state: LoadState = .idle
    @State private var before: CommonsImageInfo?
    @State private var after: CommonsImageInfo?
    @State private var style: Style = .slider
    @State private var split: Double = 0.5
    @State private var opacity: Double = 0.5

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Menu {
                    ForEach(model.dataset?.places.sorted { $0.name < $1.name } ?? []) { p in
                        Button(p.name) { choose(p) }
                    }
                } label: {
                    Label(subject?.name ?? "Choose a place", systemImage: "building.columns")
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.bordered)

                content
            }
            .padding(.horizontal, 16)
        }
        .onAppear { if let s = model.compareSubject { choose(s) } }
        .onChange(of: model.compareSubject) { _, s in if let s { choose(s) } }
    }

    @ViewBuilder private var content: some View {
        switch state {
        case .idle:
            ContentUnavailableView("Pick a place", systemImage: "rectangle.split.2x1",
                                   description: Text("Choose a place to find freely licensed photographs and drawings on Wikimedia Commons, then pick an earlier and a later one."))
        case .loading:
            ProgressView("Searching Wikimedia Commons…").frame(maxWidth: .infinity).padding(.top, 40)
        case .failed(let message):
            ContentUnavailableView {
                Label("Images unavailable", systemImage: "wifi.slash")
            } description: { Text(message) } actions: {
                if let subject { Button("Try again") { choose(subject) } }
            }
        case .loaded:
            if images.count < 2 {
                ContentUnavailableView("Not enough images", systemImage: "photo.on.rectangle",
                                       description: Text("Fewer than two freely licensed images were found for this place."))
            } else {
                comparison
                picker(title: "Earlier image", selection: $before)
                picker(title: "Later image", selection: $after)
                Text("Images are found by search and chosen by you; check they show the same view before drawing conclusions. Dates come from the file's metadata and may be the upload or scan date.")
                    .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
        }
    }

    @ViewBuilder private var comparison: some View {
        if let before, let after {
            Picker("Style", selection: $style) { ForEach(Style.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
            Group {
                switch style {
                case .slider:
                    BeforeAfterSlider(before: before.thumbnailURL ?? before.imageURL, after: after.thumbnailURL ?? after.imageURL, split: $split)
                case .sideBySide:
                    HStack(spacing: 4) {
                        RemoteImage(url: before.thumbnailURL ?? before.imageURL)
                        RemoteImage(url: after.thumbnailURL ?? after.imageURL)
                    }
                case .overlay:
                    ZStack {
                        RemoteImage(url: before.thumbnailURL ?? before.imageURL)
                        RemoteImage(url: after.thumbnailURL ?? after.imageURL).opacity(opacity)
                    }
                }
            }
            .frame(height: 260)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(alignment: .topLeading) { yearTag(before) }
            .overlay(alignment: .topTrailing) { yearTag(after) }
            if style == .overlay {
                Slider(value: $opacity, in: 0...1) { Text("Later image opacity") }
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("EARLIER").font(Theme.Fonts.overline)
                ImageAttributionView(info: before)
                Text("LATER").font(Theme.Fonts.overline)
                ImageAttributionView(info: after)
            }
        }
    }

    private func yearTag(_ info: CommonsImageInfo) -> some View {
        Text(info.approximateYear.map { HistoricalYearFormatter.string($0) } ?? "Date unknown")
            .font(Theme.Fonts.caption.weight(.semibold)).padding(.horizontal, 8).padding(.vertical, 4)
            .background(.ultraThinMaterial, in: Capsule()).padding(8)
    }

    private func picker(title: String, selection: Binding<CommonsImageInfo?>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title.uppercased()).font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.accent)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(images, id: \.fileName) { info in
                        Button { selection.wrappedValue = info } label: {
                            VStack(spacing: 2) {
                                RemoteImage(url: info.thumbnailURL ?? info.imageURL).frame(width: 96, height: 72).clipShape(RoundedRectangle(cornerRadius: 8))
                                    .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(selection.wrappedValue?.fileName == info.fileName ? Theme.Colors.accent : .clear, lineWidth: 3))
                                Text(info.approximateYear.map { HistoricalYearFormatter.string($0) } ?? "?").font(Theme.Fonts.caption)
                            }
                        }
                        .accessibilityLabel("\(info.objectName ?? info.fileName), \(info.approximateYear.map { HistoricalYearFormatter.string($0) } ?? "date unknown")")
                    }
                }
            }
        }
    }

    private func choose(_ place: HistoricalPlace) {
        subject = place
        model.compareSubject = nil
        guard model.preferences.loadOnlineImages else {
            state = .failed("Online images are turned off in Profile → Preferences.")
            return
        }
        state = .loading
        before = nil; after = nil
        Task {
            do {
                let query = place.wikipedia?.title ?? place.name
                let found = try await model.wikimedia.searchImages(query, limit: 30)
                // Oldest first; undated images go last.
                images = found.sorted { ($0.approximateYear?.astronomicalYear ?? Int.max) < ($1.approximateYear?.astronomicalYear ?? Int.max) }
                before = images.first
                after = images.count > 1 ? images.last(where: { $0.approximateYear != nil }) ?? images.last : nil
                if before?.fileName == after?.fileName { after = images.count > 1 ? images[1] : nil }
                state = .loaded
            } catch {
                state = .failed(error.localizedDescription)
            }
        }
    }
}

struct RemoteImage: View {
    let url: URL
    var body: some View {
        AsyncImage(url: url) { phase in
            switch phase {
            case .success(let image): image.resizable().scaledToFill()
            case .failure: Color.secondary.opacity(0.15).overlay(Image(systemName: "photo").foregroundStyle(.secondary))
            default: Color.secondary.opacity(0.1).overlay(ProgressView())
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
    }
}

/// Drag the divider to reveal the earlier image (left) over the later image (right).
struct BeforeAfterSlider: View {
    let before: URL
    let after: URL
    @Binding var split: Double

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                RemoteImage(url: after)
                RemoteImage(url: before)
                    .mask(alignment: .leading) { Rectangle().frame(width: geo.size.width * split) }
                Rectangle().fill(.white).frame(width: 3)
                    .overlay(Circle().fill(.white).frame(width: 30, height: 30)
                        .overlay(Image(systemName: "arrow.left.and.right").font(.caption.bold()).foregroundStyle(.black)))
                    .offset(x: geo.size.width * split - 1.5)
            }
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { v in
                split = min(1, max(0, v.location.x / geo.size.width))
            })
        }
        .accessibilityElement()
        .accessibilityLabel("Before and after comparison")
        .accessibilityValue("\(Int(split * 100)) percent earlier image")
        .accessibilityAdjustableAction { dir in
            split = dir == .increment ? min(1, split + 0.1) : max(0, split - 0.1)
        }
    }
}
