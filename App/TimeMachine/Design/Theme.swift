import SwiftUI
import TimeMachineKit

/// Restrained, editorial palette: parchment and ink in light mode, deep slate in dark mode,
/// with a single oxidised-bronze accent. Colours adapt automatically via asset-free dynamic colours.
enum Theme {
    enum Colors {
        static let accent = dynamic(light: (0.62, 0.36, 0.18), dark: (0.86, 0.62, 0.38))      // bronze
        static let ink = dynamic(light: (0.13, 0.12, 0.11), dark: (0.93, 0.91, 0.87))
        static let secondaryInk = dynamic(light: (0.40, 0.37, 0.33), dark: (0.66, 0.63, 0.58))
        static let paper = dynamic(light: (0.97, 0.95, 0.91), dark: (0.09, 0.10, 0.11))
        static let card = dynamic(light: (1.0, 0.99, 0.97), dark: (0.14, 0.15, 0.16))
        static let hairline = dynamic(light: (0.85, 0.81, 0.75), dark: (0.25, 0.26, 0.27))

        static let documented = dynamic(light: (0.20, 0.45, 0.33), dark: (0.45, 0.75, 0.58))
        static let interpretation = dynamic(light: (0.70, 0.50, 0.10), dark: (0.92, 0.74, 0.35))
        static let speculative = dynamic(light: (0.55, 0.30, 0.55), dark: (0.80, 0.60, 0.85))

        static func evidence(_ e: EvidenceClass) -> Color {
            switch e {
            case .documentedFact: return documented
            case .interpretation: return interpretation
            case .speculative: return speculative
            }
        }

        /// One muted hue per category family so markers stay distinguishable without being loud.
        static func category(_ c: PlaceCategory) -> Color {
            switch c {
            case .romanEmpire, .ancientCivilization: return dynamic(light: (0.60, 0.22, 0.18), dark: (0.90, 0.48, 0.42))
            case .religiousMonument: return dynamic(light: (0.25, 0.32, 0.55), dark: (0.55, 0.65, 0.92))
            case .fortification: return dynamic(light: (0.35, 0.35, 0.35), dark: (0.72, 0.72, 0.72))
            case .archaeologicalSite, .lostCity: return dynamic(light: (0.50, 0.38, 0.20), dark: (0.85, 0.70, 0.45))
            case .infrastructure, .tradeRoute: return dynamic(light: (0.18, 0.45, 0.50), dark: (0.45, 0.78, 0.82))
            case .medievalSettlement, .historicalBuilding, .battleOrEvent: return dynamic(light: (0.30, 0.42, 0.28), dark: (0.60, 0.78, 0.55))
            }
        }

        private static func dynamic(light: (Double, Double, Double), dark: (Double, Double, Double)) -> Color {
            Color(UIColor { traits in
                let c = traits.userInterfaceStyle == .dark ? dark : light
                return UIColor(red: c.0, green: c.1, blue: c.2, alpha: 1)
            })
        }
    }

    enum Fonts {
        static let display = Font.system(.largeTitle, design: .serif).weight(.semibold)
        static let title = Font.system(.title2, design: .serif).weight(.semibold)
        static let headline = Font.system(.headline, design: .serif)
        static let body = Font.system(.body, design: .default)
        static let caption = Font.system(.caption, design: .default)
        static let year = Font.system(size: 34, weight: .semibold, design: .serif).monospacedDigit()
        static let overline = Font.system(.caption2, design: .default).weight(.semibold).smallCaps()
    }
}

// MARK: - Reusable components

/// "Documented" / "Interpretation" / "Speculative" pill. Never omitted next to historical claims.
struct EvidenceBadge: View {
    let evidence: EvidenceClass
    var compact = false

    var body: some View {
        Label(compact ? evidence.shortLabel : evidence.displayName, systemImage: symbol)
            .font(Theme.Fonts.caption.weight(.medium))
            .padding(.horizontal, 8).padding(.vertical, 3)
            .foregroundStyle(Theme.Colors.evidence(evidence))
            .background(Theme.Colors.evidence(evidence).opacity(0.12), in: Capsule())
            .accessibilityLabel("Evidence: \(evidence.displayName)")
    }

    private var symbol: String {
        switch evidence {
        case .documentedFact: return "checkmark.seal"
        case .interpretation: return "text.magnifyingglass"
        case .speculative: return "wand.and.stars"
        }
    }
}

struct ConfidenceBadge: View {
    let confidence: ConfidenceLevel
    var body: some View {
        HStack(spacing: 2) {
            ForEach(0..<3) { i in
                Capsule().frame(width: 10, height: 4)
                    .foregroundStyle(i < filled ? Theme.Colors.accent : Theme.Colors.hairline)
            }
            Text("\(confidence.displayName) confidence").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                .padding(.leading, 4)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(confidence.displayName) confidence")
    }
    private var filled: Int { confidence == .high ? 3 : confidence == .medium ? 2 : 1 }
}

struct ProvenanceTag: View {
    let provenance: DataProvenance
    var body: some View {
        Label(provenance.displayName, systemImage: provenance == .liveExternal ? "antenna.radiowaves.left.and.right" : "archivebox")
            .font(Theme.Fonts.caption)
            .foregroundStyle(Theme.Colors.secondaryInk)
    }
}

/// Numbered source list with licence and verification state. Links open in the browser.
struct SourceList: View {
    let sources: [HistoricalSource]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(sources.enumerated()), id: \.offset) { index, source in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("\(index + 1).").font(Theme.Fonts.caption.monospacedDigit()).foregroundStyle(Theme.Colors.secondaryInk)
                    VStack(alignment: .leading, spacing: 2) {
                        if let url = source.url {
                            Link(source.name, destination: url).font(Theme.Fonts.body)
                        } else {
                            Text(source.name).font(Theme.Fonts.body)
                        }
                        Text([source.type.displayName, source.licence, verificationText(source)].compactMap { $0 }.joined(separator: " · "))
                            .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                    }
                }
            }
        }
    }

    private func verificationText(_ s: HistoricalSource) -> String {
        switch s.verification {
        case .verified: return "checked \(s.accessedOn ?? "")"
        case .unverified: return "not yet machine-checked"
        case .disputed: return "flagged for review"
        }
    }
}

struct SectionHeader: View {
    let title: String
    var body: some View {
        Text(title).font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.accent).padding(.top, 8)
            .accessibilityAddTraits(.isHeader)
    }
}

struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.Colors.card, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.Colors.hairline, lineWidth: 0.5))
    }
}
