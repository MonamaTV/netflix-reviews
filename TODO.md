# Before we publish

## 1. Firebase

- [ ] Deploy the latest rules and index: `npx firebase-tools deploy --only firestore --project YOUR_PROJECT_ID`
- [ ] Make yourself a moderator (README, step 5)

## 2. Test on real Netflix

Reload the extension and refresh the Netflix tab first.

- [ ] Choosing a username works
- [ ] The header shows the right title and episode
- [ ] Posting, liking, disliking and deleting work
- [ ] Typing a comment, including spaces and the letters F and M, never pauses, mutes or skips the video
- [ ] The panel opens and works in fullscreen
- [ ] When the next episode autoplays, the panel switches to it
- [ ] Two episodes of the same show have separate comments and likes
- [ ] Reporting works: report a comment from a second Chrome profile, then review it as moderator

## 3. Privacy policy

- [ ] Replace `YOUR_CONTACT_EMAIL` in `site/index.html` (appears twice) with an address that can be public
- [ ] Read the policy and check you can keep its promises
- [ ] Deploy it: `npx firebase-tools deploy --only hosting --project YOUR_PROJECT_ID`
- [ ] Open `https://YOUR_PROJECT_ID.web.app` and check it loads

## 4. Git

- [ ] Make the first commit, and check `.env` isn't in it
- [ ] Push to a private GitHub repository as a backup

## 5. Chrome Web Store listing

- [ ] Register as a developer (one-time $5 fee)
- [ ] Write the description, saying clearly that it isn't made by or connected to Netflix
- [ ] Write the privacy answers: the extension's purpose, why it needs `storage` and netflix.com access, and what data it collects
- [ ] Take screenshots of the panel, without Netflix's logo or artwork
- [ ] Check the image sizes the dashboard asks for

## 6. Submit

- [ ] Fix anything found in testing, then run `npm run zip`
- [ ] Rename your test account, to free the username you want in the store version
- [ ] Upload `.output/second-screen-0.1.0-chrome.zip`
- [ ] Add the privacy policy link
- [ ] Set visibility to **Unlisted** and submit for review

## 7. Once approved

- [ ] Install the store version, claim your username and make that account a moderator too
- [ ] Share the link with 10–20 friends and fix what they find
- [ ] Check daily reads in the Firebase console (the free plan allows 50,000)
- [ ] Switch to **Public**

For each update after that: raise `version` in `package.json`, run `npm run zip` and upload the new file.
