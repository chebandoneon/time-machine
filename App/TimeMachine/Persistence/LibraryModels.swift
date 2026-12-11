import Foundation
import SwiftData
import TimeMachineKit

/// A place the user saved. Stores the id plus a display snapshot so the list renders instantly.
@Model
final class SavedPlace {
    @Attribute(.unique) var placeId: String
    var name: String
    var cityName: String?
    var savedAt: Date
    var note: String?

    init(placeId: String, name: String, cityName: String?, savedAt: Date = .now, note: String? = nil) {
        self.placeId = placeId
        self.name = name
        self.cityName = cityName
        self.savedAt = savedAt
        self.note = note
    }
}

/// One exploration event (opening a place, city or event). Deduplicated for display by ExplorationHistory.
@Model
final class Visit {
    var kindRaw: String
    var targetId: String
    var title: String
    var year: Int?
    var visitedAt: Date

    init(kind: ExplorationVisit.Kind, targetId: String, title: String, year: Int?, visitedAt: Date = .now) {
        self.kindRaw = kind.rawValue
        self.targetId = targetId
        self.title = title
        self.year = year
        self.visitedAt = visitedAt
    }

    var asExplorationVisit: ExplorationVisit {
        ExplorationVisit(kind: ExplorationVisit.Kind(rawValue: kindRaw) ?? .place, id: targetId, title: title, year: year, visitedAt: visitedAt)
    }
}

/// Small facade over SwiftData so views don't repeat fetch logic.
@MainActor
struct LibraryStore {
    let context: ModelContext

    func isSaved(_ placeId: String) -> Bool {
        let descriptor = FetchDescriptor<SavedPlace>(predicate: #Predicate { $0.placeId == placeId })
        return ((try? context.fetchCount(descriptor)) ?? 0) > 0
    }

    func toggleSaved(_ place: HistoricalPlace, cityName: String?) {
        let id = place.id
        let descriptor = FetchDescriptor<SavedPlace>(predicate: #Predicate { $0.placeId == id })
        if let existing = try? context.fetch(descriptor).first {
            context.delete(existing)
        } else {
            context.insert(SavedPlace(placeId: place.id, name: place.name, cityName: cityName))
        }
        try? context.save()
    }

    func recordVisit(kind: ExplorationVisit.Kind, id: String, title: String, year: Int?) {
        context.insert(Visit(kind: kind, targetId: id, title: title, year: year))
        try? context.save()
    }

    func applyRetention(days: Int) {
        guard days > 0 else { return }
        let all = (try? context.fetch(FetchDescriptor<Visit>())) ?? []
        let expired = Set(ExplorationHistory.expired(all.map(\.asExplorationVisit), retentionDays: days).map { "\($0.kind.rawValue)|\($0.id)|\($0.visitedAt.timeIntervalSince1970)" })
        for visit in all where expired.contains("\(visit.kindRaw)|\(visit.targetId)|\(visit.visitedAt.timeIntervalSince1970)") {
            context.delete(visit)
        }
        try? context.save()
    }

    func clearHistory() {
        try? context.delete(model: Visit.self)
        try? context.save()
    }

    func clearSaved() {
        try? context.delete(model: SavedPlace.self)
        try? context.save()
    }
}
