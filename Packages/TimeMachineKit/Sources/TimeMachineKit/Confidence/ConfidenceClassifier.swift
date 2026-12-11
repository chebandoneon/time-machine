import Foundation

/// Assesses how strongly a record is supported, and enforces the rule that the app may never
/// present an interpretation or speculation as fact.
///
/// The curator declares an evidence class; the classifier derives the *maximum* class the
/// available sources can justify. The effective class is the weaker of the two, so tooling can
/// downgrade a claim but never upgrade it.
public enum ConfidenceClassifier {
    public struct Assessment: Sendable, Hashable {
        public let declared: EvidenceClass
        public let supportable: EvidenceClass
        public let effective: EvidenceClass
        public let confidence: ConfidenceLevel
        public let reasons: [String]
        public var wasDowngraded: Bool { effective != declared }
    }

    /// The strongest evidence class a set of sources can support on its own.
    public static func supportableClass(for sources: [HistoricalSource]) -> EvidenceClass {
        let types = Set(sources.map(\.type))
        let nonAI = types.subtracting([.aiGenerated, .userContributed])
        if nonAI.isEmpty { return .speculative }
        let strong: Set<HistoricalSource.SourceType> = [.primary, .academic, .heritageRegister, .archaeologicalReport, .museumCollection]
        if !nonAI.isDisjoint(with: strong) { return .documentedFact }
        // Encyclopedias/structured data summarise scholarship; two independent ones (or one verified)
        // are enough for well-established facts. A single unverified tertiary source is interpretation.
        let tertiary = sources.filter { $0.type == .encyclopedia || $0.type == .structuredData }
        if tertiary.count >= 2 || tertiary.contains(where: { $0.verification == .verified }) { return .documentedFact }
        return .interpretation
    }

    public static func assess(declared: EvidenceClass, sources: [HistoricalSource],
                              datePrecision: HistoricalDate.Precision? = nil,
                              dateIsApproximate: Bool = false,
                              locationPrecision: LocationPrecision? = nil) -> Assessment {
        var reasons: [String] = []
        let supportable = supportableClass(for: sources)
        if sources.isEmpty { reasons.append("No sources attached.") }
        if sources.contains(where: { $0.verification == .disputed }) { reasons.append("A source was flagged as disputed during verification.") }
        if supportable > declared { reasons.append("Sources support at most “\(supportable.displayName)”.") }

        var effective = EvidenceClass.weakest(declared, supportable)
        if sources.contains(where: { $0.verification == .disputed }) {
            effective = EvidenceClass.weakest(effective, .interpretation)
        }

        var confidence: ConfidenceLevel
        switch effective {
        case .documentedFact: confidence = .high
        case .interpretation: confidence = .medium
        case .speculative: confidence = .low
        }
        // Fuzzy dates or positions reduce confidence (but not the evidence class).
        if let datePrecision, datePrecision >= .century || dateIsApproximate {
            if confidence == .high { confidence = .medium; reasons.append("Date is only approximately known.") }
        }
        if let locationPrecision, locationPrecision == .uncertain {
            confidence = .low
            reasons.append("Location is uncertain.")
        }
        return Assessment(declared: declared, supportable: supportable, effective: effective, confidence: confidence, reasons: reasons)
    }

    public static func assess(_ place: HistoricalPlace) -> Assessment {
        assess(declared: place.evidence, sources: place.sources, datePrecision: place.existence.start.precision,
               dateIsApproximate: place.existence.start.isApproximate, locationPrecision: place.locationPrecision)
    }

    public static func assess(_ event: HistoricalEvent) -> Assessment {
        assess(declared: event.evidence, sources: event.sources, datePrecision: event.date.start.precision,
               dateIsApproximate: event.date.start.isApproximate, locationPrecision: event.locationPrecision)
    }
}
