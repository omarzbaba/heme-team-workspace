# Heme team workspace

A small private workspace for the planning team of a teaching workshop. Each person picks their name from a list, makes a personal access code, answers two first-time questions (interested? available on the two candidate dates?), takes a short walkthrough, and then works on the five cases, the stations and the map between them. It also shows the dates, the deadlines and the schedule.

It is a static web page (hosted on GitHub Pages) plus Firebase Authentication and Firestore. There is no server code. All of the protection lives in `firestore.rules`.

No patient information goes in this workspace. This repository is meant to be public: it holds no names, no access codes and no plan content. Those live only in the private database and in the gitignored `seed/` folder on the owner's computer.

## How access works

1. A visitor types the shared team word. The page signs them in anonymously and writes `gate/{uid}` with the word. The rules compare it with `config/gate`, which nobody can read. The word is kept in the browser tab only (session storage and memory), never on disk, and it is forgotten at every sign-out, so the next person on a shared computer has to type it. A link like `...#join=word` is taken out of the address bar the moment it is opened, also when it is opened in a page that is already showing. A word that came in a link is for the sign-in screens only: it is dropped as soon as anyone is signed in and at every sign-out.
2. With the gate passed, the visitor can read the list of names (`roster`). They pick a name, or add a new one with a role (only while a planner has left adding names open).
3. Picking a name links the anonymous session to an email and password credential. The email is made up (`<id>[-vN]@heme-team.example`) and the password is the access code: 10 to 64 characters, not a common word or an easy pattern, and not containing the person's own name. In one batch write the page claims the roster entry and creates `members/{uid}`. The rules check the email in the sign-in token, so an account can only take the name whose email it owns. If the sign-up stops halfway (the connection drops, the tab closes), the same browser finishes it by typing the same code again: it remembers, for good, which sign-in addresses it made an account for and not yet finished. An account at that address that was made anywhere else is never signed in to from the page, whatever code is typed (somebody who knows the team word could have made it on purpose). The person is told to ask a planner for a reset.
4. A `members/{uid}` document opens the workspace, but only while the account still owns that name at its current code version. Planners are members whose record says `planner: true`; only another planner can change that flag, and the first planners are set with `scripts/promote.mjs`.
5. A planner can reset a forgotten code (the name is freed, the person's private answers are deleted, and the code version goes up by one, which changes the email and locks the old account out at once), hide, rename or remove names, and read everyone's first-time answers. A reset also works on a name whose sign-up stopped halfway: on the Team page that name shows a "Reset sign-up" button.
6. The team word is checked every time, not just once: changing it (`scripts/gate.mjs --rotate-word`) retires every earlier gate pass, while people who are already members stay in.

Content (cases, stations, cells) is edited by members with an optimistic revision check (`rev` goes up by exactly one, signed with the editor's own name and the server time). Notes are short threads under any case, station or cell. A thin bar appears at the top when the browser is offline, because changes made offline are only queued and are not saved until the connection returns.

Page-level protections: a referrer policy of `strict-origin` (nothing but the site's own address is ever sent to other sites), a Content Security Policy written into the page at build time, a small script that stops the page being shown inside another site's frame, and every piece of text drawn with `textContent`. Invisible and direction-changing characters are removed from names, notes, comments and edits so two different names cannot look the same.

## Folder map

| Path | What it holds |
| --- | --- |
| `firestore.rules` | The security rules. The most important file. |
| `src/lib/` | State, sign-in, validation, date and map logic (no screens). |
| `src/ui/` | The screens. Everything is drawn with `textContent`, never `innerHTML`. |
| `src/nettest/` | A two-minute network test page to run on a hospital computer before going live. |
| `scripts/` | Build, local static server, seed tools, the browser-test runner. |
| `tests/unit/` | Pure logic, seed builder, privacy check. |
| `tests/rules/` | Security rules, against the Firestore emulator. |
| `tests/e2e/` | Real browser runs (Playwright, phone and desktop sizes) against the emulators. |

## Run the tests

Developed on Node 25 with Java 21 (for the emulators) and the Firebase CLI 15.

```bash
npm install
npx playwright install chromium
npm test
```

`npm test` runs the unit tests, then the rules tests, then the browser tests. Each layer can be run alone: `npm run test:unit`, `npm run test:rules`, `npm run test:e2e`. Nothing here touches a real Firebase project; everything uses the demo project `demo-heme` on local emulators.

## Seeding

`scripts/seed.mjs` writes the plan pages, cases, stations, map cells, the team word and the starting list of names. Existing documents are never replaced unless `--overwrite` is given, so people's edits survive a second run.

- The starting names come from `seed/roster.json`, which is gitignored: `[{ "id": "<random 10 characters>", "name": "..." }]`.
- A real project needs `--project <id>` and the same value as `--confirm-project`. The team word is generated, shown once, and saved nowhere else.
- A dry run (`--dry-run`) prints counts and runs the content checks without writing anything.

## Administrator scripts

Each one shows what it will do first or refuses risky combinations. On a real project every one needs `--project <id>` and the same value as `--confirm-project`.

| Script | What it does |
| --- | --- |
| `scripts/seed.mjs` | Writes the plan, the starting names and the team word. Never replaces what is there. `--overwrite` and a typed `--word` are refused on a real project. |
| `scripts/promote.mjs` | Makes a person a planner (or takes it away with `--demote`). The person must have signed in once. Without `--apply` it only shows who is behind the name and when they signed up, so check it is really them. |
| `scripts/gate.mjs` | `--rotate-word` changes the team word (a new one is generated and shown once). `--self-add off` closes the door to people adding themselves under a new name once the list is complete; claiming listed names keeps working. |

### When someone should no longer have access

1. In the Team page, reset or remove their name (this deletes their member record and raises the code version).
2. If they know the team word, rotate it (`scripts/gate.mjs --rotate-word`) and share the new word with the people who should have it. Otherwise they could sign up again under a new name.

## Going live (each step needs the owner's go)

1. Create a new Firebase project on the free Spark plan. Do not reuse the project of any other app.
2. Enable the Email/Password and Anonymous sign-in providers. Add the Pages host to the authorized domains. Check that "Email enumeration protection" (Authentication, Settings) is on; it is the default for new projects. It stops strangers learning which names have an account.
3. Deploy the rules: `firebase deploy --only firestore:rules --project <id>`.
4. Seed (see above), choosing who receives the team word first.
5. Create `config.prod.json` from the Firebase web app settings (public by design, but kept out of git), then `npm run build`. The published folder is `dist/`; local test builds go to `dist-emulator/` and are never published.
6. Run the network test page from a hospital computer before sharing the app (`npm run build -- --only=nettest`, then publish `dist/nettest/`; it uses placeholder keys and needs no Firebase project). Its verdict reads "Ready", "Partly checked" (amber: nothing is blocked, but a check that needs the real Firebase project could not decide) or "Not ready", and it names which service is the problem. Published before the real project exists, the best it can say is "Partly checked"; "Not ready" is the answer that matters.
7. Publish `dist/` to GitHub Pages. Restrict the API key to the Pages host as an HTTP referrer (`https://<account>.github.io/*`) in the Google Cloud console, then open the live site once and confirm sign-in still works. Open the browser's developer tools once on the live site and check the console for Content Security Policy errors: the policy is tested against the emulators, but only the real host proves it. Consider hosting under a GitHub account or organization that has no other sites: all Pages sites of one account share one browser origin, and with it any saved sign-in.
8. Pilot with two or three people before opening it to everyone, and on the real project check what the local emulators cannot prove. The page relies on the sign-in service answering `auth/email-already-in-use` when a name's address already has an account. The emulator does and Google's documentation says so for linking, but the real service has its own email enumeration protection. Test one deliberately interrupted sign-up: in the browser's developer tools block `firestore.googleapis.com` just after pressing "Create my access code", close the tab, open the site again, pick the same name and type the same code. It must finish. From another browser it must say that a sign-up was started elsewhere and to ask a planner. Then reset that name from the Team page and sign up again.

### Publishing and updating the live copy

The `gh-pages` branch holds only the built site, never the source, the names or the notes. To publish or update it:

1. `npm run build` writes `dist/`: `index.html`, `app.js`, `app.css`, `config.js`, `nettest/` and an empty `.nojekyll`. Check that nothing else is in it.
2. The first publish was a forced push of `dist/` from a clean folder. Since December 5 the live `gh-pages` branch also carries two later commits that added the site icon files (an SVG and two PNGs) and their link lines in `index.html`. The icon came from another session and is not in `dist/`, so a forced push of a fresh `dist/` would remove it. To update without losing it: `git clone --branch gh-pages <repository address> live`, copy the files of `dist/` over that folder (the dot-file too), look at `git diff` and put the icon link lines back into `index.html` if the new build replaced them, commit, and push normally (no `--force`). Or first add the icon files and link lines to the source so that `dist/` carries them; then a clean forced push is safe again. Commit under the account's GitHub "noreply" address, not a personal one.
3. In the repository's Pages settings the source is the `gh-pages` branch, folder `/ (root)`, with HTTPS enforced. After a push, wait for the Pages build to finish, open the live site, check the console, and type the team word.

The plan, cases, stations, map and names live in the database, not in the page, so changing them never needs a new publish. Only a change to the code, the styles or the page settings does. Every push still needs the owner's go. If the site ever moves to another address, add the new address to the API key's referrer list and to the authorized domains (Authentication settings) before the move, and remove the old one afterwards.

## Privacy rules for this repository

- No real names anywhere. `tests/unit/privacy.test.mjs` checks every tracked file against a gitignored `seed/denylist.txt` and for stray email addresses.
- No plan content in tests or fixtures (`tests/fixtures/plan_mini.json` is invented).
- `config.prod.json` contains only the public web settings. Never commit a service account key, a token or the team word.

## Known limits

- Anyone who has the team word can claim a listed name before its owner does. Share the word with the planners first. A planner can reset the name, which locks that account out, and claiming never grants planner status. Checking who is behind a name before `promote.mjs --apply` matters for the same reason.
- Rules cannot rate-limit. Someone with the public API key could still send many denied requests; the free plan simply stops until the next day. There is no way to stop that without paid tools.
- `hidden` only tidies the screen: someone who has the word can still read hidden names. A member can rename themselves to a name already in use.
- A code reset deletes that person's private answers and planner status. They answer the first-time questions again.
- The address for the next code version is predictable (`<id>-v1@...`), and the roster ids are readable by anyone with the team word. Somebody who has the word could make the account for that address ahead of a reset, and the real person would then be told to ask a planner (the account is never taken over, but a planner's time is lost). If it happens, reset the name again (the version goes up once more), or remove the name and add it again, and share the team word only with the people who need it.
- A team word sent as a link (`...#join=word`) is taken out of the address bar, but the browser has already put the full address in its history before the page's script runs, and no script can remove that entry. On a shared computer the next person could pick it from the history. Give the word as plain text to anyone who uses a shared computer, and use the link only for personal computers.
- The browser remembers that it made a sign-in account only after the sign-in service has answered. If the connection drops at that exact moment (the account was made but the answer never arrived), or the browser's stored data is cleared, the same person is told to ask a planner for a reset. That is lost time, never a takeover.
- A browser that blocks site data altogether (cookies and storage switched off for the page) cannot sign anyone in: the sign-in library itself needs somewhere to keep the sign-in. The page says so in plain words and asks the person to allow site data or use another browser. If only the long-lasting storage is blocked, joining and signing in still work, but that browser cannot carry on a stopped sign-up (a planner's reset is needed). Both cases are covered by browser tests.
- Removing invisible characters from names, notes and comments is done by the page, not enforced by the rules (the rules check length only). Somebody who sends requests by hand with the public key can still store such characters. Everything is drawn as plain text, so nothing can run; at worst a name can look like another one.
- "Save mine anyway" after an edit conflict keeps no history of the other version.
- The Content Security Policy is a meta tag, so it cannot stop the page being framed. A small script covers that for ordinary browsers.
- Changes made while offline are queued by the browser and only saved when the connection comes back. The offline bar says so, but a person who closes the tab first loses them.
- The 60 workshop tasks are not shown in this first version; the cases, stations, map, dates and deadlines are.
- It was piloted against the real Firebase project on December 4 (wrong word refused, a sign-up, an interrupted sign-up, promote and demote), but it has not been tested on a hospital network yet. Do the steps under "Going live" in order and stop at any surprise.
