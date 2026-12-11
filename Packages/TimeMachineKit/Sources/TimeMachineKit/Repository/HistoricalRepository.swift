import Foundation

public enum RepositoryError: Error, LocalizedError, Sendable {
    case notConfigured(String)
    case resourceMissing(String)
    case decoding(String)
    case network(String)

    public var errorDescription: String? {
        switch self {
        case .notConfigured(let s): return "Not configured: \(s)"
        case .resourceMissing(let s): return "Missing bundled data: \(s)"
        case .decoding(let s): return "The historical data could not be read: \(s)"
        case .network(let s): return "Network error: \(s)"
        }
    }
}

/// Read access to historical records. Implementations: bundled seed (offline, always available),
/// Supabase backend (online), and a caching composite that falls back between them.
public protocol HistoricalRepository: Sendable {
    func loadDataset() async throws -> HistoricalDataset
    /// Places within a radius, optionally limited to a year. Implementations may push this to PostGIS.
    func places(near point: GeoCoordinate, radiusMeters: Double, filter: HistoricalFilter) async throws -> [HistoricalPlace]
}

extension HistoricalRepository {
    public func places(near point: GeoCoordinate, radiusMeters: Double, filter: HistoricalFilter) async throws -> [HistoricalPlace] {
        let dataset = try await loadDataset()
        return HistoricalQuery.places(near: point, radiusMeters: radiusMeters, in: dataset.places)
            .map(\.place)
            .filter(filter.matches)
    }
}

/// Loads the curated seed JSON bundled in the package. Works offline; never touches the network.
public struct BundledHistoricalRepository: HistoricalRepository {
    public static let seedFiles = ["global", "zurich", "sofia", "rome", "istanbul"]

    private let urls: [URL]

    public init(urls: [URL]) { self.urls = urls }

    /// Uses the seed files shipped as package resources.
    public init() throws {
        var found: [URL] = []
        for name in Self.seedFiles {
            guard let url = Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Seed")
                    ?? Bundle.module.url(forResource: name, withExtension: "json") else {
                throw RepositoryError.resourceMissing("\(name).json")
            }
            found.append(url)
        }
        self.urls = found
    }

    public func loadDataset() async throws -> HistoricalDataset {
        try loadSynchronously()
    }

    public func loadSynchronously() throws -> HistoricalDataset {
        var parts: [HistoricalDataset] = []
        for url in urls {
            do {
                parts.append(try HistoricalDataset.decode(from: Data(contentsOf: url)))
            } catch let error as DecodingError {
                throw RepositoryError.decoding("\(url.lastPathComponent): \(Self.describe(error))")
            }
        }
        return HistoricalDataset.merged(parts)
    }

    static func describe(_ error: DecodingError) -> String {
        switch error {
        case .dataCorrupted(let ctx), .keyNotFound(_, let ctx), .typeMismatch(_, let ctx), .valueNotFound(_, let ctx):
            let path = ctx.codingPath.map { $0.intValue.map(String.init) ?? $0.stringValue }.joined(separator: ".")
            return "\(path): \(ctx.debugDescription)"
        @unknown default:
            return String(describing: error)
        }
    }
}

/// Prefers the remote repository and falls back to the bundled seed, reporting which one answered.
public actor FallbackHistoricalRepository: HistoricalRepository {
    public enum Origin: Sendable { case primary, fallback }

    private let primary: HistoricalRepository?
    private let fallback: HistoricalRepository
    public private(set) var lastOrigin: Origin = .fallback
    public private(set) var lastPrimaryError: String?
    private var cached: HistoricalDataset?

    public init(primary: HistoricalRepository?, fallback: HistoricalRepository) {
        self.primary = primary
        self.fallback = fallback
    }

    public func loadDataset() async throws -> HistoricalDataset {
        if let cached { return cached }
        if let primary {
            do {
                let d = try await primary.loadDataset()
                lastOrigin = .primary
                cached = d
                return d
            } catch {
                lastPrimaryError = error.localizedDescription
            }
        }
        let d = try await fallback.loadDataset()
        lastOrigin = .fallback
        cached = d
        return d
    }

    public func invalidate() { cached = nil }
}
