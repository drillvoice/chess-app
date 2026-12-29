# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

## [2.19.0] - 29 December 2026

- **Show solution goes one step at a time**: in Focus practice, Show solution used to jump straight to the final position. It now plays your next move and the opponent's reply, then hands the board back so you can carry on yourself. Tap **Show next move** for the next pair. A puzzle where you've been shown a move still counts as a miss
- **Step back and forward**: once a move has been played, ‹ and › under the board (or the ← → keys) step through the moves so far, and the move you're looking at is highlighted in the move list. Tap the board to return to the current position. This works on puzzles you've solved too

## [2.18.2] - 22 December 2026

- **Sync no longer loses what you've just saved**: if an update from the cloud arrived at the same moment you saved, edited or deleted a session, the update could remove the new session or undo the change. Both are now kept
- **Opening progress adds up across devices**: progress is now combined move by move, keeping each move's most recent review. Previously, drilling in a tab that had been open for a while could put back older progress for moves you'd since practised on another device. An open Openings page also picks up other devices' progress as it arrives
- Pausing or deleting a line on one device is no longer undone by drilling on another. Update the app on all your devices to get the full benefit
- **Screens update after a sync**: Activity, your statistics and your daily goals now refresh when sessions or goals arrive from another device, without reloading
- A daily goal you change while offline is no longer replaced by the older one from the cloud
- **Less data used while drilling openings**: your repertoire is uploaded every few seconds and when you leave the app, instead of after every move

## [2.18.1] - 21 December 2026

- **Security updates**: Firebase moves to 13.5.1 to pick up a Firestore security fix, and Drizzle, Zod, the Express server stack and the build tools (Vite 8, Vitest 4) are all upgraded to releases without known vulnerabilities. Nothing changes in how the app looks or works, and your saved data is read exactly as before

## [2.18.0] - 11 December 2026

- **See which themes you spot and which you miss**: mini-bosses and bosses now keep track of which theme each puzzle was and whether you solved it. After a run, a **By theme** panel shows how you did on each theme in that run, next to your overall share solved across every mini-boss and boss you've played
- Before you start a mini-boss, it shows your record on its three themes, so you know which one to watch for
- A new **Strengths & weaknesses** section on the campaign page brings it all together: every theme you've met in a mix, weakest first, with your weakest and strongest marked once you've played at least 5 puzzles of a theme. Under each one is how you do in that theme's own trials, where you know what to look for. A big gap means you know the tactic but don't spot it in a game
- This starts with your next mini-boss or boss: runs from before this update didn't record each puzzle's theme. It syncs across your devices with the rest of your campaign progress

## [2.17.2] - 11 December 2026

- **Tidier campaign sets**: each mini-boss now sits in the empty slot beside its set's third theme, the same size as the theme tiles, so a set of three themes and its mini-boss read as one 2×2 block on a phone instead of leaving a gap. Mini-bosses keep a violet tint and a violet swords icon even once cleared, so they still stand out from the theme tiles. On a computer, hover over a mini-boss to see which themes it mixes
- A set's mini-boss now shows (locked) as soon as the set opens, instead of being folded away with the other locked nodes, so you can see what you're working towards

## [2.17.1] - 30 November 2026

- **Reviewed games stay reviewed on every device**: before showing the games-needing-review list, the app now checks those games with the cloud. If you've already reviewed, archived or deleted one on another device, it drops off the list straight away, and your notes come with it, instead of waiting for background sync to catch up. Previously a phone woken from the background could show a game you'd reviewed on your desktop that morning as still needing review
- Coming back to the app now re-checks the list if it's more than 30 seconds old (it used to wait 5 minutes). If the connection is slow, the list appears right away and updates once the check finishes. Offline, it shows what's on the device as before

## [2.17.0] - 28 November 2026

- **Campaign mini-bosses**: each set of three themes now ends with a mini-boss that mixes just those themes, e.g. Hanging piece · Mate in 1 · Fork. Once the set is passed the mini-boss opens, and beating it (★) opens the next set. Like the chapter boss, you aren't told which theme each puzzle is until it's over. It's a step between knowing exactly which tactic to look for and the chapter boss's mix of everything, so you practise spotting the idea, not just executing it
- Sets made of the Opening, Middlegame and Endgame nodes don't get a mini-boss: they're already mixed
- If you'd already moved past a set before this update, its mini-boss is there to play but doesn't lock anything you'd reached. Mini-boss stars count towards the chapter's total

## [2.16.1] - 24 November 2026

- **Clearer mistake review board**: on the position where you went wrong, the board now shows just two arrows: the correct move in green and the move you played in red. Elsewhere it shows only Stockfish's best move in green, without the fainter blue arrows for alternative lines (they're still listed under the engine lines)

## [2.16.0] - 23 November 2026

- **Campaign themes come in sets of three**: a chapter's themes now open three at a time, and the next set opens only once every node in the current set is cleared **and** the set totals at least 6★ (★★ on average). A strong result can make up for a weak one: ★★★ + ★★ + ★ passes. This replaces the old rule, where one star opened the next node. The aim is to master a few themes before moving on rather than clearing a whole chapter on one-star runs
- The boss now opens once every set is passed, so ★ on every node is no longer enough to reach it
- The locked row in a chapter shows what the current set still needs, e.g. "4/6★ to open the next set in Pin, Skewer, Discovered attack", and How it works explains the rule
- Nodes you've already cleared stay playable even if the new rule closes their set. Nodes that were open but never played are locked again until their set opens
- **Themes skipped where Lichess runs out of hard puzzles**: when a theme has too few puzzles at a band, Lichess quietly serves easier ones, e.g. back-rank mates labelled "Advanced (~1800)" came back at ~1600. Those themes are now left out of that chapter and its boss: mate in 1 at Expert; back-rank mate at Advanced and Expert; smothered mate from Intermediate up; and promotion, sacrifice, mate in 3 and rook endgames at Advanced (they return at Expert). Each chapter lists the themes it skips. Attempts on skipped nodes are kept but no longer count towards that chapter

## [2.15.0] - 22 November 2026

- **Campaign mode**: a new Campaign tab beside Free practice on the Focus page turns tactics practice into a sequence to work through instead of a list of themes. There are five chapters, one per rating band: Beginner (~1000), Easy (~1100), Intermediate (~1400), Advanced (~1800) and Expert (~2050). Each chapter replays every theme from earlier chapters at its own band, adds a few new ones, and finishes with Opening, Middlegame and Endgame puzzles. By Expert it covers 31 Lichess themes
- **Timed trials**: each node is a trial on one theme. Solve 10 puzzles in 6:00 with no more than 3 misses; a wrong move or skip is a miss, and the 4th one ends the trial. Stars: ★ for 6 solved, ★★ for 10 in 6:00, ★★★ for 10 in 4:00. Each node shows your best result, and your pace (solves per 5 minutes) is shown when you start and finish a trial, so you can track improvement over time
- **Unlocking**: one star clears a node and opens the next, with up to three open to choose from at a time rather than the whole list
- **Boss trials**: clearing every node in a chapter unlocks its boss, a mix of puzzles from the chapter's themes. You aren't told the theme until each puzzle is over. Beating the boss takes ★★ and unlocks the next chapter
- **Placement test**: experienced players can skip the early chapters. The test is a ladder of short rounds, one per rating band and each mixing that band's themes: 5 puzzles in 3:00, passed with 4 solved. The first round you fail is the chapter you start in. Chapters below it stay open to play but aren't needed to progress, and a retake can only open chapters, never lock them
- **Focused map**: the chapter you're working on is shown first. Later chapters are one-line "Coming up" rows, earlier and skipped chapters fold into a single "Earlier chapters" row, and locked nodes inside a chapter collapse into "N more to unlock"
- Leaving the app pauses a trial's clock, but the puzzle on screen counts as a miss when you come back, so stepping away can't be used to look a position up
- Every trial is logged as a tactics session so it counts towards stats and goals, and the placement test is logged as one session
- Campaign progress is saved on this device and synced to your cloud backup when signed in. This bumps the local database version, so on the first load after updating the app waits for any other open tab to close before it can upgrade

## [2.14.1] - 16 November 2026

- **Snappier move entry in Focus practice**: the opponent's reply now comes 200ms after your move instead of 450ms, so you can play your next move sooner
- The board now tells phone browsers that taps aren't zoom gestures, so a tap registers immediately rather than after the browser waits to see if a double-tap follows, and tapping the same square twice quickly can no longer zoom the page. Square highlights also appear instantly instead of fading in. This applies to the OTB board too

## [2.14.0] - 15 November 2026

- **Session timer in Focus practice**: a clock next to "Solved first try" shows how long the current session has run. It's the same time that gets logged with the session, so it pauses while you're in another app and carries on when a session is resumed

## [2.13.0] - 15 November 2026

- **Move sounds in Focus practice**: a short wooden "tock" when a piece lands, for your moves and the opponent's replies, with a sharper, heavier knock for captures. A wrong move isn't played on the board, so it stays silent. The sounds are generated in the browser rather than loaded from files, so they work offline
- A speaker button next to the Focus practice title mutes or unmutes them; the choice is remembered on this device. On iPhone, the ring/silent switch also silences them
- **Focus practice no longer loses your place**: switching to another app often sent you back to the start screen with your progress gone — phones unload backgrounded apps to free memory, and the session only lived in memory. The session is now saved on your device as you go (the puzzle list, the puzzle you're on and how far into it, your score and levels) and picks up exactly where you left off, including after navigating to another tab in the app and back. A saved session is kept for 24 hours; End practice clears it
- If the app was unloaded between your move and the opponent's reply, the reply is played when you come back, so the board is never stuck. Lichess results that hadn't been sent yet are kept and sent on return
- Logged session time now counts only while the app is open, so time spent in other apps no longer inflates the duration

## [2.12.0] - 15 November 2026

- **Fix "Start practice" hanging when connected to Lichess**: before fetching puzzles, the app downloaded your Lichess puzzle history (to skip ones you've already played) and waited for it. Lichess streams that history at 20 entries a second, so for an account with a long history the button spun for 30 seconds before giving up. Practice now starts straight away; the history downloads in the background and puzzles you've played are skipped as it arrives
- Your puzzle history is now remembered on this device, so after the first download each visit only fetches what you've played since — a second or two instead of minutes. An interrupted first download picks up where it left off
- **Change level mid-session**: a Level picker sits above each puzzle. The puzzle you're on stays; the next one comes from the new level. Your score and timer carry on, and the logged session notes every level you used (e.g. "Beginner (~1000) → Easy (~1100)")
- Fetching a fresh batch now retries once instead of twice, as each anonymous fetch counts against Lichess's hourly limit

## [2.11.0] - 15 November 2026

- **Focus practice**: a new Focus tab drills Lichess puzzles on a single theme — pin, fork, skewer, discovered attack, mate in 2, back-rank mate, rook endgames and 25 more. Solve on the board (it turns to your side and highlights the opponent's last move); a wrong move can be retried but counts as a miss, and any checkmating move is accepted, as on Lichess. Show solution, skip, or open the puzzle on Lichess. Puzzles load 20 at a time, with more fetched automatically
- **Puzzle levels** at fixed ratings — Beginner (~1000), Easy (~1100), Intermediate (~1400), Advanced (~1800), Expert (~2050) — so quick, easy drills are available whatever your own puzzle rating is
- **Log it as a session**: "End & log tactics session" records the time spent, puzzles attempted and puzzles solved first try as a normal tactics session, so it counts towards stats and goals
- **Connect your Lichess account** (Focus page, or Settings → Lichess integration) using Lichess's own sign-in. When connected, puzzles you've already played on Lichess are skipped and each result is saved to your Lichess puzzle history. An extra set of levels relative to your Lichess rating becomes available
- **"Count toward my Lichess puzzle rating"** switch, off by default: unrated results still go into your Lichess history, so puzzles don't repeat, but your rating doesn't move. Turn it on to play rated, with your rating and the change per puzzle shown as you go
- The Lichess sign-in stays on the device where you connect — it is not synced to your cloud backup, so connect once per device. A "Use a personal token instead" option covers home-screen installs where the sign-in redirect doesn't return to the app
- **Slimmer menu**: Home and Settings are now icon-only (a house and a cog), and each tab sizes to its label, so all six tabs read in full on a phone

## [2.10.0] - 6 September 2026

- **Mistake stats**: the Activity page has a new section above Training history that counts how often each mistake tag has been recorded on your games, most frequent first, with a bar showing each tag against your most common one. Tags you've been adding since 2.8.0 finally add up to something you can read
- The counts can be narrowed to **all time, the last 2 weeks, the last 30 days, or the last 90 days**, so a habit you've picked up this month isn't buried under a year of history. The window reshapes the stats only — the training history below it keeps its own filter
- Each row is a count of _games_, not tag entries: a tag counts once per game even if a record somehow lists it twice, and spellings are grouped case-insensitively ("Hung a Piece" and "hung a piece" are one row, shown with the spelling you used most recently). A "mistakes tagged in N of M games" line gives the counts a denominator, since a tag appearing 12 times means something different across 20 games than across 200
- A game whose stored date can't be read still counts towards all-time — the tag really was recorded — but is left out of the bounded windows rather than being attributed to a period that can't be confirmed

## [2.9.1] - 26 August 2026

- **Fix a sync indicator that could never settle**: the badge could sit on "Pending", or flip to "Syncing" and stay there, on a device whose work was already safely in the cloud. It counted entries in an outbound queue the app stopped writing to when sync became snapshot-reconciled — and the only code that removed entries stopped running at the same time, so a device carrying a leftover entry reported unsynced work forever. Sync state is now taken from the sync engine alone, and the abandoned queue is deleted from local storage rather than left sitting there
- Internal: removed the queue's remaining helpers, which had no callers. This bumps the local database version, so on the first load after updating the app will wait for any other open tab to close before it can upgrade

## [2.9.0] - 26 August 2026

- **Fix edits made on one device never reaching the others**: a mistake tag added to a game, or a game marked as reviewed, could stay on the device that made it indefinitely. An edit was pushed to the cloud by a single fire-and-forget write that was skipped outright when it ran before sign-in had finished restoring — which on a phone is most of the time, since the app is killed and relaunched constantly and triaging games tends to happen in the first seconds. Nothing retried it: the sync pass only ever uploaded sessions the cloud had never seen, and an edited session was already there, so the newer local copy was kept on the device and quietly never shared. Every sync pass now also uploads records the cloud is behind on, which repairs a missed write whatever caused it — including edits already stranded on your devices, which go up on the next sync
- **Fix deleted sessions coming back**: the same cause with a worse effect. The local record was removed outright, so a delete whose cloud write was skipped had nothing left to retry from — and the next cloud snapshot, which still held the session, silently restored it. A delete now leaves a marker behind that the next sync pass turns into a cloud tombstone, and the marker clears itself once the cloud agrees. Sessions deleted on another device also no longer reappear when an account first syncs onto a new device
- **Fix reviewed Lichess games returning to the review queue**: each device tracked which games it had imported in its own browser storage, and imported games carried no identity of their own, so the same game imported on two devices became two unrelated entries. A device whose tracker had fallen behind re-imported everything played since — as new games needing review, dated at the original games — and cloud sync then spread the duplicates to every device. Imports are now matched against the games already in your log, so a game imported anywhere is skipped rather than duplicated, and a device that had fallen behind catches its tracker up quietly
- **Archive all**: when more than three games are waiting for review, the card offers a one-click "Archive all (N)". Archived games stay in your log with everything recorded on them — they simply stop needing review. This is also the quickest way to clear out duplicates the import bug above already created, since the fix stops new ones rather than removing existing ones
- Fix a mistake tag created on one device not showing up in the tag picker on another until the page was reloaded: the vocabulary reached local storage, but the picker kept showing the list as it stood when the tab was opened
- Opening repertoires had the same "an edit never leaves the device" defect as sessions, and are fixed the same way

## [2.8.0] - 15 August 2026

- **Mistake tags on logged games**: the Log game modal has a tag picker under Comments, so a recurring error ("hung a piece", "bad time management") can be recorded as a tag instead of being buried in free text. Tags are your own vocabulary — type a new one and it's saved for next time
- Mistake tags are recorded on **every** game, not just losses, so a future breakdown can compare which mistakes show up in wins vs losses. The tags appear as chips on activity cards and carry through CSV export, import and backup restore
- The tag picker behind study tags and mistake tags is now one component with two vocabularies, and its selection cap is configurable per use (it previously hardcoded 10 and ignored the caller's limit)
- Fix saved tags **disappearing**: the Log game modal could show "No mistake tags yet" for someone who had already created tags, and study tags could quietly revert to the seeded three. A Firestore timestamp lost its type on the way into local storage, which made the whole preferences record fail validation on the next read — so it was replaced with defaults, and the empty list could then sync out to your other devices. A bad timestamp now costs the timestamp, not the tags: the record is repaired on read instead of discarded, tag lists are merged across devices rather than last-writer-wins, and an already-emptied vocabulary is rebuilt once per app load from the tags on your logged sessions (only when the list looks reset, so tags you deleted on purpose stay deleted)
- Adding a tag now tells you when it **fails** — a rejected name or a failed save used to be swallowed silently — and validates against the same rule everywhere (the picker and the schema previously disagreed about apostrophes)
- Custom daily goals are now **verified**, not just synced: backup verification compares the actual goal content on each side instead of merely checking that a settings document exists (a cloud backup missing your custom goals used to report healthy), and export validation runs the full goal schema rather than hand-checking the three built-in numeric fields
- Backward compatible: `mistakeTags` and the custom-tag vocabulary are additive and default to empty, so sessions and preference documents written by older clients read fine, and a partial session update can no longer blank stored tags

### Fixed the CI pipeline (no user-facing change)

CI had been red on every run for months, which meant nothing downstream of the
unit tests ever ran. The causes were all in the test setup, not the app:

- Several page tests treated "the save mock was called" as "the page has finished
  loading" and then queried or tapped the board synchronously. That gap is empty
  on a fast dev machine and real on a CI runner, so the taps landed before there
  was any state to act on. The openings and OTB page tests now wait for the drill
  (or the loaded game) to actually be on screen — reproduced by delaying the
  mocked storage calls, which turns the flake into a deterministic failure
- The end-to-end suite had never been reached, and had rotted: its Firebase stub
  was missing exports the app imports (blanking the page), its module glob also
  matched the app's own `firebase-auth.tsx` component, and it looked for an
  "Account" nav button and a top-level "Data management" section that had both
  since moved. Stubs are now shared from `tests/firebase-stubs.ts` instead of
  being copy-pasted per spec
- CI runs every check even when an earlier one fails, so a red build reports all
  the problems at once; it also caches npm, runs on Node 22, cancels superseded
  PR runs, and uploads the Playwright report on failure

## [2.7.0] - 19 July 2026

- **Customizable daily goals**: daily goals are no longer limited to the three built-in types. Add custom goals tied to "Other study" tags (e.g. Chessable, Anki, step method) — pick an existing tag or create a new one right from the goal settings dialog (new tags are registered in your study-tag list automatically)
- Custom goal progress uses the tag's configured unit where one is set (Account → Tag configuration): e.g. "3 modules" sums the logged quantity of sessions recorded against that tag; tags without a unit count sessions instead ("Anki 1×" = one logged session with the tag). Works in both auto-tracking and manual checklist modes
- **Built-in goals are now removable**: the goal settings dialog shows one row per active goal (built-in or custom), each with a remove button; removed built-ins can be re-added any time from the "Add a goal" picker. Removal syncs across devices
- Fix newly created study tags not appearing in other open views (e.g. the goal settings tag picker) until a full page reload — tag-list changes now propagate live to every part of the app
- Data-robustness hardening along the way: daily-goal settings are now validated and healed when read from IndexedDB, Firestore, imports, and backups (non-finite numbers and corrupt goal entries are dropped instead of propagating), and the backup import validator checked a goals field that no longer exists
- Backward compatible: existing goal settings carry over unchanged, and older app versions sharing the same account can't clobber the new custom goals during sync

## [2.6.0] - 9 June 2026

- Display the **opening name and ECO code** for Lichess-synced games: shown on the pending-review card and in the game review modal, pulling the data Lichess already provides in its game API
- Add an **Import from Lichess** button to the home screen (visible when a Lichess username is configured): triggers an immediate manual sync and shows a toast with the result — a quick recovery path when the automatic 30-second poller hasn't caught up yet
- Replace the Skip Line and Unstick buttons in the Opening Trainer drill controls with a single **Pause Line** button: pauses the current line in place and advances to the next active line — equivalent to toggling the line off in the Edit dialog without leaving the trainer
- Fix lapsed Opening Trainer moves **reappearing in the same training session**: a lapsed move previously scheduled its next review immediately (dueAt = now), so it could re-queue within the same session; it now gets a 1-day minimum interval matching the floor already applied to correct passes
- Fix Lichess game sync failing with `FUNCTION_INVOCATION_FAILED` on Vercel production: replaced the Express wrapper in the serverless entry point with a native Node.js HTTP handler (eliminating a CJS/ESM bundling failure point) and inlined the proxy logic so the function has no cross-directory imports that the bundler could silently drop
- Dependency bumps: firebase 11.10.0 → 12.14.0, Radix UI group (27 packages), jsdom 26.1.0 → 29.1.1, plus dev-dep patches

## [2.5.8] - 8 June 2026

Internal code-quality pass — no user-facing behaviour changes.

- Split the 1,074-line Opening Trainer page into five focused custom hooks (`useOpeningRepertoires`, `useOpeningTrainer`, `useBoardSelection`, `useOpeningImport`, `useLineManagement`), each with a single clearly-named responsibility; the page is now a thin coordinator
- Extract the Lichess API proxy logic shared between the dev server and the Vercel serverless function into `server/lichess.ts` so both always behave identically — removes a drift risk and a diverging error-handling path
- Route all `console.log/warn/error` calls in the Firebase data layer (`firestore.ts`, `sync-engine.ts`) through the existing `logger` wrapper; debug traces are now silent in production builds automatically
- Replace two `as any` escape hatches in `client/src/lib/storage/sessions.ts` with a typed `hydrateSession` helper that documents the one genuine schema/runtime mismatch (`studyTags` stored as a string, used at runtime as `string[]`)

## [2.5.7] - 8 June 2026

- Make the Opening Trainer's spaced-repetition stats robust end-to-end (post-mortem hardening of the "Invalid time value" bug): the engine now coerces every stored stat value to a safe finite number before using it, so a corrupt record can never be created or propagate, and corrupt stats are healed automatically the next time a repertoire is loaded and saved (with a one-time console note when any are found)
- Harden a couple of error-handling rough edges surfaced by the audit: a cloud-sync retry handler no longer swallows failures silently, and Lichess game sorting guards against corrupt timestamps
- Add an "Error handling & data robustness" section to the project guidelines (CLAUDE.md): fail loud, treat persisted/synced numbers as untrusted (`Number.isFinite`, not `??`), validate on read, and reach for diagnostics first when a bug isn't locally reproducible

- Fix the actual root cause of Opening Trainer moves not registering: the spaced-repetition scheduler computed a move's next-review date from its stored interval and ease, but a corrupt (non-finite) value made `new Date(...)` invalid and threw "Invalid time value". This only happened on a clean correct rep of a well-drilled move (a wrong move took a different code path), which is why it hit the first move and why making an incorrect move "reset" it. The scheduler now coerces stored values to safe numbers and clamps the interval, so it can never produce an invalid date — and the affected move heals itself on its next review

## [2.5.5] - 8 June 2026

- Add an **Unstick** button to the Opening Trainer drill controls: if a move ever refuses to register, one tap clears the stuck state and refreshes the board at the same position. It is spaced-repetition neutral — it records nothing and never changes a line's review interval
- Opening Trainer moves now **self-heal** instead of silently failing: if the engine throws while applying a correct move (which previously left the board frozen with the piece still highlighted until you made some other move), the board now recovers automatically and shows a "that move didn't register — tap it again" message, with no effect on your review schedule
- Harden the trainer so a malformed position in a stored line ends the line gracefully rather than throwing, and log a clear warning when a repertoire contains an unparseable position (so a bad import can be spotted and re-imported)

## [2.5.4] - 7 June 2026

- Fix Opening Trainer dropping moves deeper in a line: after a correct move the trainer's reply played behind a 300ms input freeze, so a tap on the next move (common when drilling a known line at speed) landed in a dead zone and was silently swallowed — you had to tap again. Training state is now kept canonical and that brief "show your move first" pause is rendered as a non-blocking board overlay, so input is never frozen and fast, back-to-back moves all register. Also removes a related state-consistency issue where, during the pause, the status line could show a later move number than the board

## [2.5.3] - 7 June 2026

- Fix Opening Trainer dropping the first move of a drill: when the destination square was tapped before React committed the selecting tap's render (common on the first move, where a known move like `1.e4` is played fast), the move handler ran against a stale `selectedSquare` and silently discarded the tap — leaving the pawn looking selected with legal-move dots but no move registered; playing a wrong move and retrying was the only workaround. The selection is now mirrored in a ref written synchronously, so a rapid second tap always applies the move

## [2.5.2] - 7 June 2026

- Add **Show Line** button to the Opening Trainer drill controls: reveals the current line's name (from PGN `{comment}` labels) and full SAN move sequence so specific lines can be identified when debugging move-registration issues; updates live as moves are played and collapses on Reset Drill or Skip Line
- Add **Skip Line** button: immediately advances the trainer to a different line (biasing away from the current branch), with a toast confirmation on success — makes it easy to cycle through lines to isolate a problematic one

## [2.5.1] - 7 June 2026

- Fix Opening Trainer board lock: if the chess engine threw synchronously during move application the mutex (`applyingMoveRef`) was never released, leaving the board completely frozen — no moves, no piece selection — until Reset Drill was clicked; the fix wraps all move logic in a `try/finally` so the mutex is unconditionally released on every exit path

## [2.5.0] - 4 June 2026

- Replace Unicode chess glyphs with inline cburnett SVG pieces (MIT-licensed, from Lichess) — cleaner rendering that scales properly on all screen sizes; both the OTB board and Opening Trainer share the new pieces automatically
- Add spaced-repetition strict due-date gating to the Opening Trainer: only lines with due moves are offered for drilling; mastered lines are never surfaced before their scheduled interval
- Show an "All caught up!" panel with a next-due countdown when no lines are currently due, replacing the blank drill screen
- Import line names from PGN `{...}` comments and display them as the primary identifier in the Edit Lines dialog; names are back-filled onto matching lines when merging a labelled PGN into an existing repertoire
- Move Import PGN into a collapsed accordion below the Repertoires list — reducing clutter since it is rarely used after initial setup
- Fix race condition in the Opening Trainer where a correct move silently failed to register after the opponent's auto-reply, requiring a deliberate wrong move to unstick the board — root cause was a missing synchronous lock on the async `applyMove` handler
- Fix due-move counter occasionally double-counting the same move across repeated renders
- Fix board-message area layout shift: reserve the message container height so the board stays in place when trainer feedback first appears

## [2.4.0] - 2 June 2026

- Add per-line editing to opening repertoires: an Edit dialog lists every line in SAN, each with a pause toggle and a delete button
- Pause a line to keep it but stop training it — it drops out of drills and review counts and can be re-activated later
- Delete a line to remove it permanently, pruning its moves up to the nearest branch point so moves shared with other lines survive
- Paused and deleted line state persists offline and syncs across devices with no migration

## [2.3.0] - 31 May 2026

- Add Opening Repertoire Trainer: import a PGN (paste or file) and drill your lines in a randomized, hidden-label fashion with weighted move selection that resurfaces moves you miss most
- Track per-move practice stats (attempts, misses, streak, last seen) stored offline, with reveal-after-two-misses and Next Line drilling
- Tolerate PGN import errors — a single illegal move no longer aborts the whole import; the bad line is skipped and reported with enough detail to fix it
- Sync opening repertoires across signed-in devices with last-write-wins reconciliation and propagating deletes, matching the existing session sync

## [2.2.3] - 5 May 2026

- Make `Log game` time control and platform options more space-efficient on mobile by using single-row layouts and tighter button padding
- Address initial dependency audit findings with conservative patch updates for Express, Serve, PostCSS, Vite, ProtobufJS, and tar

## [2.2.2] - 27 April 2026

- Add OTB Table Mode for shared-phone human play with far-side pieces rotated for the opponent
- Fix OTB board square coloring so `h1` renders as a light square
- Add regression coverage for OTB square coloring, Table Mode toggling, and flipped-board piece orientation

## [2.2.1] - 10 March 2026

- Fix mobile/PWA top navigation overflow on narrow phones with icon-first compact tabs
- Fix modal clipping and centering issues by standardizing bounded `dvw`/`dvh` dialog sizing
- Fix `Log game` mobile option rows (time control/platform) to wrap cleanly without horizontal overflow
- Improve Home action-button responsiveness so labels/icons fit on smaller screens
- Add responsive regression coverage for compact nav accessibility and mobile layout assertions

## [2.2.0] - 6 March 2026

- Add a dedicated OTB board screen with move-by-move tap logging and legal-move validation
- Add PGN export for OTB games via copy-to-clipboard and `.pgn` download
- Add promotion picker, undo/reset controls, and multi-game local OTB persistence
- Add top-navigation entry for OTB and remove Home card entry for that flow
- Add board orientation flip option and on-board chess coordinates (bottom and right edges)
- Add Activity-session bridge so OTB games can create/update standard game logs for stats

## [2.1.9] - 1 March 2026

- Preserve study custom tags added on any synced device during settings reconciliation
- Merge cloud/local study tag lists with case-insensitive deduplication to avoid tag loss
- Backfill merged study tags to cloud from realtime settings sync so tags propagate across devices

## [2.1.8] - 24 February 2026

- Add advanced Cloud Sync troubleshooting panel for mobile diagnostics
- Expose recent per-session cloud repair failures directly in the UI
- Add copy-to-clipboard diagnostics snapshot for quick issue reporting

## [2.1.7] - 24 February 2026

- Add live cloud-repair progress display in Account so long repair runs are visible
- Add per-session upload timeouts so one stuck write cannot freeze the repair action indefinitely
- Report incremental processed/uploaded/failed counts during forced cloud repair

## [2.1.6] - 24 February 2026

- Fix force-repair cloud uploads by removing undefined fields from Firestore session payloads
- Validate Date instances before upload serialization to prevent invalid Timestamp conversion failures
- Improve reliability of full local-session upload retry loops during cloud repair

## [2.1.5] - 24 February 2026

- Fix cloud sync reconciliation so newer local sessions can override stale cloud tombstones
- Add startup and account-level repair flows to backfill missing local sessions to cloud
- Add 'Repair cloud data' action in Account > Cloud Sync to force upload all local sessions
- Harden Firebase collection UID resolution to avoid false "synced" states with partial cloud writes

## [2.1.4] - 24 February 2026

- Restore Lichess sync startup for local-only devices after cloud sync auth changes
- Allow account-level Sync Status to become active without requiring cloud sign-in
- Fix disabled 'Sync Now' button regression when a saved Lichess username exists locally
- Add regression test to keep local-only Lichess sync initialization covered

## [2.1.3] - 24 February 2026

- Introduce tablet-first responsive shell sizing to remove phone-width rendering on tablets
- Add reusable tablet layout utilities for consistent two-column page composition
- Redesign Home page for tablet density with split content panels and responsive action grid
- Rework Activity page top section into tablet two-column layout and wrap filter controls
- Apply tablet-responsive layout improvements to Account and Info pages
- Improve top navigation spacing and container width behavior on tablet and desktop

## [2.1.2] - 24 February 2026

- Backfill previously imported local-only sessions to cloud after sync starts so existing devices are repaired
- Trigger cloud backfill after local bulk session replacement (import/restore flows)
- Normalize imported session IDs and dates during reconciliation to support legacy import formats
- Continue backfilling when individual session uploads fail and report partial failures
- Use durable cloud writes for overwrite imports and backup restores

## [2.1.1] - 23 February 2026

- Prevent cloud snapshot reconciliation from removing local-only imported sessions
- Backfill local-only sessions to cloud after realtime reconciliation
- Respect cloud tombstones during local reconciliation
- Add durable import mode to await cloud writes per imported session
- Add regression tests for realtime reconciliation and durable import sync behavior

## [2.1.0] - 23 February 2026

- Fix backup imports to restore cached statistics from backup files
- Prevent overlapping Lichess sync polls and correct imported-games counting
- Fix activity-history bucketing so each session appears in exactly one section
- Preserve provided session dates in server-created training sessions
- Add regression tests for import conflict handling, sync polling, and date grouping

## [2.0.2] - 23 February 2026

- Fix Import Data action to work when file is selected via Import from Google Drive picker
- Improve import UX with explicit no-file-selected feedback before starting import

## [2.0.0] - 23 February 2026

- Launch real-time Google account cloud sync across devices
- Add first-sign-in migration that merges local and cloud data safely
- Add dedicated Cloud Sync section in Account between Data Management and Enhanced Backup & Restore
- Add account-switch protection with separate local profile snapshots
- Upgrade sync metadata and storage typing to support robust two-way syncing

## [0.4.13] - 8 February 2026

- Memoize activity page rendering for smoother scrolling
- Reduce background polling intervals to save battery
- Eliminate duplicate cache warming on startup
- Parallelize startup initialization
- Remove unnecessary delays in Firebase auth flow
- Gate verbose Lichess sync logging in production

## [0.4.12] - 19 October 2025

- Improve service worker navigation handling to fall back to cached shell when network responses fail
- Add logging to trace cache fallbacks for navigation requests

## [0.4.11] - 16 October 2025

- Show puzzles correct before puzzles attempted in tactics modal
- Display tactics duration options on a single row with five buttons

## [0.4.10] - 11 October 2025

- Allow ISO date strings across training session and settings schemas
- Gate verbose Lichess sync logging behind a debug flag

## [0.4.9] - 10 October 2025

- Improve toast notifications: reduce auto-dismiss time from ~16 minutes to 3 seconds
- Make toast close button (X) always visible instead of only on hover
- Change swipe gesture from horizontal to vertical (swipe up to dismiss)
- Overall improvement to toast dismissal UX - faster and easier to remove

## [0.4.8] - 10 October 2025

- Add opponent name tracking for over-the-board games
- Add autocomplete for opponent names based on previous games
- Opponent names now display in activity feed as 'Game v [Opponent Name]'
- Backup/import automatically includes opponent names
- Improve game modal UI with conditional opponent name field

## [0.4.7] - 8 October 2025

- Comprehensive testing improvements: fixed 2 failing tests, added 20 new tests
- Add complete test suite for Vercel API endpoint (15 tests)
- Enhance Lichess sync error handling tests
- Improve test coverage for Vercel deployment and Lichess syncing
- All 132 tests now passing with improved reliability

## [0.4.6] - 8 October 2025

- Migrate to Vercel deployment for backend API support
- Fix Lichess sync to only import future games (not retrospective)
- Fix game timestamps to use actual play time instead of sync time
- Improve Lichess sync diagnostics and error logging

## [0.4.5] - 3 October 2025

- Add real-time Lichess sync status display with active/inactive indicators
- Add manual 'Sync Now' button for immediate game import
- Fix race condition in sync initialization with retry logic
- Add comprehensive error handling with toast notifications
- Fix UI stuck in 'Syncing...' state when no new games available
- Add debug tools for troubleshooting sync issues

## [0.4.4] - 26 September 2025

- Fix duplicate entry issue when logging sessions - now shows single entry immediately with proper pending state

## [0.4.3] - 21 September 2025

- Fix auto-tracked daily goals to refresh instantly after session updates

## [0.4.2] - 17 September 2025

- Improve code quality around daily goals

## [0.4.1b] - 14 September 2025

- Begin adding daily goal autotracking

## [0.4.0a] - 14 September 2025

- Add save to google drive to backup
- Tidy up interface wrt backup
- Simplify import options

## [0.4.0] - 14 September 2025

- Remove google cloud sync and implement simpler back-up feature

## [0.3.9b] - 13 September 2025

- Improve comment retention for lichess synced games

## [0.3.9a] - 7 September 2025

- Add a date picker to games, to log past games

## [0.3.9] - 7 September 2025

- Various changes to improve syncing behaviour

## [0.3.8] - 5 September 2025

- Consolidate API error handling
- Make server port configurable
- Replace response capture with middleware
- Refactor shared schema, reducing duplication
- Split side effects into dedicated hooks
- Modularize offline storage utility
- Abstract common session-creation logic
- Adopt structured logging with levels
- Expand unit and integration test coverage

## [0.3.7b] - 5 September 2025

- Finally making google cloud sync work?

## [0.3.7a] - 3 September 2025

- Bugfixes re lichess syncing and google cloud sync

## [0.3.7] - 1 September 2025

- Change service worker to force update on version upgrade

## [0.3.6] - 31 August 2025

- Bugfix: lichesse name syncing
- UI: activity screen space efficiency

## [0.3.5b] - 30 August 2025

- Bugfix: google cloud syncing

## [0.3.5] - 29 August 2025

- Bugfix: address failing tests
- Bugfix: improve saving of lichess username
- Tweaked tag manager UI including delete confirmation

## [0.3.4] - 25 August 2025

- UI: update 'study' modal to use tags

## [0.3.3] - 25 August 2025

- Bugfix: Improvements to lichess syncing and editing of synced games
- Bugfix: increase static page loads to reduce dynamic import errors

## [0.3.2c] - 24 August 2025

- Bugfix: addressed database issues bedeviling daily goals
- UI: changed account screen to include database debugging and use accordings
- Meta: added instructions.md to assist future AI dev

## [0.3.0] - 24 August 2025

- Introduce user-customisable daily goals
- User can add custom goals reflected on home screen. Updating is manual.

## [0.2.10] - 23 August 2025

- Change titles from title case to sentence case
- Cosmetic changes to game modal to make it clearer when something has been selected

## [0.2.9] - 22 August 2025

- Improve lichess syncing so that synced games automatically appear on homescreen
- UI tweaks to log game modal

## [0.2.8] - 21 August 2025

- UI: tweak log game modal
- Bugfix: better handling of lazy loading and dynamic import
- Bugfix: improve caching behaviour to avoid empty history

## [0.2.7] - 20 August 2025

- Fix cloud syncing bug
- Bugfix: archive button not working
- Bugfix: bad zoom function on iphone
- Feature: record username from lichess sync and show in history

## [1.2.6] - 18 August 2025

- Improve google cloud syncing when migrating from anonymous authentication
- Increase lichess polling frequency to reduce delay
- Add more time control options to match lichess

## [1.2.5] - 17 August 2025

- Persist sessions locally before Firebase sync
- Improve persistent local storage
- Improved local caching

## [1.2.4] - 16 August 2025

- Fixed archive button not removing games from review list
- Fixed review modal validation issues with pre-filled values
- Added optimistic updates for better user experience
- Improved caching

## [1.2.3] - 15 August 2025

- Initial release with game logging
- Added tactics and study tracking
- Implemented weekly goals feature
