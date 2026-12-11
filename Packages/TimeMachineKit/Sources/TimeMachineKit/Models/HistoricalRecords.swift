import Foundation

/// A WGS84 position. Kept free of CoreLocation so the core compiles everywhere.
public struct GeoCoordinate: Hashable, Codable, Sendable {
    public let latitude: Double
    public let longitude: Double
    public init(latitude: Double, longitude: Double) {
        self.latitude = latitude
        self.longitude = longitude
    }
    public var isValid: Bool { (-90...90).contains(latitude) && (-180...180).contains(longitude) }
}

/// One stage in a place's life: construction, use, rebuilding, conversion, ruin, restoration…
/// Drives the "evolution timeline" on the detail page and per-year status on the map.
public struct PlacePhase: Hashable, Codable, Sendable, Identifiable {
    public enum Kind: String, Codable, Sendable {
        case founding, construction, inUse = "in_use", rebuilding, conversion, damage, ruin, restoration, demolition, excavation, museum
    }
    public var id: String { "\(kind.rawValue)-\(range.start.astronomicalYear)-\(title)" }
    public let title: String
    public let kind: Kind
    public let range: HistoricalDateRange
    public let summary: String
    public let evidence: EvidenceClass

    public init(title: String, kind: Kind, range: HistoricalDateRange, summary: String, evidence: EvidenceClass) {
        self.title = title; self.kind = kind; self.range = range; self.summary = summary; self.evidence = evidence
    }
}

/// A named person connected to a place or event.
public struct AssociatedPerson: Hashable, Codable, Sendable {
    public let name: String
    public let role: String
    public let evidence: EvidenceClass
}

public struct HistoricalPlace: Hashable, Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let alternateNames: [String]
    public let cityId: String?
    public let category: PlaceCategory
    public let secondaryCategories: [PlaceCategory]
    public let coordinate: GeoCoordinate
    public let locationPrecision: LocationPrecision
    /// Overall existence of the structure/site. Ruins still "exist" — see phases for their state.
    public let existence: HistoricalDateRange
    public let summary: String
    public let significance: String
    public let architecture: String?
    public let phases: [PlacePhase]
    public let people: [AssociatedPerson]
    public let evidence: EvidenceClass
    public let confidence: ConfidenceLevel
    public let sources: [HistoricalSource]
    /// Wikipedia article used to fetch live images/summary. Language + title, e.g. ("en", "Grossmünster").
    public let wikipedia: WikipediaReference?
    public let wikidataId: String?
    public let isLost: Bool
    public let provenance: DataProvenance
    public let tags: [String]

    public init(id: String, name: String, alternateNames: [String] = [], cityId: String?, category: PlaceCategory,
                secondaryCategories: [PlaceCategory] = [], coordinate: GeoCoordinate, locationPrecision: LocationPrecision,
                existence: HistoricalDateRange, summary: String, significance: String, architecture: String? = nil,
                phases: [PlacePhase] = [], people: [AssociatedPerson] = [], evidence: EvidenceClass,
                confidence: ConfidenceLevel, sources: [HistoricalSource], wikipedia: WikipediaReference? = nil,
                wikidataId: String? = nil, isLost: Bool = false, provenance: DataProvenance = .curatedSeed, tags: [String] = []) {
        self.id = id; self.name = name; self.alternateNames = alternateNames; self.cityId = cityId
        self.category = category; self.secondaryCategories = secondaryCategories; self.coordinate = coordinate
        self.locationPrecision = locationPrecision; self.existence = existence; self.summary = summary
        self.significance = significance; self.architecture = architecture; self.phases = phases; self.people = people
        self.evidence = evidence; self.confidence = confidence; self.sources = sources; self.wikipedia = wikipedia
        self.wikidataId = wikidataId; self.isLost = isLost; self.provenance = provenance; self.tags = tags
    }

    public var allCategories: [PlaceCategory] { [category] + secondaryCategories }

    private enum CodingKeys: String, CodingKey {
        case id, name, alternateNames, cityId, category, secondaryCategories, coordinate, locationPrecision, existence
        case summary, significance, architecture, phases, people, evidence, confidence, sources, wikipedia, wikidataId
        case isLost, provenance, tags
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        alternateNames = try c.decodeIfPresent([String].self, forKey: .alternateNames) ?? []
        cityId = try c.decodeIfPresent(String.self, forKey: .cityId)
        category = try c.decode(PlaceCategory.self, forKey: .category)
        secondaryCategories = try c.decodeIfPresent([PlaceCategory].self, forKey: .secondaryCategories) ?? []
        coordinate = try c.decode(GeoCoordinate.self, forKey: .coordinate)
        locationPrecision = try c.decode(LocationPrecision.self, forKey: .locationPrecision)
        existence = try c.decode(HistoricalDateRange.self, forKey: .existence)
        summary = try c.decode(String.self, forKey: .summary)
        significance = try c.decode(String.self, forKey: .significance)
        architecture = try c.decodeIfPresent(String.self, forKey: .architecture)
        phases = try c.decodeIfPresent([PlacePhase].self, forKey: .phases) ?? []
        people = try c.decodeIfPresent([AssociatedPerson].self, forKey: .people) ?? []
        evidence = try c.decode(EvidenceClass.self, forKey: .evidence)
        confidence = try c.decode(ConfidenceLevel.self, forKey: .confidence)
        sources = try c.decode([HistoricalSource].self, forKey: .sources)
        wikipedia = try c.decodeIfPresent(WikipediaReference.self, forKey: .wikipedia)
        wikidataId = try c.decodeIfPresent(String.self, forKey: .wikidataId)
        isLost = try c.decodeIfPresent(Bool.self, forKey: .isLost) ?? false
        provenance = try c.decodeIfPresent(DataProvenance.self, forKey: .provenance) ?? .curatedSeed
        tags = try c.decodeIfPresent([String].self, forKey: .tags) ?? []
    }
}

public struct WikipediaReference: Hashable, Codable, Sendable {
    public let language: String
    public let title: String
    public init(language: String, title: String) { self.language = language; self.title = title }

    public var articleURL: URL? {
        let encoded = title.replacingOccurrences(of: " ", with: "_")
            .addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? title
        return URL(string: "https://\(language).wikipedia.org/wiki/\(encoded)")
    }
}

public struct HistoricalEvent: Hashable, Codable, Sendable, Identifiable {
    public enum Category: String, Codable, Sendable, CaseIterable {
        case political, military, religious, cultural, disaster, construction, founding, technological

        public var displayName: String { rawValue.capitalized }
        public var symbolName: String {
            switch self {
            case .political: return "building.columns"
            case .military: return "flag.2.crossed"
            case .religious: return "book.closed"
            case .cultural: return "theatermasks"
            case .disaster: return "flame"
            case .construction: return "hammer"
            case .founding: return "star"
            case .technological: return "gearshape.2"
            }
        }
    }

    public let id: String
    public let title: String
    public let summary: String
    public let date: HistoricalDateRange
    public let cityId: String?
    /// Place where it happened, when that place is in the database.
    public let placeId: String?
    /// Own coordinate when the event has a location not modelled as a place.
    public let coordinate: GeoCoordinate?
    public let locationPrecision: LocationPrecision
    public let category: Category
    public let evidence: EvidenceClass
    public let confidence: ConfidenceLevel
    public let sources: [HistoricalSource]
    public let provenance: DataProvenance

    public init(id: String, title: String, summary: String, date: HistoricalDateRange, cityId: String?, placeId: String?,
                coordinate: GeoCoordinate?, locationPrecision: LocationPrecision, category: Category, evidence: EvidenceClass,
                confidence: ConfidenceLevel, sources: [HistoricalSource], provenance: DataProvenance = .curatedSeed) {
        self.id = id; self.title = title; self.summary = summary; self.date = date; self.cityId = cityId
        self.placeId = placeId; self.coordinate = coordinate; self.locationPrecision = locationPrecision
        self.category = category; self.evidence = evidence; self.confidence = confidence; self.sources = sources
        self.provenance = provenance
    }

    private enum CodingKeys: String, CodingKey {
        case id, title, summary, date, cityId, placeId, coordinate, locationPrecision, category, evidence, confidence, sources, provenance
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        title = try c.decode(String.self, forKey: .title)
        summary = try c.decode(String.self, forKey: .summary)
        date = try c.decode(HistoricalDateRange.self, forKey: .date)
        cityId = try c.decodeIfPresent(String.self, forKey: .cityId)
        placeId = try c.decodeIfPresent(String.self, forKey: .placeId)
        coordinate = try c.decodeIfPresent(GeoCoordinate.self, forKey: .coordinate)
        locationPrecision = try c.decodeIfPresent(LocationPrecision.self, forKey: .locationPrecision) ?? .area
        category = try c.decode(Category.self, forKey: .category)
        evidence = try c.decode(EvidenceClass.self, forKey: .evidence)
        confidence = try c.decode(ConfidenceLevel.self, forKey: .confidence)
        sources = try c.decode([HistoricalSource].self, forKey: .sources)
        provenance = try c.decodeIfPresent(DataProvenance.self, forKey: .provenance) ?? .curatedSeed
    }
}

/// An era label for the timeline ("High Middle Ages"). Periodisation is a convention, so every
/// period names the region whose convention it follows.
public struct HistoricalPeriod: Hashable, Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let range: HistoricalDateRange
    public let region: String
    public let summary: String
}

/// A civilisation, empire or state, with *no* invented borders: only a capital point when one is known.
public struct Civilization: Hashable, Codable, Sendable, Identifiable {
    public enum Region: String, Codable, Sendable, CaseIterable {
        case europe, westAsia = "west_asia", southAsia = "south_asia", eastAsia = "east_asia",
             southeastAsia = "southeast_asia", africa, americas, centralAsia = "central_asia"

        public var displayName: String {
            switch self {
            case .europe: return "Europe"
            case .westAsia: return "West Asia"
            case .southAsia: return "South Asia"
            case .eastAsia: return "East Asia"
            case .southeastAsia: return "Southeast Asia"
            case .africa: return "Africa"
            case .americas: return "Americas"
            case .centralAsia: return "Central Asia"
            }
        }
    }

    public let id: String
    public let name: String
    public let range: HistoricalDateRange
    public let regions: [Region]
    public let summary: String
    /// Textual description of extent. Polygons are deliberately absent until a sourced GIS dataset is imported.
    public let geographicalExtent: String
    public let capitalName: String?
    public let capital: GeoCoordinate?
    public let evidence: EvidenceClass
    public let sources: [HistoricalSource]
}

/// Who governed a city during a span — the honest, text-first alternative to drawn borders.
public struct PoliticalControl: Hashable, Codable, Sendable {
    public let polity: String
    public let civilizationId: String?
    public let range: HistoricalDateRange
    public let note: String?
    public let evidence: EvidenceClass
}

public struct HistoricalName: Hashable, Codable, Sendable {
    public let name: String
    public let range: HistoricalDateRange
}

public struct City: Hashable, Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let country: String
    public let coordinate: GeoCoordinate
    /// Suggested initial map span in metres.
    public let viewSpanMeters: Double
    public let summary: String
    public let historicalNames: [HistoricalName]
    public let politicalControl: [PoliticalControl]
    public let sources: [HistoricalSource]

    /// The name in use in a given year, if recorded.
    public func name(inYear year: Int) -> String {
        historicalNames.first { $0.range.contains(year: year) }?.name ?? name
    }

    /// Entries whose span covers the year. Several may overlap (e.g. a city within an empire).
    public func control(inYear year: Int) -> [PoliticalControl] {
        politicalControl.filter { $0.range.contains(year: year) }
    }
}

/// An editorial collection. Every item points to an existing place or event id.
public struct EditorialCollection: Hashable, Codable, Sendable, Identifiable {
    public struct Item: Hashable, Codable, Sendable {
        public enum Kind: String, Codable, Sendable { case place, event }
        public let kind: Kind
        public let id: String
        public let note: String?
    }
    public let id: String
    public let title: String
    public let subtitle: String
    public let theme: String
    public let items: [Item]
}

/// A historical image with mandatory attribution. AI imagery can never pose as authentic.
public struct HistoricalImage: Hashable, Codable, Sendable, Identifiable {
    public enum ImageType: String, Codable, Sendable {
        case historicalPhotograph = "historical_photograph"
        case modernPhotograph = "modern_photograph"
        case painting, engraving, historicalMap = "historical_map", plan
        case aiReconstruction = "ai_reconstruction"
    }
    public let id: String
    public let placeId: String?
    public let imageURL: URL
    public let thumbnailURL: URL?
    public let type: ImageType
    public let historicalDate: HistoricalDate?
    public let title: String?
    public let attribution: String
    public let licence: String
    public let licenceURL: URL?
    public let sourceURL: URL?
    /// Derived from `type`, so a decoded record can never claim to be authentic while being AI-made.
    public var isAIGenerated: Bool { type == .aiReconstruction }
    /// For AI reconstructions: the evidence and assumptions used.
    public let reconstructionNotes: String?
    public let provenance: DataProvenance

    public static let aiDisclaimer = "AI-generated historical interpretation – not an authentic historical image."

    public init(id: String, placeId: String?, imageURL: URL, thumbnailURL: URL? = nil, type: ImageType,
                historicalDate: HistoricalDate?, title: String?, attribution: String, licence: String,
                licenceURL: URL? = nil, sourceURL: URL?, reconstructionNotes: String? = nil, provenance: DataProvenance) {
        self.id = id; self.placeId = placeId; self.imageURL = imageURL; self.thumbnailURL = thumbnailURL
        self.type = type
        self.historicalDate = historicalDate; self.title = title; self.attribution = attribution
        self.licence = licence; self.licenceURL = licenceURL; self.sourceURL = sourceURL
        self.reconstructionNotes = reconstructionNotes; self.provenance = provenance
    }

    /// Caption to render under the image. AI images always lead with the disclaimer.
    public var caption: String {
        var parts: [String] = []
        if isAIGenerated { parts.append(Self.aiDisclaimer) }
        if let title { parts.append(title) }
        if let historicalDate { parts.append(HistoricalYearFormatter.string(historicalDate)) }
        parts.append("\(attribution) · \(licence)")
        return parts.joined(separator: " — ")
    }
}
