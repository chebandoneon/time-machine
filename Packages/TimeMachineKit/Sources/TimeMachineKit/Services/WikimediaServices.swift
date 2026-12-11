import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Live article summary from the Wikipedia REST API (`/api/rest_v1/page/summary/{title}`).
/// Text is CC BY-SA; the UI must show attribution and a link back to the article.
public struct WikipediaSummary: Hashable, Sendable {
    public let title: String
    public let extract: String
    public let articleURL: URL?
    public let thumbnailURL: URL?
    public let originalImageURL: URL?
    /// Commons file name of the lead image, when the summary exposes one (used to fetch licence data).
    public let leadImageFileName: String?
    public let wikidataId: String?
    public let coordinate: GeoCoordinate?
    public let provenance: DataProvenance = .liveExternal
    public let licence = "CC BY-SA 4.0"
}

public struct CommonsImageInfo: Hashable, Sendable {
    public let fileName: String
    public let imageURL: URL
    public let thumbnailURL: URL?
    public let descriptionPageURL: URL?
    public let artist: String?
    public let credit: String?
    public let licenceShortName: String?
    public let licenceURL: URL?
    public let attributionRequired: Bool
    public let dateTimeOriginal: String?
    public let objectName: String?

    /// Best-effort year from the free-text Commons date field ("1890", "1890-05-01", "circa 1900").
    /// Returned as approximate unless the field is a plain ISO date, because Commons dates are user-entered.
    public var approximateYear: HistoricalDate? {
        guard let raw = dateTimeOriginal else { return nil }
        let groups: [Substring] = raw.split(whereSeparator: { !$0.isNumber })
        guard let d = groups.first(where: { $0.count == 4 }), let year = Int(String(d)),
              (1000...HistoricalNow.year).contains(year) else { return nil }
        let isPlainISO = raw.range(of: #"^\d{4}(-\d{2}(-\d{2})?)?"#, options: .regularExpression) != nil && !raw.lowercased().contains("c")
        return HistoricalDate(astronomicalYear: year, isApproximate: !isPlainISO)
    }

    /// Licences we are allowed to display in the app (free licences and public domain).
    public var isFreelyLicensed: Bool {
        guard let licence = licenceShortName?.lowercased() else { return false }
        let allowed = ["public domain", "pd", "cc0", "cc by", "cc-by", "cc by-sa", "cc-by-sa"]
        let forbidden = ["nc", "nd", "fair use", "non-free"]
        return allowed.contains { licence.hasPrefix($0) } && !forbidden.contains { licence.contains($0) }
    }

    public var attributionLine: String {
        let who = artist ?? credit ?? "Unknown author"
        return "\(who) · \(licenceShortName ?? "licence unknown") · via Wikimedia Commons"
    }
}

/// Live data from Wikipedia, Wikimedia Commons and Wikidata. All three are free, keyless APIs that
/// require a descriptive User-Agent and polite request rates.
public struct WikimediaService: Sendable {
    private let http: HTTPClient

    public init(http: HTTPClient) { self.http = http }

    /// Shared throttle: Wikimedia asks API clients to keep request rates modest.
    public static let sharedThrottle = RequestThrottle(requestsPerSecond: 5)

    // MARK: Wikipedia summary

    public func summary(for reference: WikipediaReference) async throws -> WikipediaSummary {
        let title = reference.title.replacingOccurrences(of: " ", with: "_")
        guard let encoded = title.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))),
              let url = URL(string: "https://\(reference.language).wikipedia.org/api/rest_v1/page/summary/\(encoded)") else {
            throw HTTPError.invalidResponse
        }
        let data = try await http.data(for: URLRequest(url: url))
        return try Self.parseSummary(data)
    }

    public static func parseSummary(_ data: Data) throws -> WikipediaSummary {
        struct Img: Decodable { let source: URL }
        struct Coord: Decodable { let lat: Double; let lon: Double }
        struct Urls: Decodable { let page: URL? }
        struct ContentURLs: Decodable { let desktop: Urls? }
        struct Raw: Decodable {
            let title: String
            let extract: String?
            let thumbnail: Img?
            let originalimage: Img?
            let wikibase_item: String?
            let coordinates: Coord?
            let content_urls: ContentURLs?
        }
        let raw = try JSONDecoder().decode(Raw.self, from: data)
        let fileName = raw.originalimage.map { decodedFileName(from: $0.source) }
        return WikipediaSummary(title: raw.title, extract: raw.extract ?? "", articleURL: raw.content_urls?.desktop?.page,
                                thumbnailURL: raw.thumbnail?.source, originalImageURL: raw.originalimage?.source,
                                leadImageFileName: fileName ?? nil, wikidataId: raw.wikibase_item,
                                coordinate: raw.coordinates.map { GeoCoordinate(latitude: $0.lat, longitude: $0.lon) })
    }

    /// Upload URLs look like `.../commons/a/ab/File_name.jpg` (or `/thumb/.../File_name.jpg/320px-File_name.jpg`).
    static func decodedFileName(from url: URL) -> String? {
        let parts = url.pathComponents
        guard let commonsIndex = parts.firstIndex(where: { $0 == "commons" || $0 == "en" || $0 == "de" }) else { return nil }
        let afterHash = parts.dropFirst(commonsIndex + 1)
        let isThumb = afterHash.first == "thumb"
        let rest = Array(afterHash.dropFirst(isThumb ? 1 : 0))
        guard rest.count >= 3 else { return nil }
        return rest[2].removingPercentEncoding
    }

    // MARK: Commons licence metadata

    public func imageInfo(fileName: String, thumbnailWidth: Int = 1024) async throws -> CommonsImageInfo? {
        var components = URLComponents(string: "https://commons.wikimedia.org/w/api.php")!
        components.queryItems = [
            .init(name: "action", value: "query"), .init(name: "format", value: "json"), .init(name: "formatversion", value: "2"),
            .init(name: "prop", value: "imageinfo"), .init(name: "iiprop", value: "url|extmetadata"),
            .init(name: "iiurlwidth", value: String(thumbnailWidth)), .init(name: "titles", value: "File:\(fileName)"),
        ]
        let data = try await http.data(for: URLRequest(url: components.url!))
        return try Self.parseImageInfo(data)
    }

    /// Searches Commons files (namespace 6) and returns only freely licensed images, with licence metadata.
    /// Used by Compare to let people pick real, attributed images of a place from different periods.
    public func searchImages(_ query: String, limit: Int = 20, thumbnailWidth: Int = 1024) async throws -> [CommonsImageInfo] {
        var components = URLComponents(string: "https://commons.wikimedia.org/w/api.php")!
        components.queryItems = [
            .init(name: "action", value: "query"), .init(name: "format", value: "json"), .init(name: "formatversion", value: "2"),
            .init(name: "generator", value: "search"), .init(name: "gsrnamespace", value: "6"),
            .init(name: "gsrsearch", value: "\(query) filetype:bitmap"), .init(name: "gsrlimit", value: String(max(1, min(limit, 50)))),
            .init(name: "prop", value: "imageinfo"), .init(name: "iiprop", value: "url|extmetadata"),
            .init(name: "iiurlwidth", value: String(thumbnailWidth)),
        ]
        let data = try await http.data(for: URLRequest(url: components.url!))
        return try Self.parseImageInfoList(data).filter(\.isFreelyLicensed)
    }

    public static func parseImageInfo(_ data: Data) throws -> CommonsImageInfo? {
        try parseImageInfoList(data).first
    }

    public static func parseImageInfoList(_ data: Data) throws -> [CommonsImageInfo] {
        struct Meta: Decodable { let value: String?
            init(from decoder: Decoder) throws {
                let c = try decoder.container(keyedBy: CodingKeys.self)
                // extmetadata values are usually strings but occasionally numbers/bools.
                if let s = try? c.decode(String.self, forKey: .value) { value = s }
                else if let b = try? c.decode(Bool.self, forKey: .value) { value = String(b) }
                else if let d = try? c.decode(Double.self, forKey: .value) { value = String(d) }
                else { value = nil }
            }
            enum CodingKeys: String, CodingKey { case value }
        }
        struct Info: Decodable {
            let url: URL
            let thumburl: URL?
            let descriptionurl: URL?
            let extmetadata: [String: Meta]?
        }
        struct Page: Decodable { let title: String; let imageinfo: [Info]?; let missing: Bool? }
        struct Query: Decodable { let pages: [Page] }
        struct Raw: Decodable { let query: Query? }

        let raw = try JSONDecoder().decode(Raw.self, from: data)
        return (raw.query?.pages ?? []).compactMap { page -> CommonsImageInfo? in
        guard page.missing != true, let info = page.imageinfo?.first else { return nil }
        let meta = info.extmetadata ?? [:]
        func value(_ key: String) -> String? { meta[key]?.value.map(stripHTML).flatMap { $0.isEmpty ? nil : $0 } }
        let name = page.title.hasPrefix("File:") ? String(page.title.dropFirst(5)) : page.title
        return CommonsImageInfo(
            fileName: name, imageURL: info.url, thumbnailURL: info.thumburl, descriptionPageURL: info.descriptionurl,
            artist: value("Artist"), credit: value("Credit"), licenceShortName: value("LicenseShortName"),
            licenceURL: value("LicenseUrl").flatMap(URL.init(string:)),
            attributionRequired: (value("AttributionRequired") ?? "true").lowercased() != "false",
            dateTimeOriginal: value("DateTimeOriginal"), objectName: value("ObjectName"))
        }
    }

    /// Commons metadata fields contain HTML (links, spans). We only display plain text.
    public static func stripHTML(_ s: String) -> String {
        var out = ""
        var inTag = false
        for ch in s {
            if ch == "<" { inTag = true; continue }
            if ch == ">" { inTag = false; continue }
            if !inTag { out.append(ch) }
        }
        return out.replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&#039;", with: "'").replacingOccurrences(of: "&nbsp;", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    // MARK: Wikidata nearby heritage

    /// Items with coordinates within `radiusKm` that have an inception date — used to discover
    /// places beyond the curated seed. Results are `liveExternal` and shown as such.
    public func nearbyHistoricalItems(around point: GeoCoordinate, radiusKm: Double, limit: Int = 50) async throws -> [WikidataNearbyItem] {
        let query = Self.nearbyQuery(around: point, radiusKm: radiusKm, limit: limit)
        var components = URLComponents(string: "https://query.wikidata.org/sparql")!
        components.queryItems = [.init(name: "query", value: query), .init(name: "format", value: "json")]
        var request = URLRequest(url: components.url!)
        request.setValue("application/sparql-results+json", forHTTPHeaderField: "Accept")
        return try Self.parseNearby(try await http.data(for: request))
    }

    public static func nearbyQuery(around p: GeoCoordinate, radiusKm: Double, limit: Int) -> String {
        """
        SELECT ?item ?itemLabel ?coord ?inception ?article WHERE {
          SERVICE wikibase:around {
            ?item wdt:P625 ?coord .
            bd:serviceParam wikibase:center "Point(\(p.longitude) \(p.latitude))"^^geo:wktLiteral .
            bd:serviceParam wikibase:radius "\(radiusKm)" .
          }
          ?item wdt:P571 ?inception .
          OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
          SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
        } LIMIT \(max(1, min(limit, 200)))
        """
    }

    public static func parseNearby(_ data: Data) throws -> [WikidataNearbyItem] {
        struct Value: Decodable { let value: String }
        struct Binding: Decodable {
            let item: Value; let itemLabel: Value?; let coord: Value; let inception: Value?; let article: Value?
        }
        struct Results: Decodable { let bindings: [Binding] }
        struct Raw: Decodable { let results: Results }
        let raw = try JSONDecoder().decode(Raw.self, from: data)
        var seen = Set<String>()
        return raw.results.bindings.compactMap { b in
            guard let id = b.item.value.split(separator: "/").last.map(String.init), !seen.contains(id),
                  let coord = parseWKTPoint(b.coord.value) else { return nil }
            seen.insert(id)
            return WikidataNearbyItem(id: id, label: b.itemLabel?.value ?? id, coordinate: coord,
                                      inception: b.inception.flatMap { parseWikidataTime($0.value) },
                                      articleURL: b.article.flatMap { URL(string: $0.value) })
        }
    }

    /// "Point(8.544 47.37)" → coordinate (WKT is longitude first).
    public static func parseWKTPoint(_ wkt: String) -> GeoCoordinate? {
        guard let open = wkt.firstIndex(of: "("), let close = wkt.firstIndex(of: ")") else { return nil }
        let nums = wkt[wkt.index(after: open)..<close].split(separator: " ").compactMap { Double($0) }
        guard nums.count == 2 else { return nil }
        let c = GeoCoordinate(latitude: nums[1], longitude: nums[0])
        return c.isValid ? c : nil
    }

    /// Parses a WDQS `xsd:dateTime` such as "1100-01-01T00:00:00Z" or "-0752-01-01T00:00:00Z".
    ///
    /// Sign conventions differ between Wikidata outputs: the entity JSON uses historical numbering
    /// ("-0044" = 44 BCE), while the RDF export queried by SPARQL follows XSD 1.1, where year 0 is
    /// 1 BCE ("-0043" = 44 BCE). That XSD form *is* astronomical numbering, so it maps directly.
    /// Use this only for SPARQL results, never for entity JSON.
    public static func parseWikidataTime(_ s: String) -> HistoricalDate? {
        var text = s
        var sign = 1
        if text.hasPrefix("-") { sign = -1; text.removeFirst() }
        else if text.hasPrefix("+") { text.removeFirst() }
        guard let yearPart = text.split(separator: "-").first, let year = Int(yearPart) else { return nil }
        // Wikidata pads unknown precision with "-01-01"; treat as year precision (precision is not in SPARQL output).
        return HistoricalDate(astronomicalYear: sign * year)
    }
}

public struct WikidataNearbyItem: Hashable, Sendable, Identifiable {
    public let id: String
    public let label: String
    public let coordinate: GeoCoordinate
    public let inception: HistoricalDate?
    public let articleURL: URL?
    public let provenance: DataProvenance = .liveExternal
}
