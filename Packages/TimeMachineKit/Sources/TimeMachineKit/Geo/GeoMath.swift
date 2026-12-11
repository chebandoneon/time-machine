import Foundation

public enum GeoMath {
    public static let earthRadiusMeters = 6_371_008.8

    /// Great-circle distance (haversine), metres.
    public static func distance(_ a: GeoCoordinate, _ b: GeoCoordinate) -> Double {
        let lat1 = a.latitude * .pi / 180, lat2 = b.latitude * .pi / 180
        let dLat = lat2 - lat1
        let dLon = (b.longitude - a.longitude) * .pi / 180
        let h = sin(dLat / 2) * sin(dLat / 2) + cos(lat1) * cos(lat2) * sin(dLon / 2) * sin(dLon / 2)
        return 2 * earthRadiusMeters * asin(min(1, sqrt(h)))
    }

    /// Axis-aligned box that fully contains a circle; used for cheap pre-filtering.
    public static func boundingBox(center: GeoCoordinate, radiusMeters: Double) -> GeoBoundingBox {
        let dLat = radiusMeters / earthRadiusMeters * 180 / .pi
        let cosLat = max(0.000_001, cos(center.latitude * .pi / 180))
        let dLon = dLat / cosLat
        return GeoBoundingBox(minLatitude: max(-90, center.latitude - dLat), maxLatitude: min(90, center.latitude + dLat),
                              minLongitude: center.longitude - dLon, maxLongitude: center.longitude + dLon)
    }

    /// Smallest box containing the coordinates, or nil for an empty input.
    public static func boundingBox(of coordinates: [GeoCoordinate]) -> GeoBoundingBox? {
        guard let first = coordinates.first else { return nil }
        var box = GeoBoundingBox(minLatitude: first.latitude, maxLatitude: first.latitude,
                                 minLongitude: first.longitude, maxLongitude: first.longitude)
        for c in coordinates.dropFirst() {
            box = GeoBoundingBox(minLatitude: min(box.minLatitude, c.latitude), maxLatitude: max(box.maxLatitude, c.latitude),
                                 minLongitude: min(box.minLongitude, c.longitude), maxLongitude: max(box.maxLongitude, c.longitude))
        }
        return box
    }
}

public struct GeoBoundingBox: Hashable, Sendable {
    public let minLatitude: Double, maxLatitude: Double, minLongitude: Double, maxLongitude: Double

    public func contains(_ c: GeoCoordinate) -> Bool {
        c.latitude >= minLatitude && c.latitude <= maxLatitude && c.longitude >= minLongitude && c.longitude <= maxLongitude
    }

    public var center: GeoCoordinate {
        GeoCoordinate(latitude: (minLatitude + maxLatitude) / 2, longitude: (minLongitude + maxLongitude) / 2)
    }
}
