import Foundation

/// A citation backing a record. Every historical record carries at least one.
public struct HistoricalSource: Hashable, Codable, Sendable, Identifiable {
    public enum SourceType: String, Codable, Sendable, CaseIterable {
        case primary              // contemporary document, inscription, charter
        case academic             // peer-reviewed or scholarly monograph
        case heritageRegister     // UNESCO, national/municipal heritage inventory
        case archaeologicalReport
        case museumCollection
        case encyclopedia         // Wikipedia, national historical lexica
        case structuredData       // Wikidata, GeoNames, OpenStreetMap
        case aiGenerated          // never sufficient on its own for a fact
        case userContributed

        public var displayName: String {
            switch self {
            case .primary: return "Primary source"
            case .academic: return "Scholarly source"
            case .heritageRegister: return "Heritage register"
            case .archaeologicalReport: return "Archaeological report"
            case .museumCollection: return "Museum collection"
            case .encyclopedia: return "Encyclopedia"
            case .structuredData: return "Structured dataset"
            case .aiGenerated: return "AI-generated"
            case .userContributed: return "User contribution"
            }
        }
    }

    /// Whether a URL has been fetched and checked by tooling (see tools/verify_seed.py).
    public enum Verification: String, Codable, Sendable {
        /// Curated reference that has not yet been machine-checked.
        case unverified
        /// URL resolved and the record's key facts matched the source on `accessedOn`.
        case verified
        /// The verification run found a mismatch that needs curator review.
        case disputed
    }

    public var id: String { url?.absoluteString ?? name }

    public let name: String
    public let url: URL?
    public let type: SourceType
    public let licence: String?
    /// Exact attribution wording required by the licence, if any.
    public let attribution: String?
    public let publishedOn: String?
    /// ISO date (YYYY-MM-DD) on which the source was last accessed/checked. `nil` if never checked.
    public let accessedOn: String?
    public let verification: Verification

    public init(name: String, url: URL?, type: SourceType, licence: String? = nil, attribution: String? = nil,
                publishedOn: String? = nil, accessedOn: String? = nil, verification: Verification = .unverified) {
        self.name = name; self.url = url; self.type = type; self.licence = licence
        self.attribution = attribution; self.publishedOn = publishedOn; self.accessedOn = accessedOn
        self.verification = verification
    }

    private enum CodingKeys: String, CodingKey {
        case name, url, type, licence, attribution, publishedOn, accessedOn, verification
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decode(String.self, forKey: .name)
        url = try c.decodeIfPresent(URL.self, forKey: .url)
        type = try c.decode(SourceType.self, forKey: .type)
        licence = try c.decodeIfPresent(String.self, forKey: .licence)
        attribution = try c.decodeIfPresent(String.self, forKey: .attribution)
        publishedOn = try c.decodeIfPresent(String.self, forKey: .publishedOn)
        accessedOn = try c.decodeIfPresent(String.self, forKey: .accessedOn)
        verification = try c.decodeIfPresent(Verification.self, forKey: .verification) ?? .unverified
    }
}

/// Origin of a record as a whole, so the UI can separate demo/seed data from live data.
public enum DataProvenance: String, Codable, Sendable {
    /// Hand-curated seed bundled with the app; references real sources but is not machine-verified.
    case curatedSeed = "curated_seed"
    /// Fetched live from an external API during this session.
    case liveExternal = "live_external"
    /// Served from the Supabase backend.
    case backend
    /// A clearly labelled mock used only when a service is not configured.
    case mock

    public var displayName: String {
        switch self {
        case .curatedSeed: return "Curated seed data"
        case .liveExternal: return "Live external data"
        case .backend: return "TIME MACHINE database"
        case .mock: return "Demo placeholder"
        }
    }
}
