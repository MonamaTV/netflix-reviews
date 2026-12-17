# Second Screen

A Chrome extension that shows likes and comments for the exact episode or movie you're watching on Netflix. Click the toolbar icon to open the panel, and click it again, press Esc or use ✕ to close it.

Second Screen is not made by or connected to Netflix.

## Setup

### 1. Firebase project

Everything happens in the [Firebase console](https://console.firebase.google.com).

1. Create a project. Analytics isn't needed, and the free Spark plan is enough.
2. **Authentication → Sign-in method**: enable **Anonymous**.
3. **Firestore Database**: create a database in **production mode**. Don't use test mode: it lets anyone write anything.
4. **Project settings → General → Your apps**: add a **Web app** (no hosting) and keep the config it shows you.

### 2. `.env`

Copy `.env.example` to `.env` and fill it in from that web app config:

| Variable | Config field |
| --- | --- |
| `WXT_FIREBASE_API_KEY` | `apiKey` |
| `WXT_FIREBASE_PROJECT_ID` | `projectId` |
| `WXT_FIREBASE_APP_ID` | `appId` |

None of these are secret. They ship inside the extension, and `firestore.rules` is what protects the data.

### 3. Deploy the rules and index

```
npx firebase-tools login
npx firebase-tools deploy --only firestore --project YOUR_PROJECT_ID
```

Until this is done, reads and writes are refused. You can also paste `firestore.rules` into the console (**Firestore → Rules**), but that doesn't create the index, and the Top sort needs it.

Deploy again whenever `firestore.rules` or `firestore.indexes.json` changes.

### 4. Build and load

```
npm install
npm run build
```

Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `.output/chrome-mv3`. Then reload any open Netflix tabs.

After changing the code, run `npm run build` again, click the reload arrow on the extension's card and refresh the Netflix tab.

### 5. Make yourself a moderator

Moderators get a **Review reports** button in the panel, where they can delete or keep comments people have reported.

1. Choose a username in the panel.
2. In the console, open **Firestore → Data → usernames**, click your username in lowercase and copy its `uid`.
3. Create a collection called `moderators` with a document whose **ID is that `uid`**. It doesn't need any fields.

The button appears the next time you open the panel. Deleting the document removes the access. The store version of the extension has its own account, so do this again there.

### 6. Publish the privacy policy

The Chrome Web Store asks for a link to one. It's in `site/index.html`.

1. Replace `YOUR_CONTACT_EMAIL` (it appears twice) with an address you're happy to make public.
2. Run `npx firebase-tools deploy --only hosting --project YOUR_PROJECT_ID`.

It's then at `https://YOUR_PROJECT_ID.web.app`. Update it whenever the extension starts storing something new.

## Development

### Local Firebase

The emulators let you try things without touching the real project. They need Java 21 or newer.

1. Create `.env.emulator` (git ignores it):

   ```
   WXT_FIREBASE_API_KEY=fake
   WXT_FIREBASE_PROJECT_ID=demo-second-screen
   WXT_FIREBASE_APP_ID=1:1:web:1
   WXT_USE_EMULATORS=true
   ```

2. Start the emulators and leave them running. The data is gone once they stop.

   ```
   npx firebase-tools emulators:start --only auth,firestore --project demo-second-screen
   ```

3. Run `npx wxt build --mode emulator` and load `.output/chrome-mv3-emulator` as an unpacked extension. Turn off the real one meanwhile. If Chrome asks whether netflix.com may reach your local network, allow it.

### Testing the rules

```
npm run test:rules
```

This starts the Firestore emulator and runs `tests/firestore.rules.test.mjs` against it. Run it after every change to `firestore.rules`.

### Where things are

| Path | What it does |
| --- | --- |
| `src/entrypoints/content/` | Puts the panel on the page; handles keys, fullscreen and episode changes |
| `src/components/`, `src/hooks/` | The panel itself |
| `src/services/` | Everything that talks to Firebase |
| `src/netflixDom.ts` | Everything that depends on Netflix's URLs and markup |
| `firestore.rules` | Who can write what |
| `site/` | The privacy policy page |

React `onKey*` handlers never fire inside the panel, because key presses are stopped before they reach Netflix. Add keyboard shortcuts in `src/entrypoints/content/index.tsx`.

## Troubleshooting

| Problem | Likely cause |
| --- | --- |
| "Couldn't load comments" under Top only | The index is missing or still being built (step 3) |
| "Couldn't load comments" under Top and New | The rules aren't deployed (step 3), or the free daily quota has run out |
| "Couldn't save your username" | Anonymous sign-in is off (step 1), or the rules aren't deployed |
| Votes, reports or first comments on a title fail | The deployed rules are older than the build |
| The icon does nothing | The Netflix tab was open before the extension was loaded; refresh it |
| The header says "Second Screen" instead of the title | Move the mouse so the player controls show. If that doesn't help, Netflix has changed its markup: update `src/netflixDom.ts` |

## Good to know

- **Accounts are anonymous.** Choosing a username creates a hidden Firebase account. No email, password or other personal details are collected.
- **An account lives in one browser profile.** Removing the extension loses the username and the ability to delete old comments. Firebase can link an email to an anonymous account later, if that needs solving.
- **One person can create several accounts**, for example with several browser profiles. Firebase limits how many one IP address can create per hour.
- **Sessions** are kept in extension storage, which netflix.com can't read, and are shared by all tabs.
- **Deleting a comment** leaves its vote documents behind, because clients can't delete other people's votes. They are never shown or counted.
- **Reports** hold only who reported which comment and when. They are deleted once a moderator has dealt with them.
- **Comments can't be edited**, and each person can post one every 15 seconds.
- **Renaming** releases the old username for anyone to claim. Comments already posted keep the old name.
- **The font** is Figtree, under the SIL Open Font License (`public/figtree-license.txt`).
