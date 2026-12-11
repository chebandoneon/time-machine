import SwiftUI
import TimeMachineKit

/// The historian: answers questions about the current place, city and year using only retrieved
/// records. With no backend configured, or when the AI service fails, it falls back to listing the
/// matching records verbatim and says so.
struct AssistantView: View {
    struct Exchange: Identifiable {
        let id = UUID()
        let question: String
        var answer: AssistantAnswer?
        var notice: String?
    }

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    var placeId: String? = nil

    @State private var question = ""
    @State private var exchanges: [Exchange] = []
    @State private var isAsking = false
    @FocusState private var focused: Bool

    private var place: HistoricalPlace? { placeId.flatMap { model.placesById[$0] } }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    contextHeader
                    if exchanges.isEmpty { suggestions }
                    ForEach(exchanges) { ex in
                        ExchangeView(exchange: ex).id(ex.id)
                    }
                    if isAsking { HStack { ProgressView(); Text("Consulting the records…").font(Theme.Fonts.caption) } }
                }
                .padding(16)
            }
            .onChange(of: exchanges.count) { if let last = exchanges.last { withAnimation { proxy.scrollTo(last.id, anchor: .top) } } }
        }
        .background(Theme.Colors.paper)
        .safeAreaInset(edge: .bottom) { inputBar }
        .navigationTitle("Ask the historian")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
    }

    private var contextHeader: some View {
        Card {
            VStack(alignment: .leading, spacing: 6) {
                Text("ASKING ABOUT").font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.accent)
                Text([place?.name, model.selectedCity?.name, model.selectedYearLabel].compactMap { $0 }.joined(separator: " · "))
                    .font(Theme.Fonts.headline)
                Text(model.isAIConfigured
                     ? "Answers are written by an AI model from Time Machine's records only, with each claim labelled and linked to its source."
                     : "AI is not configured on this build. Answers list the matching curated records verbatim, without AI.")
                    .font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
            }
        }
    }

    private var suggestions: some View {
        let prompts: [String] = place != nil
            ? ["Who built this and when?", "How did it change over the centuries?", "What is legend and what is documented here?"]
            : ["What stood here in \(model.selectedYearLabel)?", "Who governed the city then?", "Which events happened nearby?"]
        return VStack(alignment: .leading, spacing: 8) {
            ForEach(prompts, id: \.self) { p in
                Button(p) { question = p; Task { await ask() } }
                    .buttonStyle(.bordered).font(Theme.Fonts.caption)
            }
        }
    }

    private var inputBar: some View {
        HStack(spacing: 8) {
            TextField("Ask about this place and time", text: $question, axis: .vertical)
                .lineLimit(1...4)
                .focused($focused)
                .textFieldStyle(.roundedBorder)
                .onSubmit { Task { await ask() } }
            Button { Task { await ask() } } label: { Image(systemName: "arrow.up.circle.fill").font(.title2) }
                .disabled(question.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isAsking)
                .accessibilityLabel("Send question")
        }
        .padding(12)
        .background(.bar)
    }

    private func ask() async {
        let q = question.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty, !isAsking else { return }
        guard let context = model.historianContext(question: String(q.prefix(600)), placeId: placeId) else { return }
        question = ""
        focused = false
        isAsking = true
        var exchange = Exchange(question: q)
        do {
            exchange.answer = try await model.assistant.answer(question: q, context: context)
        } catch {
            // AI unavailable: never leave the user without an answer — fall back to the records themselves.
            exchange.notice = "The AI service is unavailable (\(error.localizedDescription)). Showing matching records instead."
            exchange.answer = try? await model.fallbackAssistant.answer(question: q, context: context)
        }
        exchanges.append(exchange)
        isAsking = false
    }
}

private struct ExchangeView: View {
    @Environment(AppModel.self) private var model
    let exchange: AssistantView.Exchange

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(exchange.question).font(Theme.Fonts.headline)
                .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.Colors.accent.opacity(0.1), in: RoundedRectangle(cornerRadius: 10))
            if let notice = exchange.notice {
                Label(notice, systemImage: "exclamationmark.triangle").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.interpretation)
            }
            if let a = exchange.answer {
                HStack {
                    Label(a.origin == .aiGrounded ? "AI answer from records\(a.model.map { " · \($0)" } ?? "")" : "Records only · no AI",
                          systemImage: a.origin == .aiGrounded ? "sparkles" : "archivebox")
                        .font(Theme.Fonts.overline).foregroundStyle(Theme.Colors.secondaryInk)
                }
                if a.insufficientEvidence {
                    Label("The records don't contain enough to answer this reliably.", systemImage: "questionmark.diamond")
                        .font(Theme.Fonts.body)
                }
                if !a.summary.isEmpty { Text(a.summary).font(Theme.Fonts.body) }
                ForEach(a.claims) { claim in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(claim.text).font(Theme.Fonts.body)
                        HStack(spacing: 8) {
                            EvidenceBadge(evidence: claim.evidence, compact: true)
                            ForEach(claim.recordIds, id: \.self) { rid in recordLink(rid) }
                        }
                        ForEach(claim.sourceURLs, id: \.self) { s in
                            if let url = URL(string: s) { Link(url.host() ?? s, destination: url).font(Theme.Fonts.caption) }
                        }
                    }
                    .padding(10)
                    .background(Theme.Colors.card, in: RoundedRectangle(cornerRadius: 10))
                }
                ForEach(a.caveats, id: \.self) { c in
                    Label(c, systemImage: "info.circle").font(Theme.Fonts.caption).foregroundStyle(Theme.Colors.secondaryInk)
                }
            } else {
                Text("No answer could be produced.").font(Theme.Fonts.caption)
            }
        }
    }

    @ViewBuilder private func recordLink(_ rid: String) -> some View {
        let parts = rid.split(separator: ":", maxSplits: 1).map(String.init)
        if parts.count == 2, parts[0] == "place", let p = model.placesById[parts[1]] {
            Button(p.name) { model.open(p) }.font(Theme.Fonts.caption)
        } else if parts.count == 2, parts[0] == "event", let e = model.eventsById[parts[1]] {
            Button(e.title) { model.open(e) }.font(Theme.Fonts.caption).lineLimit(1)
        }
    }
}
