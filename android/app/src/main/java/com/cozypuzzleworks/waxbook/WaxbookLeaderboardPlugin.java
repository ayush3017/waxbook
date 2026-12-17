package com.cozypuzzleworks.waxbook;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.GamesActivityResultCodes;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.LeaderboardsClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.leaderboard.LeaderboardVariant;
import com.google.android.gms.tasks.Task;
import java.util.function.Consumer;

@CapacitorPlugin(name = "WaxbookLeaderboard")
public final class WaxbookLeaderboardPlugin extends Plugin {
    private static final long WEEK_MS = 7L * 86400000;
    private static final long FIRST_SUNDAY_MS = 3L * 86400000 + 7L * 3600000; // Jan 4, 1970 at 07:00 UTC

    private String leaderboardId() {
        return getContext().getString(R.string.play_games_rush_leaderboard_id);
    }

    private void unavailable(PluginCall call) {
        call.reject("Google Play Games is unavailable.", "UNAVAILABLE");
    }

    // A profile creation prompt is only allowed after a player taps a leaderboard action.
    private void withPlayer(PluginCall call, Consumer<LeaderboardsClient> action) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                GamesSignInClient auth = PlayGames.getGamesSignInClient(activity);
                auth.isAuthenticated().continueWithTask(status -> {
                    if (!status.isSuccessful() || status.getResult().isAuthenticated()
                        || activity.isFinishing() || activity.isDestroyed()) return status;
                    return auth.signIn();
                }).addOnCompleteListener(result -> {
                    if (activity.isFinishing() || activity.isDestroyed()) {
                        unavailable(call);
                    } else if (!result.isSuccessful() || !result.getResult().isAuthenticated()) {
                        call.reject("Sign in to Google Play Games to continue.", "SIGN_IN_REQUIRED");
                    } else {
                        try {
                            action.accept(PlayGames.getLeaderboardsClient(activity));
                        } catch (RuntimeException error) {
                            unavailable(call);
                        }
                    }
                });
            } catch (RuntimeException error) {
                unavailable(call);
            }
        });
    }

    @PluginMethod
    public void show(PluginCall call) {
        withPlayer(call, client -> {
            Task<Intent> intent = client.getLeaderboardIntent(leaderboardId(), LeaderboardVariant.TIME_SPAN_WEEKLY);
            intent.addOnCompleteListener(result -> {
                if (!result.isSuccessful() || getActivity().isDestroyed() || getActivity().isFinishing()) {
                    unavailable(call);
                    return;
                }
                try {
                    startActivityForResult(call, result.getResult(), "closed");
                } catch (RuntimeException error) {
                    unavailable(call);
                }
            });
        });
    }

    @ActivityCallback
    private void closed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        int code = result.getResultCode();
        if (code == GamesActivityResultCodes.RESULT_RECONNECT_REQUIRED ||
            code == GamesActivityResultCodes.RESULT_SIGN_IN_FAILED) {
            call.reject("Sign in to Google Play Games to continue.", "SIGN_IN_REQUIRED");
        } else if (code == Activity.RESULT_OK || code == Activity.RESULT_CANCELED) {
            call.resolve();
        } else {
            unavailable(call);
        }
    }

    static boolean currentWeek(long start, long now) {
        return start == FIRST_SUNDAY_MS + Math.floorDiv(now - FIRST_SUNDAY_MS, WEEK_MS) * WEEK_MS;
    }

    @PluginMethod
    public void submit(PluginCall call) {
        Integer score = call.getInt("score");
        Long start = call.getLong("weekStartMs");
        if (score == null || score <= 0 || score > 2000000 || score % 50 != 0 || start == null) {
            call.reject("Invalid Weekly Rush score.", "INVALID_SCORE");
            return;
        }
        withPlayer(call, client -> {
            // Authentication may have crossed the reset. Never carry a score into a new week.
            if (!currentWeek(start, System.currentTimeMillis())) {
                call.reject("This week has ended.", "WEEK_ENDED");
                return;
            }
            client.submitScoreImmediate(leaderboardId(), score).addOnCompleteListener(result -> {
                if (result.isSuccessful()) call.resolve();
                else unavailable(call);
            });
        });
    }
}
