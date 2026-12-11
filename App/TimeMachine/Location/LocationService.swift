import CoreLocation
import Observation
import TimeMachineKit

/// When-in-use location only, requested the first time the user taps "Near me". Locations are used
/// on-device to query nearby records and are never stored or sent anywhere.
@MainActor
@Observable
final class LocationService: NSObject, CLLocationManagerDelegate {
    enum State: Equatable { case idle, requesting, denied, located(GeoCoordinate), failed(String) }

    private(set) var state: State = .idle
    private let manager = CLLocationManager()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    var authorization: CLAuthorizationStatus { manager.authorizationStatus }

    func requestLocation() {
        switch manager.authorizationStatus {
        case .notDetermined:
            state = .requesting
            manager.requestWhenInUseAuthorization()
        case .denied, .restricted:
            state = .denied
        default:
            state = .requesting
            manager.requestLocation()
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways:
                if self.state == .requesting { manager.requestLocation() }
            case .denied, .restricted:
                self.state = .denied
            default: break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let l = locations.last else { return }
        let c = GeoCoordinate(latitude: l.coordinate.latitude, longitude: l.coordinate.longitude)
        Task { @MainActor in self.state = .located(c) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let message = error.localizedDescription
        Task { @MainActor in self.state = .failed(message) }
    }
}
