# Waxbook

Waxbook is an offline-first crayon puzzle game for web, Android and iOS. Overlap colored stamps, use tape and folds, earn illustrated stickers, and send playable challenges.

## Run and verify

Use Node 24 and run commands from the repository root.

- `npm ci` installs locked dependencies.
- `npm run dev` starts Vite for local editing.
- `npm run build` checks TypeScript and builds the website in `dist/`.
- `npm run serve` serves that build and weekly rankings on loopback port 4175. It needs a writable SQLite file.
- `npm test` exercises level generation, invite validation, calendar rewards, migration and the HTTP service.
- `npx playwright install chromium --only-shell` installs the browser for automated checks.
- `npm run test:ui` runs the interaction tests against the current build and an in-memory database. Build first.
- `npm run standalone` generates a double-clickable offline copy in `marketing-output/Waxbook.html`.
- `npm run cap:sync` rebuilds and syncs Android and iOS. Use Android Studio or Xcode for signing, native billing, consent, sharing and haptic tests.

## Play

New notebooks open with two layers of First Bloom already stamped. Place the blue T over the yellow T. Fresh starts the full puzzle. Returning players keep their saved campaign page, unlocked pages, records, palettes, Rush best and Daily dates. Previous streak values counted wins, so streaks are reconstructed from dated activity. Old undated wins cannot be assigned a calendar day.

- **Pages** opens 20 themed chapters of 10 handcrafted puzzles. The highlighted page is your last visit. The Play button jumps to the furthest unlocked page. Complete a chapter to earn a sticker you can pin in your sketchbook. Clear Golden Crown on page 200 to start endless play on page 201.
- Every fifth campaign page reveals a mystery print. The first three Pocket Garden prints are always available from the sketchbook. Other illustrations unlock through Pages, Sunday Dailies and friend invites.
- Tap the sticker strip to pin or swap prints in six spaces. Complete three illustrations in a book to unlock its cover and crayon palette. Non-classic covers tint the paper and page turn and animate stickers.
- Daily uses local calendar dates. Three unique completions in a Monday–Sunday week earn a permanent cover. The first is Meadow. Every month has six seasonal stickers and a dated cover. Consecutive-day streaks are separate from these rewards.
- Weekly Rush gives players the same sequence for each competition week. Reach 1,200 points for Lightning. **View leaderboard** opens platform rankings. **Post score** submits the current weekly best using the signed-in player’s profile. Playing, opening the Rush sheet and viewing the leaderboard never post a score.
- On iOS, Doodle is a private drawing space. Only built-in pages, free pictures and Daily puzzles can be shared from their completion screens. The app checks pasted invites and links and rejects custom Doodle codes, including ones created before this change.
- On Android and the web, Doodle supports 1–64 recorded moves per invitation. Undo and clearing respect the recorded history. A WB1 code encodes a replay, including shape, orientation and fold changes. The recipient sees a clean puzzle. Codes are public, reversible and unauthenticated. They contain no free-form player text.
- Hints are free on web. Native players have one free hint per local day, optional rewarded hints, free goal peeks and an always-free rescue after running out of stamps. A hint can rewind a dead end. Ad-free players get unlimited hints. The first app document session has no interstitials. Later interstitials require four first clears beyond Page 3 and a 90-second cooldown, and run only on Continue.

## Campaign content

The first three chapters use the original tutorial layouts. The remaining 170 pages use named stamp placements and per-page clues in [chapters.ts](src/game/chapters.ts). The game replays the placements to build each target and guide hints. Tests cover board bounds, unique artwork, redundant moves, chapter rewards and the transition to endless play.

Existing players keep their page access, stars and sticker art. For replaced procedural pages, the first clear of the new design starts a separate best stamp count. Old `WB1-p` invites still open the original seeded puzzles. New designs use `WB1-c` invites. An invite lets a friend try a locked page without advancing the campaign.

## Hosting and release

Copy `.env.example` to `.env.local` and set only applicable **public** build variables. Rebuild and sync after changing them. Never put private keys in Vite variables.

1. To host the playable web game, serve `dist/` at an HTTPS site or run `npm run serve` behind an HTTPS reverse proxy. The bundled server hosts the site at the origin root. Forward `/rush` for weekly rankings. Set runtime `HOST`, `PORT`, `WAXBOOK_DB` and `WAXBOOK_ORIGINS` as appropriate. The last is a comma-separated list of allowed external origins. Store the database outside the public site on persistent storage. Apply request limits at the proxy.
2. Set `VITE_PLAY_URL` to the public web game URL on native builds. Without it, native players can send codes and use **Sketchbook → Enter invite**. Web builds link to their own page by default. The standalone file falls back to codes. The challenge fragment does not require a backend. Add the iOS and Android store URLs to show install links on friend results. Web and native saves are device-local and separate.
3. The bundled server hosts the Weekly Rush top ten at `/rush`. Opening Weekly Rush fetches the standings. **Post score anonymously** sends the player’s weekly best and a random device key. The server hashes the key with the week, shows an Artist alias and deletes scores for weeks older than 14 days at startup. Static sites can opt into that browser leaderboard with `VITE_SERVICE_URL`. The native apps ignore it, even when platform sign-in fails.
4. The existing mobile workflow builds the debug APK and the iOS simulator target. Set the public repository variables in that workflow for hosted services. Native SDKs and a Mac for iOS are still required to verify device behavior.

## Weekly Rush leaderboards

iOS uses Game Center and Android uses Google Play Games Services v2. Each platform has separate standings and handles its own players. No Waxbook server is needed. Without a connection or a signed-in player, local play and personal bests remain available. Waxbook never queues a failed submission for a later week.

Both native competitions start Sunday at **07:00 UTC** following [Google’s weekly reset](https://developer.android.com/games/pgs/leaderboards). The native puzzle seed and the eligible score use that same boundary. Previous local Monday records still count for all-time bests and awards. They cannot be reposted into a new competition. Browser play and Daily rewards keep their existing local Monday schedule.

### iOS

Waxbook starts Game Center sign-in once at launch when the leaderboard ID is configured. GameKit can authenticate silently or supply its own sign-in screen. The game remains playable if the player cancels. Open **Rush** to check sign-in status. **View leaderboard** and **Post score** can retry sign-in. Only **Post score** submits a score. Launch authentication works before the first competition opens. Ad consent waits for the sign-in attempt.

1. [Waxbook in App Store Connect](https://appstoreconnect.apple.com/apps/6848502991) has **Weekly Rush** as its default recurring Game Center leaderboard. The ID is `com.cozypuzzleworks.waxbook.weeklyrush`. The first seven-day competition starts December 20, 2026 at 07:00 UTC. It repeats every seven days. Apple keeps the best submission per player and ranks integer scores from highest to lowest. The allowed range is 50–2,000,000 points.
2. Both Xcode configurations use this ID for `WAXBOOK_RUSH_LEADERBOARD_ID`. Leave the setting empty for a local-only build. GameKit checks the current occurrence and rejects a score if the start or duration differs. See [Apple’s recurring leaderboard guide](https://developer.apple.com/documentation/gamekit/creating-recurring-leaderboards).
3. Use automatic signing for `com.cozypuzzleworks.waxbook` with the Waxbook developer team. Keep the Game Center capability enabled on the App target and App ID. When signing changes, let Xcode refresh its managed provisioning profile during archive and distribution. Verify that the signed app and its embedded profile both have `com.apple.developer.game-center` enabled. The unsigned simulator workflow cannot validate distribution signing. Keep App Store Connect private keys outside this repository and out of the app.
4. For a release, check that Game Center is enabled on the app version, complete the leaderboard localizations and include the leaderboard version in the App Store review submission.

### Android

1. Set up [Play Games Services](https://developer.android.com/games/pgs/android/android-signin) for `com.cozypuzzleworks.waxbook`. Link Android credentials for each test and Play App Signing certificate using its SHA-1 fingerprint. Add tester accounts. Create a numeric **Weekly Rush** leaderboard with higher scores first. The game opens the weekly view. Google also maintains daily and all-time standings.
2. Set `PLAY_GAMES_PROJECT_ID` to the numeric Games Services project ID and `PLAY_GAMES_RUSH_LEADERBOARD_ID` to the generated leaderboard ID. Both are public build values. Use Gradle properties in `~/.gradle/gradle.properties` or environment variables locally, and repository variables of the same names for the mobile workflow. Rebuild after changing them. Leave both unset to disable Play Games and play locally.
3. The SDK can authenticate existing players at startup. New profile prompts wait for an explicit leaderboard action. The app checks sign-in again before showing rankings or submitting a score.

Before release, test with signed builds and authorized accounts. Check opening the board without a score, cancelling sign-in, posting a weekly best, posting a lower score from a second device, playing offline and the Sunday reset. Confirm the Game Center component is included in the release and publish the Play Games Services configuration with the app when ready.

## Native purchases

Waxbook uses StoreKit 2 on iOS and Google Play Billing on Android. Open **Notebook Settings → Notebook extras** to buy or restore. Tap the sticker strip and choose **Premium books** to find both books.

| Product ID | Permanent unlock |
| --- | --- |
| `premium_books` | Paper Lanterns and Winter Walk, three prints each |
| `no_ads` | Remove ads, get unlimited hints and claim the Sunshine cover without watching an ad |

1. In App Store Connect, create both IDs as non-consumable purchases for the app. In Google Play Console, create the same IDs as one-time products with a single default buy option. Set prices, localization and availability in each store. The app displays the store's formatted price and disables checkout for missing products.
2. Android reads the optional Base64 public licensing key from the Gradle environment variable `PLAY_BILLING_PUBLIC_KEY`. Use the matching GitHub Actions repository variable for CI. This enables an additional local signature check. Without it the app trusts the Play Billing client’s ownership query. The app acknowledges completed purchases and never consumes them. iOS accepts verified StoreKit transactions. Validation runs on the device. For stronger fraud protection, [Google recommends validating purchase tokens on a secure backend](https://developer.android.com/google/play/billing/security).
3. Ownership refreshes at launch, on return to the app and after store updates. Failed queries leave cached access intact. Pending payments do not unlock content. **Restore purchases** uses the same store account. There is no transfer between Apple and Google accounts.
4. After `npm run cap:sync`, test on signed builds using Apple’s sandbox and Google Play license testers. Check prices, cancellation, pending approvals, purchase, offline relaunch, reinstall, restore and refunds.

The browser game is ad-free. **Remove ads** explains what the one-time purchase unlocks in the mobile app. For free local play, `npm run dev` opens all six premium prints. To preview the production web build on a private network, set `WAXBOOK_PREVIEW=books` in the server environment before `npm run serve`. Leave it unset for public hosting. The preview never writes a purchase grant and is ignored by native builds.

## AdMob

The Privacy Policy link is always available in the menu. On mobile, Google UMP determines whether to show **Ad privacy options**. Waxbook checks this separately from permission to request ads. A failed check offers a retry. The ad SDK starts only when UMP allows ad requests. After closing the privacy form, Waxbook checks again before loading ads. On an ad-free install the game skips ad setup.

The [iOS Info.plist](ios/App/App/Info.plist) and [Android manifest](android/app/src/main/AndroidManifest.xml) contain the AdMob app IDs (`~`). Each platform’s interstitial and rewarded unit IDs (`/`) are in [adUnits.ts](src/services/adUnits.ts). Both extra hints and the Sunshine cover use the rewarded unit. Waxbook does not display banners.

Run `npm run cap:sync` after changing IDs. Debug builds use [Google’s iOS demo units](https://developers.google.com/admob/ios/test-ads) and [Android demo units](https://developers.google.com/admob/android/test-ads). Release builds use live units. Register test devices before testing live units. The browser preview is ad-free.

## Acquisition experiments

Run `npm run capture` with Chromium and FFmpeg available. It plays real puzzles and records four portrait videos with the game audio, plus two screenshot options at each of two phone sizes. Outputs go into `marketing-output/`. The browser captures are review drafts for store testing.

| Clip | Challenge path on the hosted game | Creative |
| --- | --- | --- |
| green.mp4 | `/#WB1-i0` | Make green without a green stamp |
| three.mp4 | `/#WB1-i2` | Three stamps for a toadstool |
| color.mp4 | `/#WB1-p2` | Which color makes orange? |
| tape.mp4 | `/#WB1-p13` | Watch the tape peel away |

Test the mixing screenshot against the collection screenshot as the first store image. Keep other listing assets fixed. Compare store conversions, then test each video with its matching challenge path. No publishing, media spend or live store experiments are performed by these scripts.
