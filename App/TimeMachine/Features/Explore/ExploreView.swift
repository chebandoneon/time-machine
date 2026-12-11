import SwiftUI
import MapKit
import TimeMachineKit

extension GeoCoordinate {
    var clCoordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: latitude, longitude: longitude) }
}

struct ExploreView: View {
    @Environment(AppModel.self) private var model
    @State private var camera: MapCameraPosition = .automatic
    @State private var isSearchPresented = false
    @State private var isFilterPresented = false
    @State private var isNearbyPresented = false
    @State private var location = LocationService()

    var body: some View {
        @Bindable var model = model
        ZStack(alignment: .top) {
            map
                .ignoresSafeArea(edges: .top)
            topBar
                .padding(.horizontal, 12)
                .padding(.top, 4)
        }
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 8) {
                CityContextCard()
                TimeSliderView(year: $model.selectedYear)
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 6)
        }
        .onAppear { focusOnSelectedCity(animated: false) }
        .onChange(of: model.mapFocusRequest) { focusOnSelectedCity(animated: true) }
        .onChange(of: location.state) { _, newValue in
            if case .located(let c) = newValue {
                withAnimation(.easeInOut(duration: 0.8)) {
                    camera = .region(MKCoordinateRegion(center: c.clCoordinate, latitudinalMeters: 1400, longitudinalMeters: 1400))
                }
                isNearbyPresented = true
            }
        }
        .sheet(isPresented: $isSearchPresented) { SearchView() }
        .sheet(isPresented: $isFilterPresented) { FilterSheet().presentationDetents([.medium, .large]) }
        .sheet(isPresented: $isNearbyPresented) {
            if case .located(let c) = location.state {
                NearbyView(point: c).presentationDetents([.medium, .large])
            }
        }
    }

    // MARK: Map

    private var map: some View {
        Map(position: $camera) {
            if model.preferences.showUncertaintyCircles {
                ForEach(model.visibleSnapshots.filter { $0.place.locationPrecision.showsUncertaintyIndicator }) { snap in
                    MapCircle(center: snap.place.coordinate.clCoordinate,
                              radius: snap.place.locationPrecision.uncertaintyRadiusMeters)
                        .foregroundStyle(Theme.Colors.category(snap.place.category).opacity(0.08))
                        .stroke(Theme.Colors.category(snap.place.category).opacity(0.35),
                                style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
                }
            }
            ForEach(model.visibleSnapshots) { snap in
                Annotation(snap.place.name, coordinate: snap.place.coordinate.clCoordinate, anchor: .center) {
                    PlaceMarker(snapshot: snap)
                        .onTapGesture { model.open(snap.place) }
                }
                .annotationTitles(.hidden)
            }
            if model.preferences.showEvents {
                ForEach(model.visibleEvents) { event in
                    if let c = model.coordinate(of: event) {
                        Annotation(event.title, coordinate: c.clCoordinate, anchor: .bottom) {
                            EventMarker(event: event)
                                .onTapGesture { model.open(event) }
                        }
                        .annotationTitles(.hidden)
                    }
                }
            }
            UserAnnotation()
        }
        .mapStyle(mapStyle)
        .mapControls {
            MapCompass()
            MapScaleView()
        }
        .animation(.easeInOut(duration: 0.35), value: model.selectedYear)
    }

    private var mapStyle: MapStyle {
        switch model.preferences.mapLayer {
        case .atlas: return .standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll)
        case .modern: return .standard(elevation: .realistic, pointsOfInterest: .including([.museum, .park, .publicTransport]))
        case .satellite: return .imagery(elevation: .realistic)
        }
    }

    private func focusOnSelectedCity(animated: Bool) {
        guard let city = model.selectedCity else { return }
        let region = MKCoordinateRegion(center: city.coordinate.clCoordinate,
                                        latitudinalMeters: city.viewSpanMeters, longitudinalMeters: city.viewSpanMeters)
        if animated {
            withAnimation(.easeInOut(duration: 1.0)) { camera = .region(region) }
        } else {
            camera = .region(region)
        }
    }

    // MARK: Top bar

    private var topBar: some View {
        @Bindable var model = model
        return VStack(spacing: 8) {
            HStack(spacing: 8) {
                Button { isSearchPresented = true } label: {
                    HStack {
                        Image(systemName: "magnifyingglass")
                        Text("Search cities, places, events").lineLimit(1)
                        Spacer()
                    }
                    .font(Theme.Fonts.body)
                    .foregroundStyle(Theme.Colors.secondaryInk)
                    .padding(.horizontal, 14).frame(height: 44)
                    .background(.regularMaterial, in: Capsule())
                }
                .accessibilityLabel("Search")

                Button { isFilterPresented = true } label: {
                    Image(systemName: "line.3.horizontal.decrease")
                        .frame(width: 44, height: 44)
                        .background(.regularMaterial, in: Circle())
                        .overlay(alignment: .topTrailing) {
                            if model.filter.activeConstraintCount > 0 {
                                Text("\(model.filter.activeConstraintCount)")
                                    .font(.caption2.bold()).foregroundStyle(.white)
                                    .padding(4).background(Theme.Colors.accent, in: Circle())
                            }
                        }
                }
                .accessibilityLabel("Filters")
            }
            HStack(spacing: 8) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(model.cities) { city in
                            Button(city.name) { model.focus(city: city) }
                                .font(Theme.Fonts.caption.weight(.semibold))
                                .padding(.horizontal, 12).padding(.vertical, 7)
                                .foregroundStyle(model.selectedCityId == city.id ? Color.white : Theme.Colors.ink)
                                .background(model.selectedCityId == city.id ? AnyShapeStyle(Theme.Colors.accent) : AnyShapeStyle(.regularMaterial), in: Capsule())
                        }
                    }
                }
                Menu {
                    Picker("Map layer", selection: $model.preferences.mapLayer) {
                        ForEach(Preferences.MapLayer.allCases) { Text($0.title).tag($0) }
                    }
                    Toggle("Uncertainty circles", isOn: $model.preferences.showUncertaintyCircles)
                    Toggle("Historical events", isOn: $model.preferences.showEvents)
                } label: {
                    Image(systemName: "square.3.layers.3d").frame(width: 36, height: 36).background(.regularMaterial, in: Circle())
                }
                .accessibilityLabel("Map layers")
                Button { location.requestLocation() } label: {
                    Image(systemName: location.state == .requesting ? "location.fill" : "location")
                        .frame(width: 36, height: 36).background(.regularMaterial, in: Circle())
                }
                .accessibilityLabel("What stood here? Use my location")
                Button { model.isAssistantPresented = true } label: {
                    Image(systemName: "text.bubble").frame(width: 36, height: 36).background(.regularMaterial, in: Circle())
                }
                .accessibilityLabel("Ask the historian")
            }
            if location.state == .denied {
                Text("Location access is off. Enable it in Settings to explore what stood where you are.")
                    .font(Theme.Fonts.caption).padding(8).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 10))
            } else if case .failed(let message) = location.state {
                Text("Could not get your location: \(message)")
                    .font(Theme.Fonts.caption).padding(8).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 10))
            }
        }
    }
}

// MARK: - Markers

struct PlaceMarker: View {
    let snapshot: PlaceSnapshot

    var body: some View {
        let color = Theme.Colors.category(snapshot.place.category)
        let uncertain = snapshot.status == .uncertain
        ZStack {
            Circle()
                .fill(snapshot.place.isLost ? AnyShapeStyle(Theme.Colors.card) : AnyShapeStyle(color))
                .frame(width: 30, height: 30)
            Circle()
                .strokeBorder(color, style: StrokeStyle(lineWidth: 2, dash: uncertain ? [3, 2] : []))
                .frame(width: 30, height: 30)
            Image(systemName: snapshot.place.category.symbolName)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(snapshot.place.isLost ? color : .white)
        }
        .opacity(uncertain ? 0.7 : 1)
        .shadow(color: .black.opacity(0.18), radius: 2, y: 1)
        .contentShape(Circle().inset(by: -8))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(snapshot.place.name), \(snapshot.place.category.displayName)\(uncertain ? ", date uncertain in this year" : "")")
        .accessibilityAddTraits(.isButton)
    }
}

struct EventMarker: View {
    let event: HistoricalEvent
    var body: some View {
        Image(systemName: event.category.symbolName)
            .font(.system(size: 11, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: 24, height: 24)
            .background(Theme.Colors.accent, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(.white.opacity(0.8), lineWidth: 1.5))
            .shadow(color: .black.opacity(0.2), radius: 2, y: 1)
            .contentShape(Rectangle().inset(by: -8))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Event: \(event.title), \(HistoricalYearFormatter.string(event.date.start))")
            .accessibilityAddTraits(.isButton)
    }
}

// MARK: - City context

/// What is known about the selected city in the selected year: its name then, who governed it, and
/// what is on the map. No borders are drawn — political control is shown as text with its evidence class.
struct CityContextCard: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        if let city = model.selectedCity {
            let year = model.selectedYear
            let control = year.map { city.control(inYear: $0) } ?? []
            let count = model.visibleSnapshots.filter { $0.place.cityId == city.id }.count
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline) {
                    Text(year.map { city.name(inYear: $0) } ?? city.name).font(Theme.Fonts.headline)
                    if let year, city.name(inYear: year) != city.name {
                        Text("today \(city.name)").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                    Spacer()
                    Text("\(count) place\(count == 1 ? "" : "s") on map").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                }
                if year != nil {
                    if control.isEmpty {
                        Text("No record of who governed the city in this year.")
                            .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    } else {
                        ForEach(control, id: \.polity) { c in
                            HStack(spacing: 6) {
                                Image(systemName: "crown").font(.caption2).foregroundStyle(Theme.Colors.accent)
                                Text(c.polity).font(Theme.Fonts.caption)
                                if c.evidence != .documentedFact { EvidenceBadge(evidence: c.evidence, compact: true) }
                            }
                        }
                    }
                }
            }
            .padding(12)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .animation(.easeInOut(duration: 0.25), value: model.selectedYear)
        }
    }
}
