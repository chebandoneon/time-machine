import Foundation

/// Runtime configuration read from Info.plist, which is filled from `Config/*.xcconfig` at build time.
/// No secrets are compiled into the app: the Supabase anon key is a publishable key protected by
/// row-level security, and the AI provider key lives only in the backend function's secrets.
struct AppConfiguration {
    /// e.g. "abcdefgh.supabase.co" (host only: `//` starts a comment in xcconfig files).
    let supabaseHost: String?
    let supabaseAnonKey: String?
    /// Contact used in the Wikimedia User-Agent, as their API etiquette requires. Not personal data:
    /// set it to a project URL or a project mailbox.
    let wikimediaContact: String
    let appVersion: String

    static let current: AppConfiguration = {
        let info = Bundle.main.infoDictionary ?? [:]
        func value(_ key: String) -> String? {
            guard let v = info[key] as? String else { return nil }
            let trimmed = v.trimmingCharacters(in: .whitespaces)
            // Unset build settings arrive as "" or as the literal "$(KEY)".
            return trimmed.isEmpty || trimmed.hasPrefix("$(") ? nil : trimmed
        }
        return AppConfiguration(
            supabaseHost: value("TM_SUPABASE_HOST"),
            supabaseAnonKey: value("TM_SUPABASE_ANON_KEY"),
            wikimediaContact: value("TM_WIKIMEDIA_CONTACT") ?? "https://github.com/your-org/time-machine",
            appVersion: (info["CFBundleShortVersionString"] as? String) ?? "0.1")
    }()

    var isBackendConfigured: Bool { supabaseHost != nil && supabaseAnonKey != nil }

    var askHistorianURL: URL? {
        supabaseHost.flatMap { URL(string: "https://\($0)/functions/v1/ask-historian") }
    }

    var userAgent: String { "TimeMachine/\(appVersion) (iOS; \(wikimediaContact))" }
}
