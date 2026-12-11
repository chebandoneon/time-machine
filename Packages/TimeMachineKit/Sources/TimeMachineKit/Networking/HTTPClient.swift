import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum HTTPError: Error, LocalizedError, Sendable, Equatable {
    case invalidResponse
    case status(Int, body: String?)
    case rateLimited(retryAfterSeconds: Double?)
    case transport(String)
    case cancelled

    public var errorDescription: String? {
        switch self {
        case .invalidResponse: return "The server returned an invalid response."
        case .status(let code, _): return "The server returned an error (HTTP \(code))."
        case .rateLimited: return "The service is busy (rate limit reached). Please try again shortly."
        case .transport(let message): return "Connection problem: \(message)"
        case .cancelled: return "The request was cancelled."
        }
    }

    public var isRetryable: Bool {
        switch self {
        case .rateLimited, .transport: return true
        case .status(let code, _): return code >= 500
        default: return false
        }
    }
}

/// Abstraction over the transport so services can be unit-tested without the network.
public protocol HTTPTransport: Sendable {
    func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

public struct URLSessionTransport: HTTPTransport {
    private let session: URLSession
    public init(session: URLSession = .shared) { self.session = session }

    public func send(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: request)
        } catch is CancellationError {
            throw HTTPError.cancelled
        } catch {
            throw HTTPError.transport(error.localizedDescription)
        }
        guard let http = response as? HTTPURLResponse else { throw HTTPError.invalidResponse }
        return (data, http)
    }
}

/// Spaces requests to one host so we stay inside public API etiquette (e.g. Wikimedia asks for
/// modest request rates and a descriptive User-Agent).
public actor RequestThrottle {
    private let minimumInterval: TimeInterval
    private var nextAllowed: Date = .distantPast

    public init(requestsPerSecond: Double) {
        minimumInterval = requestsPerSecond > 0 ? 1 / requestsPerSecond : 0
    }

    /// Returns how long the caller must wait before sending; reserves the slot.
    public func reserve(now: Date = Date()) -> TimeInterval {
        let start = max(now, nextAllowed)
        nextAllowed = start.addingTimeInterval(minimumInterval)
        return start.timeIntervalSince(now)
    }
}

public struct RetryPolicy: Sendable {
    public let maxAttempts: Int
    public let baseDelay: TimeInterval
    public let maxDelay: TimeInterval

    public init(maxAttempts: Int = 3, baseDelay: TimeInterval = 0.5, maxDelay: TimeInterval = 8) {
        self.maxAttempts = maxAttempts; self.baseDelay = baseDelay; self.maxDelay = maxDelay
    }

    public static let none = RetryPolicy(maxAttempts: 1)

    /// Exponential backoff; a server-provided Retry-After wins when present.
    public func delay(forAttempt attempt: Int, retryAfter: Double?) -> TimeInterval {
        if let retryAfter { return min(maxDelay, max(0, retryAfter)) }
        return min(maxDelay, baseDelay * pow(2, Double(attempt - 1)))
    }
}

/// JSON-over-HTTP client with throttling, retries and Retry-After handling.
public struct HTTPClient: Sendable {
    public let transport: HTTPTransport
    public let userAgent: String
    public let throttle: RequestThrottle?
    public let retry: RetryPolicy
    private let sleeper: @Sendable (TimeInterval) async throws -> Void

    public init(transport: HTTPTransport = URLSessionTransport(), userAgent: String, throttle: RequestThrottle? = nil,
                retry: RetryPolicy = RetryPolicy(),
                sleeper: @escaping @Sendable (TimeInterval) async throws -> Void = { seconds in
                    if seconds > 0 { try await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000)) }
                }) {
        self.transport = transport; self.userAgent = userAgent; self.throttle = throttle; self.retry = retry
        self.sleeper = sleeper
    }

    public func data(for request: URLRequest) async throws -> Data {
        var request = request
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        if request.value(forHTTPHeaderField: "Accept") == nil {
            request.setValue("application/json", forHTTPHeaderField: "Accept")
        }
        var attempt = 0
        while true {
            attempt += 1
            if let throttle {
                let wait = await throttle.reserve()
                try await sleeper(wait)
            }
            do {
                let (data, response) = try await transport.send(request)
                switch response.statusCode {
                case 200..<300:
                    return data
                case 429:
                    let retryAfter = response.value(forHTTPHeaderField: "Retry-After").flatMap(Double.init)
                    throw HTTPError.rateLimited(retryAfterSeconds: retryAfter)
                default:
                    throw HTTPError.status(response.statusCode, body: String(data: data.prefix(500), encoding: .utf8))
                }
            } catch let error as HTTPError {
                guard error.isRetryable, attempt < retry.maxAttempts else { throw error }
                var retryAfter: Double? = nil
                if case .rateLimited(let ra) = error { retryAfter = ra }
                try await sleeper(retry.delay(forAttempt: attempt, retryAfter: retryAfter))
            }
        }
    }

    public func decode<T: Decodable>(_ type: T.Type, from request: URLRequest, decoder: JSONDecoder = JSONDecoder()) async throws -> T {
        let data = try await data(for: request)
        return try decoder.decode(T.self, from: data)
    }
}
