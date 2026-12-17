import Capacitor
import GameKit
import UIKit

@objc(WaxbookLeaderboardPlugin)
public final class WaxbookLeaderboardPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "WaxbookLeaderboardPlugin"
    public let jsName = "WaxbookLeaderboard"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submit", returnType: CAPPluginReturnPromise)
    ]

    private let leaderboardID: String
    @MainActor private var busy = false
    @MainActor private var login: CheckedContinuation<Bool, Never>?
    @MainActor private var attempt = 0
    @MainActor private var presentingLogin = false

    init(leaderboardID: String) {
        self.leaderboardID = leaderboardID
        super.init()
    }

    // Launch sign-in is independent of the first weekly period and never opens a board.
    @objc func signIn(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard !busy else {
                call.reject("Game Center is busy.", "BUSY")
                return
            }
            busy = true
            defer { busy = false }
            let authenticated = await authenticate()
            call.resolve(["authenticated": authenticated])
        }
    }

    // At cold launch the web view can load before its controller is on screen.
    @MainActor private func presentationHost() async -> UIViewController? {
        for _ in 0..<40 {
            if let host = bridge?.viewController, host.presentedViewController == nil,
               host.viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive {
                return host
            }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        return nil
    }

    @MainActor private func finishLogin(_ authenticated: Bool) {
        let pending = login
        login = nil
        presentingLogin = false
        pending?.resume(returning: authenticated)
        // Later account changes update the UI without replaying a leaderboard action.
        notifyListeners("authenticationChanged", data: ["authenticated": authenticated])
    }

    @MainActor private func authenticate() async -> Bool {
        let player = GKLocalPlayer.local
        if attempt > 0 && player.isAuthenticated { return true }
        attempt += 1
        let current = attempt
        let result: Bool = await withCheckedContinuation { continuation in
            self.login = continuation
            player.authenticateHandler = { [weak self] controller, _ in
                Task { @MainActor in
                    guard let self, self.attempt == current else { return }
                    guard let controller else {
                        self.finishLogin(GKLocalPlayer.local.isAuthenticated)
                        return
                    }
                    // A later account change can require sign-in again. Wait for a player tap.
                    guard self.login != nil else {
                        self.finishLogin(false)
                        return
                    }
                    guard !self.presentingLogin else { return }
                    self.presentingLogin = true
                    let host = await self.presentationHost()
                    guard self.attempt == current, self.login != nil else { return }
                    guard let host else { return self.finishLogin(false) }
                    host.present(controller, animated: true)
                }
            }
            // Recover from a missing initial callback. Never time out a player using Apple's sheet.
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 12_000_000_000)
                guard let self, self.attempt == current, self.login != nil, !self.presentingLogin else { return }
                self.finishLogin(GKLocalPlayer.local.isAuthenticated)
            }
        }
        // Let the system sheet dismiss before another native prompt or leaderboard.
        _ = await presentationHost()
        return result && player.isAuthenticated
    }

    @objc func show(_ call: CAPPluginCall) {
        Task { @MainActor in await self.perform(call, entry: nil) }
    }

    @objc func submit(_ call: CAPPluginCall) {
        guard let score = call.getInt("score"), (1...2_000_000).contains(score), score % 50 == 0,
              let milliseconds = call.getDouble("weekStartMs"), milliseconds.isFinite else {
            call.reject("Invalid Weekly Rush score.", "INVALID_SCORE")
            return
        }
        let start = Date(timeIntervalSince1970: milliseconds / 1000)
        Task { @MainActor in await self.perform(call, entry: (score, start)) }
    }

    @MainActor private func perform(_ call: CAPPluginCall, entry: (score: Int, start: Date)?) async {
        guard !busy else {
            call.reject("Game Center is busy.", "BUSY")
            return
        }
        busy = true
        defer { busy = false }
        guard await authenticate() else {
            call.reject("Sign in to Game Center to continue.", "SIGN_IN_REQUIRED")
            return
        }

        do {
            let boards = try await GKLeaderboard.loadLeaderboards(IDs: [leaderboardID])
            guard let board = boards.first, board.type == .recurring, let start = board.startDate,
                  start <= Date(), Date() < start.addingTimeInterval(board.duration) else {
                call.reject("There is no active Weekly Rush leaderboard.", "NO_ACTIVE_WEEK")
                return
            }
            if let entry {
                // Only the occurrence that produced this score is eligible after sign-in.
                guard start == entry.start, board.duration == 7 * 86400 else {
                    call.reject("This score belongs to another week.", "WEEK_ENDED")
                    return
                }
                try await board.submitScore(entry.score, context: 0, player: GKLocalPlayer.local)
            } else if #available(iOS 18.0, *) {
                GKAccessPoint.shared.trigger(leaderboardID: leaderboardID, playerScope: .global,
                                             timeScope: .allTime, handler: nil)
            } else {
                guard let host = bridge?.viewController, host.presentedViewController == nil else {
                    call.reject("Game Center is busy.", "BUSY")
                    return
                }
                let controller = GKGameCenterViewController(leaderboardID: leaderboardID,
                                                            playerScope: .global, timeScope: .allTime)
                controller.gameCenterDelegate = self
                host.present(controller, animated: true)
            }
            call.resolve()
        } catch {
            call.reject("Game Center is unavailable.", "UNAVAILABLE", error)
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
