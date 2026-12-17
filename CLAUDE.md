# Build: "Second Screen" (working name): a likes & comments Chrome extension for Netflix

## Goal
A Chrome (Manifest V3) extension for people watching Netflix on a laptop or desktop. When they're on a Netflix watch page and click the extension icon, a panel slides in from the right showing likes and comments for **the exact episode or movie being watched**. Users can like/dislike the title, post comments, and like/dislike other people's comments. **There are no replies**, so comments stay flat.

It must look and feel native to Netflix: dark, minimal, red accent. Don't use the Netflix logo or wordmark, and don't use "Netflix" in the extension name.

## Tech stack (use these unless something blocks you; tell me if it does)
- **WXT** (wxt.dev) + **React** + **TypeScript** for the extension
- **Firebase JS SDK v10+**:
  - **Cloud Firestore** for data
  - **Firebase Auth** with **anonymous accounts**
- Target Chrome first (Edge works for free). Firefox is out of scope.
- No backend server and no Cloud Functions. Everything goes through the client SDK and is enforced by Firestore Security Rules, so the project stays on the free Spark plan.

### Why these choices (keep them unless you find a real problem)
- **Firestore over Realtime Database:** we need to query comments by title, sort by newest or most liked, paginate, and use rules that check related documents. Firestore does all of that well. RTDB has weak querying and coarse rules.
- **Anonymous accounts:** users only pick a username. There's no email, password or sign-in screen, and nothing to set up beyond one switch in Firebase.
  - the account is created when the first username is submitted, not when the panel opens
  - it lives in one browser profile; there is no sign-out, because that would lose the account for good
  - import auth from **`firebase/auth/web-extension`** (this entry point avoids remotely hosted code, which MV3 forbids)
  - the session is kept in `chrome.storage.local` (`services/sessionStorage.ts`), never in netflix.com's storage

## Identifying what's being watched
- Netflix watch URLs look like `https://www.netflix.com/watch/{videoId}`. The `videoId` is unique per episode and per movie, so **`videoId` is the key for everything**.
- Netflix is a single-page app, so the URL changes without a page reload. Watch for URL changes (patch history / listen for `popstate` / poll as a fallback). When the `videoId` changes, reload the panel's data and unsubscribe the old Firestore listeners.
- Best-effort title metadata: read the show/movie title, plus season/episode labels if visible, from the player DOM or `document.title`. Store it on the title doc for display only and never rely on it for identity. Isolate all DOM selectors in one file (`netflixDom.ts`) because Netflix changes its markup.
- If the user isn't on a `/watch/` page, the panel shows a short message telling them to start playing something.

## UI / UX
- Clicking the toolbar icon toggles an **overlay panel injected by a content script**, rendered inside a **Shadow DOM** so Netflix's CSS and ours can't clash.
- **Fullscreen:** when Netflix goes fullscreen, move the panel into `document.fullscreenElement` (listen for `fullscreenchange`) so it stays visible. This is a must-have.
- Panel: about 380px wide, full height, slides in from the right, closes with an ✕ or Esc. It shouldn't block player controls more than necessary. Pressing keys inside the panel must not trigger Netflix shortcuts (stop propagation of key events from the input).
- **Palette (strict):** red `#E50914`, black `#141414` / `#000000`, white `#FFFFFF`, plus greys only as tints of these (e.g. `#B3B3B3` for secondary text, `#2F2F2F` for dividers/inputs). No other colors.
- **Typography:** **Figtree** (free, bundled, close to Netflix Sans, which is proprietary), then `"Helvetica Neue", Helvetica, Arial, sans-serif`. Bold, tight headings, generous spacing, subtle hover states, 150–250ms ease-out transitions.
- **Panel layout, top to bottom:**
  1. Header: title + season/episode (if known), close button
  2. Title likes/dislikes: 👍 and 👎 counts for the episode or movie, with the user's own vote in red. Clicking the same one again removes it. (This replaced a 1–5 rating.)
  3. Sort toggle: **Top** (most likes) / **New**
  4. Comment list with infinite scroll (pages of 20). Each comment shows the username as `@name` (the `@` is display only, not stored), relative time, text, 👍 count, 👎 count, and the user's current vote highlighted in red. Own comments get a delete option.
  5. Composer pinned at the bottom: textarea (max 500 chars, live counter) and a red **Post** button. Users without a username see the username form here instead.
- Include empty, loading (skeletons), and error states, all styled to match.
- The toolbar popup itself (if any) only shows the username and a link to change it. The real UI is the injected panel.

## Privacy & usernames
- The user **must choose a username** before they can post or vote. Show a simple onboarding step in the panel.
- Rules: 3–20 chars, `[a-zA-Z0-9_]`, **unique (case-insensitive)**, and changeable later (release the old one).
- **Never** show or store publicly any personal details. Comments only show the chosen username. Store nothing about the user beyond `uid`, `username`, and timestamps.
- Denormalise `username` onto each comment at write time. When the user changes their username, it's fine for old comments to keep the old name (document this). Optionally update them in a batch if it's simple.

## Data model (Firestore)
```
usernames/{usernameLower}            { uid, createdAt }
users/{uid}                          { username, usernameLower, createdAt, lastCommentAt }
titles/{videoId}                     { displayTitle, seasonEpisode?, likes, dislikes, commentCount, lastCommentId, updatedAt }
titles/{videoId}/votes/{uid}         { value: 1 | -1, updatedAt }
titles/{videoId}/comments/{commentId}{ uid, username, text, likes, dislikes, score, createdAt }
titles/{videoId}/comments/{commentId}/votes/{uid}   { value: 1 | -1, updatedAt }
reports/{videoId}_{commentId}_{uid}  { uid, videoId, commentId, createdAt }
moderators/{uid}                     {}  (added by hand in the Firebase console)
```
- `lastCommentId` is the comment last added **or deleted**. Every comment write must set it: rules can't search for "the comment in this write", so it's how they check `commentCount`.
- `score = likes - dislikes`, used for "Top" sorting.
- Create the composite indexes needed for `orderBy('score','desc')` + `orderBy('createdAt','desc')`, and ship them in `firestore.indexes.json`.

## Counters without Cloud Functions
Use **Firestore transactions** on the client, and make the **Security Rules enforce consistency** with `getAfter()` / `existsAfter()`:
- **Vote:** in one transaction, create/update/delete `votes/{uid}` and adjust the comment's `likes` / `dislikes` / `score` by exactly the matching amounts (new like +1; switching like→dislike: likes −1, dislikes +1; removing a vote reverses it). Rules must reject any counter change that doesn't match the vote doc change in the same write. Titles work the same way, without `score`.
- **Comment create/delete:** adjust `commentCount` in the same transaction.
- Use the client's `increment()` where possible, and write rules that compare `resource.data` against `request.resource.data`.

## Security Rules (write `firestore.rules`, plus tests)
- Reads: anyone (with an account or not) can read titles, comments, and aggregate counts. A user can read only their own vote docs.
- Writes require auth **and** a claimed username (`exists(/databases/$(database)/documents/users/$(request.auth.uid))`).
- Comments: `uid == request.auth.uid`, `username` matches the user's doc, `text` is a string of 1–500 chars, `likes/dislikes/score` start at 0, `createdAt == request.time`. Text can't be edited after posting (keeps things simple). Only the author or a moderator can delete.
- Rate limit: one comment per user every 15 seconds, enforced through `users/{uid}.lastCommentAt` updated in the same batch.
- Votes: the doc ID must equal `request.auth.uid`, and the value must be in the allowed set.
- Reports: one per user per comment. Only moderators can read or clear them. No client can write `moderators`.
- Usernames: create only if the doc doesn't exist; the doc's `uid` must equal the caller. Deleting is allowed only for the owner (when renaming).
- Users can't write to anyone else's docs or change counters directly outside the matched transactions above.
- Write rules tests with `@firebase/rules-unit-testing` against the emulator. Cover voting twice, changing votes, faking counters, posting without a username, and stealing a username.

## Project structure & quality
- Firebase config in `.env` (with `.env.example`) and nothing secret committed. Note in the README that the Firebase web config is public by design and the rules are the real protection.
- Separate layers: `services/` (auth, comments, titles, votes, usernames), `hooks/` (React hooks wrapping Firestore listeners with cleanup), `components/`, `content/` (injection, Shadow DOM, URL/fullscreen watching), `netflixDom.ts`.
- Real-time updates with `onSnapshot` for the visible page of comments and the title doc. Optimistic UI for votes, rolled back on failure.
- Minimal permissions: `storage`, host permission for `https://www.netflix.com/*` only.
- README covers: Firebase project setup, enabling anonymous auth, deploying rules and indexes, running the emulator, and loading the unpacked build.

## Build order (check in with me after each step)
1. Scaffold WXT + React + TS, content script injecting an empty Shadow-DOM panel toggled by the toolbar icon, plus `videoId` detection with SPA navigation and fullscreen handling.
2. Firebase init, anonymous accounts, username onboarding.
3. Firestore data model, Security Rules, indexes, and rules tests on the emulator.
4. Comments: list (Top/New, pagination, live), post, delete.
5. Likes/dislikes with transactional counters.
6. ~~Ratings~~ Dropped: likes/dislikes on the title replace them.
7. Visual polish pass for the native Netflix feel, plus empty/loading/error states.
8. README and a final check against the acceptance criteria.

## Acceptance criteria
- Two different episodes of the same show have completely separate comments and likes.
- Moving to the next episode (autoplay) updates the panel without a page reload.
- The panel works in fullscreen.
- A user can't vote twice on a comment or title, and can't change counters through the console. The rules tests prove this.
- No personal details appear anywhere in the UI or in public Firestore data.
- Typing in the composer never pauses or skips the video.
- Only the red/black/white palette (and their grey tints) appears in the UI.