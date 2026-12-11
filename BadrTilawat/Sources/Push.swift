import UIKit
import UserNotifications

/// Instant notifications (2.10.218): the site sends «تلاوة جديدة» and the Two Harams' prayers through Apple's service the
/// moment they are published. The app gives the site its device token (with its language) once notifications are allowed.
/// While that works, the background check (NewTracks) no longer announces the same recitations a second time.
enum Push {
    static let okKey = "apnsOK"
    /// at launch and whenever the app comes back: registered only if the person allowed notifications (never asks itself)
    static func start() {
        Task {
            let s = await UNUserNotificationCenter.current().notificationSettings()
            guard s.authorizationStatus == .authorized || s.authorizationStatus == .provisional else { return }
            await MainActor.run { UIApplication.shared.registerForRemoteNotifications() }
        }
    }
    static func token(_ d: Data) {
        let tok = d.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(tok, forKey: "apnsTok")
        register(tok)
    }
    /// the followed imams changed («تنبيهات الأئمة»): the site learns them, to tell this phone when one leads out of the timetable
    static func followsChanged() { if let tok = UserDefaults.standard.string(forKey: "apnsTok"), !tok.isEmpty { register(tok) } else { start() } }
    private static func register(_ tok: String) {
        let imams = Haram.follows.sorted().joined(separator: ",")
        Task {
            var req = URLRequest(url: URL(string: Repo.ajax + "?action=bz&do=apns_reg")!)
            req.httpMethod = "POST"
            // the app's own User-Agent (its version and iOS): the dashboard names this phone when sending to one device
            req.setValue(Repo.ua, forHTTPHeaderField: "User-Agent")
            req.setValue("application/x-www-form-urlencoded; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = "token=\(tok)&lang=\(L.code)&imams=\(imams)".data(using: .utf8)
            guard let (data, r) = try? await URLSession.shared.data(for: req), (r as? HTTPURLResponse)?.statusCode == 200,
                  let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
            // «on»: the site has its Apple key — only then the site announces, and the background check stays quiet
            UserDefaults.standard.set((j["on"] as? Bool) == true, forKey: okKey)
        }
    }
}
