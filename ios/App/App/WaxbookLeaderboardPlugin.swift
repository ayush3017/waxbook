import Capacitor
import GameKit
import UIKit

@objc(WaxbookLeaderboardPlugin)
public final class WaxbookLeaderboardPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "WaxbookLeaderboardPlugin"
    public let jsName = "WaxbookLeaderboard"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submit", returnType: CAPPluginReturnPromise)
    ]

    private let leaderboardID: String
    @MainActor private var busy = false
    @MainActor private var login: CheckedContinuation<Bool, Never>?

    init(leaderboardID: String) {
        self.leaderboardID = leaderboardID
        super.init()
    }

    // Authenticate on a leaderboard tap. GameKit can call the handler several times,
    // including on a later account change. Never repeat the player's original action.
    @MainActor private func authenticate() async -> Bool {
        let player = GKLocalPlayer.local
        if player.isAuthenticated { return true }
        return await withCheckedContinuation { continuation in
            self.login = continuation
            player.authenticateHandler = { [weak self] controller, error in
                Task { @MainActor in
                    guard let self, let pending = self.login else { return }
                    if let controller {
                        if let host = self.bridge?.viewController, host.presentedViewController == nil {
                            host.present(controller, animated: true)
                            return
                        }
                    }
                    self.login = nil
                    pending.resume(returning: controller == nil && error == nil && GKLocalPlayer.local.isAuthenticated)
                }
            }
        }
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
                call.reject("Weekly Rush is unavailable.", "UNAVAILABLE")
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
