# APP_STORE.md — shipping Betta to the App Store

A launch checklist for *this* app, built from reading the repository and the
current App Store Review Guidelines. Every item is classified:

- **P0** — must be fixed before you can submit, or you will be rejected
- **P1** — strongly recommended before submitting
- **P2** — can ship later

Guidelines checked against
[developer.apple.com/app-store/review/guidelines](https://developer.apple.com/app-store/review/guidelines/)
on 2026-09-14.

**Re-verified at `5f16d88` on 2026-12-25**, against three sources rather than
against this file: the repository, the live Supabase project, and the deployed
web build. Every ✅ below was observed, not remembered — where something could
only be checked by hand or in App Store Connect, it says so instead of claiming
a state. What that pass closed is in §0; what it could not reach is §9.

---

## 0. What will get you rejected

Read this section even if you read nothing else. It is rewritten as things are
closed, so it describes the repository as it stands rather than as it was.

### Closed

1. ~~**No in-app account deletion**~~ — `app/delete-account.tsx` and
   `…_account_deletion.sql`, reachable from Profile. Guideline 5.1.1(v).
2. ~~**No reporting, blocking or moderation**~~ — all four parts of guideline
   1.2 exist: a content filter, reporting, blocking, and published rules and
   contact. See §2.4.
3. ~~**No EULA**~~ — written, bundled, agreed to at sign-up, version recorded.
4. ~~**The name**~~ — renamed to **Betta** on 2026-09-19. See §2.1 for what it
   collided with and why that mattered.
5. ~~**The migrations have not been run**~~ — **all 36 are applied** to the
   live project, latest `20261001090000_harden_rpc_authorization`, plus the
   reviewer seed. Read off `supabase_migrations` on 2026-12-25.
6. ~~**Nothing is hosted**~~ — the three legal pages are **live and correct**.
   Fetched 2026-12-25: `/legal/privacy`, `/legal/support` and `/legal/terms`
   each return 200 with the right title, no surviving `{{placeholder}}`, the
   real support address, and no external script, stylesheet or image. **But
   paste the extensionless URLs** — see the warning below.
7. ~~**Sign in with Apple**~~ — **live**. `auth.identities` holds an `apple`
   row first seen **2026-10-03**, which is proof the App ID capability, the
   Supabase provider and the native sheet all work on a real device. This was
   the guideline 4.8 blocker; it is closed. See §2.2.
8. ~~**EAS is not set up**~~ — `eas.json` exists with four profiles, and
   `extra.eas.projectId` is `3eff8fde-c944-4da9-b957-c0973933adbf`. See §4.
9. ~~**The version is 0.1.0**~~ — `app.json` is `1.0.0`. (`package.json` still
   says `0.1.0`; nothing in the store reads it, so it is cosmetic.)

### ⚠️ The URL you paste is not the URL in this repo's docs

`…/legal/privacy.html` answers **307** and redirects to `…/legal/privacy`.
Cloudflare's static-asset handling drops the `.html`, so the extension form is
a redirect rather than a page. The final page is correct; a browser follows it
without complaint.

**Paste the extensionless form into App Store Connect:**

```
https://betta.weinsteinben2.workers.dev/legal/privacy
https://betta.weinsteinben2.workers.dev/legal/support
```

`app_store_product/06-urls/urls.md` still documents the `.html` form. Do not
hand Apple a URL whose first response is a redirect when the direct one is
one character shorter.

### Still open, in the order they will bite

1. **Push has never been seen to arrive on a phone (P0).** `notify` was deployed
   on 2026-12-25; until then no Edge Function was, and no announcement had ever
   been sent. All three kinds answer correctly on the live project, but only for
   bets with nobody to notify, so delivery itself is untested. It needs an APNs
   key, which `eas build` offers to create: **say yes when it asks to set up push
   notifications.** Then post a bet from one account and watch a second phone.
   `sweep-media` is still not deployed; that only delays cleaning up photos on
   cancelled bets.
2. **Sign in with Apple tokens are not revoked on account deletion (P0).** See
   §2.3.
3. **Custom SMTP (P1).** Supabase's built-in sender is heavily rate-limited and
   in practice only reaches the project owner, so a real user cannot reset a
   password. It does not block review: the reviewer is handed a password, and
   `appreview@betta.local` could not receive mail in any case. Sign-up is
   unaffected, because the project auto-confirms. Resend or SendGrid into
   Supabase → Authentication → Emails; whether it is done is only visible in
   the dashboard.
4. **The review account has no media (P1).** Checked 2026-12-25: all six bets
   visible to `appreview@betta.local` have **zero attachments and zero proof**.
   The seed omits media deliberately (§6), so a reviewer never sees the photo,
   the video or the proof gallery — a third of what the screenshots promise.
   **Sign in as the reviewer on a device and post a new bet with a photo on
   it** (§6 says why it has to be a new one), which also exercises the picker's
   permission prompt.
5. **Demo mode must not ship (P0).** See §7. Verified absent from the
   *deployed web build* on 2026-12-25 — the page renders Google, email and
   nothing else. That is the same Metro pipeline, so it is good evidence, but
   **it is not the iOS binary**. Repeat the look on TestFlight.
6. **A person has to read the reports (P0).** Guideline 1.2 asks for a timely
   response and the terms promise 24 hours. `reports` holds **0 rows**, so the
   table works and the habit is untested.
7. **App Store Connect itself (P0).** Every answer is drafted — §2.5, §2.8,
   §3.1, §6 — and none of it is entered. That is an afternoon of typing, not
   engineering.
8. **Real hardware (P0).** §5's device and functional matrices. Nothing here
   records them as having been worked through.

**The good news:** the single biggest risk you might have expected — being
treated as a gambling app — is manageable, and your existing architecture is
most of the defence. See §2.

## 0b. Decisions taken

Settled by the owner on 2026-09-15. Recorded here so nothing re-proposes work
they have already ruled out.

| Decision | Answer | What it means for the code |
| --- | --- | --- |
| **Platform** | **iOS only for 1.0.** Android is a later version, not this one | Nothing is removed — `app.json` keeps its Android block so the option stays cheap — but no Play listing, no Play review, and the device matrix is iPhone only |
| **Language** | **English only** | No string extraction, no RTL audit, no Hebrew listing. Amounts stay in shekels, which they already were |
| **The web build** | **A test surface until the app ships**, and not needed afterwards | `public/robots.txt` keeps it out of search while leaving `/legal/` crawlable. **See the catch below** |
| **Scope** | **Nothing new in 1.0.** Only what is already built | Everything still open is a fix, a config, or somebody else's account — no features |
| **Apple account** | **In place** — the Apple Developer account exists and the Apple sign-in capability is live on it (§2.2). Whether it is individual or company is whatever was chosen at enrolment | That choice sets the seller name shown publicly, and the legal text's "we" follows it — read `legal-text.json` once against the name on the account |

### The catch in retiring the web build

The privacy policy and support URLs in App Store Connect have to stay live for
as long as the app is listed — Apple re-checks them, and a dead privacy policy
URL is grounds for removal. Those pages are served **out of the web build**
(`public/legal/*.html`, generated by `npm run build:web`).

So "after the app ships we don't need it" holds for the *app* half of that
deployment and not for the legal half. Two ways through, both cheap:

1. **Keep deploying the web build** and just stop pointing anybody at it. It
   costs nothing on the free tier and the URLs keep working.
2. **Host the three generated pages on their own**, anywhere static. They are
   self-contained HTML with no script, no stylesheet and no image, precisely so
   this is possible.

Decide it when the app is approved, not before — but do not let the pages go
dark with the app build.

---

## 1. Product readiness

### Works today

| Flow | State | Notes |
| --- | --- | --- |
| Account creation | ✅ | Email + password, handles confirmation on and off |
| Profile setup | ✅ | Redesigned on this branch |
| Password recovery | ✅ | Complete end to end as of `9efedcb`; **needs custom SMTP** |
| Group create / join by code | ✅ | |
| Invite links | ✅ | 72-bit token, expiry, revocation, reuse |
| Duels | ✅ | Real two-person group, sealed from both join paths |
| Private bets | ✅ | `bet_invitees` + `can_see_bet` |
| Multi-option bets (2–8) | ✅ | |
| Join / switch / leave a bet | ✅ | Trigger-enforced while open |
| Lock / resolve / cancel | ✅ | Creator only; resolution is one transaction |
| Proof of outcome | ✅ | Migration applied; verified 2026-12-25 |
| Comments and likes | ✅ | Redesigned on this branch |
| Settlement | ✅ | Client-side simplification, server-side balances |
| Push notifications | ⚠️ | `notify` is deployed and answering; delivery to a phone is untested — §0 |
| Local deadline reminders | ✅ | |
| Media upload | ✅ | With the caveats in §1.2 |
| Logout | ✅ | |
| Empty states | ✅ | Feed, groups, comments all have real ones |
| Loading states | ✅ | Skeletons, not spinners, where the shape is known |
| Light / dark | ✅ | One class name correct in both; drift test in CI-less jest |

### Gaps

| # | Gap | Pri |
| --- | --- | --- |
| 1 | ~~Account deletion~~ **FIXED** — in-app, reachable from Profile | ✅ `app/delete-account.tsx` |
| 2 | ~~Report / block / moderate~~ **FIXED** — all four parts of 1.2 | ✅ §2.4 |
| 3 | **Custom SMTP** — password reset only reaches the project owner without it. **Still the one open P0 with a technical shape** | **P0** |
| 4 | ~~Proof-media migration not run~~ **FIXED** — all 36 migrations applied | ✅ verified 2026-12-25 |
| 5 | ~~Offline behaviour~~ **FIXED** — failures are classified; offline, expired, rate-limited and unavailable each say so | ✅ `errors.ts` |
| 6 | ~~Media upload orphans objects~~ **FIXED** — a partial failure sweeps what it uploaded | ✅ `discardUploads` |
| 7 | ~~Signed URLs expire~~ **FIXED** — a screen re-reads when the app returns after being away | ✅ `use-foreground-refresh.ts` |
| 8 | ~~No global 401 handler~~ **FIXED** — a 401 off the auth endpoints ends the session cleanly | ✅ `supabase.ts` fetch wrapper |
| 9 | Part payment capped at the outstanding amount; genuine overpayment has nowhere to go (CLAUDE.md §7.3) | P2 |
| 10 | ~~One push token per user~~ **FIXED** — `user_devices`, one row per device | ✅ `…_user_devices.sql` |
| 11 | `my_stats.bets_settled` counts ledger rows, so zero-winner bets do not appear | P2 |

### Error and offline states — **done**

A failed request used to become a string in an `ErrorNotice`, which was honest
but undifferentiated: "Failed to fetch" read identically whether the user was in
a lift, the project was paused, or their session had expired. Reviewers **do**
test in Airplane Mode, and that string reads as a broken app rather than an
offline one.

`src/lib/errors.ts` now classifies a failure as `offline`, `expired`,
`slow-down`, `unavailable` or `unknown` from the real strings the platforms
throw, and `useAsync` carries the kind alongside the message. The rate-limit
sentence written by `enforce_write_rate` is passed through verbatim, because it
is already aimed at a person.

---

## 2. Apple requirements

### 2.1 Gambling — how to not become a gambling app

This is the existential positioning question, so be precise about it.

**Guideline 5.3.4** governs *real money gaming* — "sports betting, poker, casino
games, horse racing" and lotteries — and requires licensing, geo-restriction and
that the app be free. **It does not apply to you**, because no money or
anything of value moves through the app. The `bet_ledger_entries` table records
an obligation; settlement happens in cash outside the app. There is no wallet,
no in-app currency, no payment processor, nothing purchasable.

**That is a compliance posture, not an accident, and it is fragile in exactly
one way: how the app presents itself.** A reviewer decides what your app *is*
in about ninety seconds, from the name, the icon, the screenshots and the first
screen.

**The name was the biggest lever here, and it has been pulled.** The app was
called *Lotus Bet* until 2026-09-19. That collided with a live online casino and
sportsbook at `lotusbet.casino` (operated by DLDAtech N.V., launched 2026),
alongside Lotus365, Lotusbook365 and lotusbet365 — a whole cluster of real-money
gambling brands. A reviewer who searched the app name found casinos, which is
the worst possible first ninety seconds for an app whose entire compliance
posture is *no money moves through it*.

It is now **Betta**, which collides with none of them. Keep it that way: do not
reintroduce "bet", "odds" or "casino" into the name, the subtitle or the
keywords.

*(Those competitor names are recorded here deliberately and must stay spelled as
they are — they are the evidence for the decision, not references to this app.)*

**Do (P0):**
- Keep the money statement **where it now lives: Settings → Money, and the
  terms.** This bullet used to read "on the auth, new-bet, settle-up and profile
  screens", which is no longer true and was never a compliance requirement — the
  owner collapsed five restatements into one on the grounds that a denial
  repeated five times was the loudest thing the product said about itself
  (CLAUDE.md §1). The commitment did not change and `__tests__/legal.test.ts`
  still guards the words. **Do not scatter it back through the screens**, and do
  not read the earlier wording here as an instruction to.
- Say "keeps score" and "who owes whom", never "place a bet", "odds", "stake"
  or "payout", in the App Store description, subtitle and keywords.
- Put the disclaimer in the **App Store description itself**, not just in-app.
- Use review notes (§6) to state plainly that no money is handled.

**Never:**
- Add a wallet, balance top-up, or any payment integration.
- Use casino iconography — chips, dice, cards, roulette — in the icon or
  screenshots.
- Buy gambling keywords.

**Also relevant: guideline 1.4.5** — apps should not urge users into activities
that risk physical harm. The bet-suggestion feature (`suggestions.ts`) should be
checked to make sure nothing it proposes is a dare. **Audited in full — clean.**

Every suggestion is a *prediction about something that was going to happen
anyway* — will it rain, will they be late, will anyone reply — and not one asks
the user to perform an act. That is the distinction 1.4.5 turns on: a dare has
the grammar of an instruction or an endurance superlative, and none of these do.

The audit is now a check rather than a memory. `__tests__/suggestions.test.ts`
fails the build on dare vocabulary, on a title that is not a question, and on
one that opens as an imperative aimed at the user — so a suggestion added next
year cannot quietly reintroduce the problem. The rule is written at the top of
`suggestions.ts` where somebody adding one will read it.

### 2.2 Sign in with Apple — **done**

This section has been a blocker twice and is now closed. It first said "not
required", with the caveat that *"if you later add Google sign-in, it becomes
required immediately."* Google sign-in was added on 2026-09-18, the caveat
fired, and it became a P0.

Guideline 4.8 applies the moment an app offers a third-party login as a primary
sign-in. It then requires a second option that limits data collection to name
and email and does not track — Sign in with Apple is what satisfies it. Google
alone is a rejection.

**It works, and the proof is a row rather than a screenshot.** `auth.identities`
holds an `apple` identity first seen **2026-10-03 12:22 UTC** (14 `google`, 10
`email`, 2 legacy `phone` alongside it). An Apple identity cannot exist unless
the App ID capability is ticked, the Supabase provider is enabled with the
bundle id as its client id, and somebody completed the native sheet on a real
iPhone. All three, in one row.

That also closes the one flow nothing in the repository could exercise: Apple's
button is iOS-only — `isAvailableAsync` gates it, and Apple's *web* OAuth flow
needs a Services ID and key this project does not have — so the design loop on
the web cannot see it. The live web build confirms the gate still behaves:
loaded on 2026-12-25 it renders "Continue with Google" and no Apple button,
which is correct on that platform and not a regression.

The code never needed changing: `SocialAuthButtons` renders both providers as
one list and has no prop to show only Google, precisely so this cannot regress.
See CLAUDE.md §6 for the two-value nonce and the once-only name.

**What to keep true:** if the Apple provider is ever switched off in Supabase
while Google stays on, the app is back in the rejection case with no code
change and nothing on screen to say so.

### 2.3 Account deletion — **done**

Guideline 5.1.1(v), quoted in §0. Required, in-app, discoverable, not
"email us to delete". Built: `app/delete-account.tsx` over
`…_account_deletion.sql`, reachable from Profile. The design below is what
shipped, and it is worth keeping in mind if anyone ever proposes a hard
delete.

**One gap, found 2026-12-25: Apple's tokens are never revoked.** Apple's page on
this guideline says apps that support Sign in with Apple "should use the Sign in
with Apple REST API to revoke user tokens" on deletion
([source](https://developer.apple.com/support/offering-account-deletion-in-your-app/)).
`delete_account()` removes the `auth.users` row and never talks to Apple, so
Betta stays listed under the person's Apple Account. Closing it needs a Sign in
with Apple key (`.p8`) from the developer account and an Edge Function to hold
it, which is the one reason this app needs that key at all.

**The product decision first:** a user's rows are load-bearing for other people.
Deleting a participant's `bet_ledger_entries` would unbalance a settled ledger
for everyone else in the group. The defensible design is a **soft delete**:

- Scrub `display_name` to "Deleted user"; null `email`, `phone`, `avatar_url`,
  `expo_push_token`, `username`
- Delete `bet_comments` and `bet_likes`
- **Keep** `bet_ledger_entries` and `bet_positions` so other people's history
  stays coherent
- Delete the `auth.users` row so they can no longer sign in

Tell the user what is kept and why, on the confirmation screen. Apple accepts
this; what it does not accept is no path at all.

### 2.4 User-generated content — **built, minus the habit**

Guideline 1.2 requires four things. All four are built; the fifth row of the
table — a person who reads what gets reported — is the part that is not code and
is still open (§8, item 19).

| Required | State | Where |
| --- | --- | --- |
| Filter objectionable material | ✅ | `content-rules.ts`, applied to bet titles, descriptions, option labels, comments and display names — and applied **above** the demo short-circuit, so demo is never more permissive than production |
| Report offensive content | ✅ | Press and hold a comment or a bet → `report-sheet.tsx` → `report_content` RPC. The reported user is resolved server-side; an invisible target is refused with the same error as a nonexistent one, so it is not an oracle for private bets |
| Block abusive users | ✅ | `user_blocks`, enforced in the policy on `bet_comments` rather than in the client. Mutual, and the blocked party is not told |
| Published contact info | ✅ | Profile → About → Support, plus the live `/legal/support` page. `EXPO_PUBLIC_SUPPORT_EMAIL` is set in **every** `eas.json` profile and the deployed page was fetched on 2026-12-25 with the real address substituted. Keep it set — unset, the app ships with no contact row at all |

The **EULA** with its no-tolerance clause is `legal-text.json`, rendered at
`app/legal/terms.tsx` and agreed to on the sign-up screen, with the version
recorded against the account in `users.terms_version`.
`__tests__/legal.test.ts` asserts the clauses Apple actually looks for — no
tolerance, a 24-hour response, reporting, blocking, and removal of accounts
that post abuse — because the way those go missing is a well-meaning edit
rather than a bug.

**The one human commitment left (A9):** somebody has to read the `reports`
table and act within 24 hours. That is not code and it is not optional.

**Scope note:** your content is only ever visible inside private groups, never
publicly. That reduces real-world risk considerably but does **not** exempt you
— 1.2 is about user-to-user content, and friends-only content is still
user-to-user.

### 2.5 Privacy, nutrition labels and ATT

**Privacy nutrition labels (P0)** — declare in App Store Connect. Based on the
schema, you collect and link to identity:

| Data | Collected | Linked | Used for |
| --- | --- | --- | --- |
| Email address | Yes | Yes | Account |
| Name (display name) | Yes | Yes | App functionality |
| Photos or videos | Yes | Yes | App functionality |
| User content (comments) | Yes | Yes | App functionality |
| Identifiers (user id, push token) | Yes | Yes | App functionality |
| Phone number | Legacy accounts only | Yes | Account |

**Tracking: none.** There is no analytics SDK, no ad SDK, no third-party
tracker anywhere in `package.json`. So:

- **ATT prompt: not required**, and you should not add one. Guideline 5.1.2(i)
  requires the prompt only if you track; showing it without tracking is itself a
  problem.
- Declare "Data Not Used to Track You".
- If you later add analytics, revisit this whole section first.

**Privacy policy (P0)** — required, must be a live URL in App Store Connect,
and must cover what the table above says. It is written:
`legal-text.json` → `app/legal/privacy.tsx` in the app, and
`<origin>/legal/privacy` on the web, generated by `npm run legal` as part
of `npm run build:web`. Deploy the web build and the URL exists.

#### The answer sheet

App Store Connect asks this as a click-through wizard rather than a table, and
the wording below is what to pick, in order. Answer it once and it stays
answered.

**Does this app collect data? → Yes.** Then, for each type:

| Screen | Answer |
| --- | --- |
| Contact Info → Email Address | **Collect.** Linked to identity. Purpose: App Functionality. Used for tracking: **No** |
| Contact Info → Name | **Collect.** Linked. App Functionality. Tracking: No |
| Contact Info → Phone Number | **Collect.** Linked. App Functionality. Tracking: No. *(Legacy accounts only — nothing collects one now, but rows still carry them, so declaring it is the honest answer)* |
| User Content → Photos or Videos | **Collect.** Linked. App Functionality. Tracking: No |
| User Content → Customer Support | **Do not collect** *(support is plain email, outside the app)* |
| User Content → Other User Content | **Collect.** Linked. App Functionality. Tracking: No *(bet titles, descriptions, option labels, comments)* |
| Identifiers → User ID | **Collect.** Linked. App Functionality. Tracking: No |
| Identifiers → Device ID | **Collect.** Linked. App Functionality. Tracking: No *(the Expo push token, only when notifications are on)* |
| Usage Data, Diagnostics, Location, Financial Info, Health, Contacts, Search History, Browsing History, Sensitive Info, Purchases | **Do not collect** |

**Financial Info is "do not collect" and that is the whole point.** The app
records an amount; it never sees a payment instrument, a balance, or a
transaction. If a future change makes that answer anything else, read §2.1
again before shipping it.

### 2.6 Push notifications

Guideline 4.5.4: push must be opt-in and must not be required to use the app.
✅ Already correct — one switch on Profile, off means off, the app works fine
without it.

The permission prompt is preceded by context rather than fired on launch —
**done**. `registerForPushNotifications()` used to run the moment a session
existed, which triggered the system dialog before the user had seen a single
bet. On iOS that dialog appears **once**: decline it and the only way back is
the Settings app, which nobody finds.

`NotificationPrimer` now explains what will be sent and only then calls the one
function that can trigger the system dialog, and only when the OS permission is
still `undetermined` — somebody who already granted or already declined never
sees it. "Not now" leaves the permission untouched, so the Profile switch can
still ask properly later.

### 2.7 In-app purchase

Not applicable — nothing is sold. Guideline 3.1.1 is not engaged. **Keep it that
way**: the moment you sell anything digital, you are in IAP and the "no money"
positioning gets more complicated.

### 2.8 Age rating

Answer the App Store Connect questionnaire honestly. "Contests" and
"Simulated Gambling" are the questions that matter.

#### The answer sheet

| Question | Answer | Why |
| --- | --- | --- |
| Contests | **Yes, Infrequent/Mild** | Friends bet each other on outcomes. That is a contest, and saying otherwise would be the misrepresentation |
| Simulated Gambling | **None** | Simulated gambling means wagering with virtual currency. There is no currency here at all, virtual or otherwise — §2.1 |
| Alcohol, Tobacco, or Drug Use or References | **None** | Nothing in the app is about them. Users could of course write anything, which is what the next row is for |
| Profanity or Crude Humor | **Infrequent/Mild** | It is user-generated text between friends. Filtered, but not sanitised |
| Violence (all categories) | **None** | |
| Sexual Content or Nudity | **None** | |
| Horror/Fear Themes, Mature/Suggestive Themes | **None** | |
| Medical/Treatment Information | **None** | |
| Gambling (the separate real-money question) | **No** | No money, no wallet, no payment processor. The same sentence as the review notes |
| Unrestricted Web Access | **No** | The app opens no browser and renders no arbitrary URL |
| User-Generated Content | **Yes** | Comments, bet titles, display names, photos. This is why §2.4 exists |
| Age Assurance | **Yes** | The app asks for a date of birth and refuses an account under 16 — see below. Answering "No" stopped being true with `…_minimum_age.sql` |

**App Store Connect computes the rating from those answers; this file no longer
predicts it.** It used to say 12+. Apple replaced 12+ and 17+ with **13+, 16+
and 18+** ([announcement](https://developer.apple.com/news/?id=ks775ehf)), and
the questionnaire has gained questions this table does not cover, including
Shared Location and Dating and Relationships (both **No**: neither exists here).
Do not under-declare to chase a lower one:
misrepresenting here is its own violation, and the UGC answer in particular is
what makes the moderation work in §2.4 coherent rather than decorative.

#### Set the rating to 16+, because the terms already say 16

The questionnaire rates **content**; the terms set a **contractual minimum** of
16, which the sign-up screen states and the database enforces. While the tiers
were 12+ and 17+ neither matched, and which way to miss was a judgment call.
**There is a 16+ tier now, so the two can simply agree.** If the computed rating
comes out lower, raise it to 16+ with the override on the age rating screen.

### 2.9 The legal pages, and where they come from

Three documents — the terms (which are the EULA), the privacy policy and the
support page — live as text in **`legal-text.json`** and are rendered twice:

- `app/legal/terms.tsx`, `privacy.tsx` and `support.tsx` inside the app, over
  the shared renderer in `src/components/legal-document.tsx`;
- `public/legal/*.html` for the web, generated by `scripts/build-legal-html.js`
  and written automatically by `npm run build:web`.

**One source, two renderers.** What somebody agrees to at sign-up, what
`users.terms_version` refers to, and what a reviewer reads at your privacy
policy URL are the same words by construction rather than by diligence.

**Why the text is bundled rather than only hosted.** Until this existed, the
sign-up checkbox linked at `example.invalid` — so the one screen in the app
where a person agrees to the rules pointed at nothing. Bundling means the
agreement is real from the first account, before any hosting decision and with
no network. The hosted copy is then the *listing's* URL rather than the only
copy.

The generated pages carry no script, no stylesheet and no image: a legal page
that fails to render because an asset did not load is a legal page that is not
published. They follow the reader's colour scheme, and they are gitignored,
because the support address comes from the environment and a committed copy
would carry whichever machine last built it.

`__tests__/legal.test.ts` holds the parts that are compliance rather than
prose: that no placeholder survives rendering, that `TERMS_VERSION` is read off
the text itself, that the terms state a no-tolerance policy and a 24-hour
response, that the privacy policy names every row of the nutrition label in
§2.5, and that the generated HTML escapes its input rather than pasting it into
markup.

**Not legal advice.** This is a careful, honest description of what the app
actually does, written to satisfy guidelines 1.2 and 5.1.1. Have a lawyer read
it before you rely on the liability and warranty clauses.

---

## 3. Store listing

| Item | Requirement | Pri |
| --- | --- | --- |
| **App name** | ✅ **Betta**, renamed 2026-09-19 away from a name that collided with live casino brands — see §2.1. 30-char limit, well inside it | P0 |
| **Subtitle** | 30 chars. Lead with friends and score, not betting. e.g. "Settle it with your friends" | P0 |
| **Description** | Open with what it is and what it is not. Put the no-money line in the first paragraph | P0 |
| **Keywords** | 100 chars. **Avoid** casino, gambling, betting odds, sportsbook, wager. **Use** friends, group, challenge, scoreboard, settle, dare, prediction | P0 |
| **Screenshots** | **Rendered — 26 PNGs in `app_store_product/01-screenshots/`**, light and dark, at 1290×2796 and 1242×2688, demo badge suppressed. Dimensions verified 2026-12-25. iPad not needed (`supportsTablet: false`). **Confirm in App Store Connect which slot it wants each set in** — the required sizes are Apple's to change and this file is not the place to assert them | P0 |
| **App icon** | ✅ **Ready to upload** — `app_store_product/02-app-icon/icon-1024.png`, re-verified 2026-12-25 as 1024×1024, PNG colour type 2, **no alpha channel**. **The artwork still illustrates the old name** — drawn as a lotus/fanned-cards shape for *Lotus Bet*, it means nothing under *Betta*, and the recolour changed the paint rather than that fact. Shipping it is a choice, not a blocker | P0 |
| **Privacy policy URL** | ✅ **Live** — `https://betta.weinsteinben2.workers.dev/legal/privacy`, 200 on 2026-12-25. **Not the `.html` form**, which 307s to this one | P0 |
| **Support URL** | ✅ **Live** — `https://betta.weinsteinben2.workers.dev/legal/support`, 200, real address substituted. Same `.html` caveat | P0 |
| **Marketing URL** | Optional | P2 |
| **Promotional text** | 170 chars, editable without review — good for "new this week" | P2 |

**Screenshot advice specific to this app:** show the group, the comment thread
and the settle-up screen. Do **not** lead with the odds bar and a large ₪
figure — out of context it is the most gambling-looking screen you have.

**The icon carries both brand colours now.** The mark is the same five-petal
geometry it always was, repainted as one vertical ramp — Spring Mint at the
fan's base rising to accent blue at the tips. Its own file argues the case
against gradients on an icon and then says why this one is the exception: what
downscaling destroys is *small* gradients, and this is a single sweep across
the whole shape with nothing fine in it to lose. Checked at 60px on both
grounds before it went in.

**The icon is done.** `scripts/build-icons.mjs` now writes `icon.png` at
1024×1024 with **no alpha channel** — it previously composited onto an opaque
ground but still emitted a 4-channel PNG (verified `hasAlpha: true`), which App
Store Connect refuses at upload, after a full build. The script prints the
alpha state of every file it writes, because that is the property that gets
rejected and looking is the only way to notice. It is full-bleed and not
pre-rounded: Apple applies its own mask, and rounding it here shows as a dark
halo inside that mask.

### 3.1 Draft copy

Written to be used, not as a template. Everything below assumes the name is
still "Betta"; if it is renamed (§2.1), swap it through and nothing else
changes.

**Subtitle** (30 char limit)

```
Who owes who, settled
```
`21 chars.` Alternatives that also fit: `Keep score with your friends` (28),
`Settle it with your friends` (27).

**Description**

The first two sentences are doing the compliance work. A reviewer deciding
whether this is a gambling app reads the top of the description and the
screenshots, and nothing else.

```
Betta is where friends settle arguments.

It does not handle money. There is no wallet, no payments and nothing to
buy — Betta writes down who said what and who ended up owing whom, and
you settle up with each other however you already do.

Start a group with the people you actually argue with. Post the question —
will he be on time, will it rain before Friday, does the landlord fix the
boiler this month — and give it two to eight answers. Everyone picks a side
before the deadline. When you know the result, whoever posted it calls it,
and the app works out where everybody stands.

• Groups, or a one-on-one challenge by username
• Two to eight outcomes per question, not just yes and no
• A photo or clip on the question, and proof of the result afterwards
• Comments, so the arguing happens in the app instead of six chat threads
• A running total per person, netted across every group
• Settle-up that tells you the fewest payments that square everyone
• Private questions inside a group, when it is not everyone's business

Nothing is public. Everything lives inside a group you were invited to, and
people are found by username — there is no directory to browse.

Betta is a ledger, not a bookmaker. No money moves through the app.
```

**Keywords** (100 char limit, comma-separated, no spaces after commas)

Deliberately free of casino, gambling, betting, odds, sportsbook, wager and
stake — §2.1 explains why those terms are the risk.

```
friends,group,challenge,dare,settle,scoreboard,keep score,who owes,prediction,argue,tally,friendly
```
`98 chars.`

**Promotional text** (170 chars, editable without review)

```
Comments now open in a sheet over the feed, so reading the argument no longer
costs you your place in it.
```

---

## 4. Build and release configuration

### Current state, read from `app.json`

| Setting | Value | Verdict |
| --- | --- | --- |
| `name` | "Betta" | See §2.1 |
| `version` | `1.0.0` | ✅ Release version set |
| `ios.bundleIdentifier` | `app.betta.mobile` | Fine; must match App Store Connect. Changing it later means a new app |
| `ios.supportsTablet` | `false` | Fine — no iPad screenshots needed |
| `ITSAppUsesNonExemptEncryption` | `false` | **Correct and valuable** — pre-answers export compliance, see §4.2 |
| `orientation` | `portrait` | Consistent with the design |
| `userInterfaceStyle` | `automatic` | Correct — both schemes are real |
| `newArchEnabled` | `true` | Fine on SDK 57 |
| Splash | configured light + dark | ✅ |
| Permission strings | photos, camera, microphone — all present and human | ✅ **Reviewers read these** |
| `extra.eas.projectId` | `3eff8fde-c944-4da9-b957-c0973933adbf` | ✅ Set. **Push notifications are silently dead without it** — no error, nothing on screen — which is why it was a P0 |
| `usesAppleSignIn` | `true` | ✅ With the `expo-apple-authentication` plugin; §2.2 |
| `updates.url` / `runtimeVersion` | EAS Update, `appVersion` policy | Fine |
| `eas.json` | **present**, four profiles | ✅ See below |

### Build configuration — **done**

`eas.json` carries `development`, `device`, `preview` and `production`, all
extending one `base` profile that holds the four public environment variables.
Three properties of it are load-bearing:

- **The env lives on `base`, not on `production` alone.** A preview build that
  pointed at nothing was how a "works on my machine" bug used to get made.
- **`production` has `autoIncrement: true`.** App Store Connect rejects a
  duplicate build number, and that is a 30-minute round trip to discover.
- **`EXPO_PUBLIC_ENABLE_DEMO` is absent from every profile**, which is what
  keeps the "Skip sign-in" button out of the shipped app (§7).

### Still to do here (P0)

- **Signing**: let EAS create the distribution certificate and provisioning
  profile when it offers. That is the normal path and nothing here needs it
  done differently.
- **Confirm `ITSAppUsesNonExemptEncryption` survived** any `app.json` edit
  before you build — §4.2.

### 4.2 Export compliance

`ITSAppUsesNonExemptEncryption: false` is already set, which skips the upload
questionnaire. That is the right answer here: the app uses HTTPS and the
platform's own crypto, and implements none of its own. Keep it. **P0 — verify
it survives any `app.json` edit.**

### 4.3 Environment variables — **set**

All four are in `eas.json` on the `base` profile, which every other profile
extends, so a preview build points at the same backend a production build does:

```
EXPO_PUBLIC_SUPABASE_URL        https://ckuyggihxeedkovswjhj.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY   sb_publishable_…
EXPO_PUBLIC_WEB_ORIGIN          https://betta.weinsteinben2.workers.dev
EXPO_PUBLIC_SUPPORT_EMAIL       a real address
```

and **no profile has `EXPO_PUBLIC_ENABLE_DEMO`**. See §7.

The EAS project id is not an environment variable here — it is
`extra.eas.projectId` in `app.json`, which is where `expo-notifications` reads
it from.

### 4.4 Crash reporting and analytics

**Neither exists.** No Sentry, no analytics SDK.

- Crash reporting: **P1**. Shipping without it means a crash on someone's iPhone
  15 is invisible to you. Note that adding Sentry changes your privacy labels.
- Analytics: **P2**, and think hard. Adding one flips you into "Data Used to
  Track You" and an ATT prompt, for an app that currently has the cleanest
  possible privacy story. That story has real value.

---

## 5. Technical release checklist

### Run before every submission

```bash
npm run typecheck                  # tsc --noEmit
npm test                           # jest
npm run lint                       # expo lint
npm run theme:check                # global.css has not drifted from theme-colors.json
supabase/test/run.sh               # migrations + RLS + RPCs + both seeds, on throwaway Postgres
npx expo export --platform ios --output-dir /tmp/export-check
```

**Last run here on 2026-12-25**, all of it except the linter:

| Command | Result |
| --- | --- |
| `npm run typecheck` | ✅ clean |
| `npm test` | ✅ **486 tests, 23 suites**, ~2s |
| `npm run theme:check` | ✅ `global.css` matches `theme-colors.json` |
| `supabase/test/run.sh` | ✅ **all 57 sections**, throwaway Postgres 16 |
| `npx expo export --platform ios` | ✅ one 5.4 MB Hermes bundle, no resolution errors |
| `npm run lint` | ❌ **does not run at all** — see below |

### The linter has still never executed, and now we know why

APP_STORE.md used to say this was "unverified in this environment" and imply a
clean checkout would be fine. It is not. `npx expo lint` installs ESLint 10,
and `eslint-config-expo` bundles plugins that ESLint 10 breaks:

```
Error while loading rule 'react/display-name':
  contextOrFilename.getFilename is not a function
```

Pinning ESLint 9 gets past that and into the next one — the TypeScript import
resolver inside the bundled `eslint-plugin-import` loads with the wrong
interface, so **648 of 710 findings are `import/no-unresolved` on the `@/`
alias**: noise, not code.

What was learned by running it anyway, against `app` and `src`:

- **The config errors on the one file it exempts in spirit.**
  `src/components/animated.ts` imports `Animated` from
  `react-native-reanimated`, which is precisely what the rule forbids — and
  that file is the module the rule tells everybody else to import *instead*.
  It cannot import itself. **Fixed**: an override next to the one the Deno
  payout directory already has. This is what a lint rule that has never run
  looks like.
- The remaining 48 real findings are `react-hooks/*` from the React-Compiler-era
  plugin (`immutability`, `set-state-in-effect`, `refs`, `purity`) — rules this
  code was never written against. Worth a read some day; **not a shipping
  concern** and not evaluated here.

**Deliberately not fixed: the dependency problem.** Adding ESLint to
`devDependencies` would stop `expo lint` installing its own — and it would also
stop CI's lint step being advisory, which means a currently-green pipeline would
start failing on 710 findings, 648 of them resolver noise. That is a trade to
make on purpose, not as a side effect of a submission checklist. Until then
`npm run lint` is a check nobody can run, and this table says so rather than
leaving a blank.

**Two environment variables must be set on the production build**, and nothing
in the code can check them for you because they only exist at build time:

```
EXPO_PUBLIC_SUPPORT_EMAIL=<a real address somebody reads>
EXPO_PUBLIC_LEGAL_ORIGIN=<where the web build is deployed>   # or EXPO_PUBLIC_WEB_ORIGIN
```

Both are set, with real values, on `eas.json`'s `base` profile — so they are
visible in the file you have to edit anyway, and a preview build has them too.
Unset, the app is not broken — it simply renders no contact row, which is the
one thing guideline 1.2 asks for. `npm run legal` prints a warning when it generates the
pages with a placeholder address; that warning is the check.

**Note:** `eslint.config.js` now exists, so `expo lint` finds a config instead
of trying to download one. Beyond the Expo preset it encodes the four traps
CLAUDE.md records as having already bitten once — importing `Animated` from
reanimated directly, `Alert.alert`, a `dark:` variant, and an interpolated
class name — as errors rather than as prose somebody has to remember.

**Not verified here.** This environment's registry cannot resolve ESLint's
dependency tree through the proxy, so the config has never been executed. Run
`npm run lint` once on your machine; `expo lint` installs what it needs on
first run.

### Device matrix

| Check | Pri |
| --- | --- |
| iPhone SE (smallest supported) — nothing clipped, no overflow | P0 |
| iPhone 15/16 Pro — the design target | P0 |
| iPhone Pro Max — hero and feed card proportions hold | P1 |
| Physical device, not just simulator — media picker, camera, push, haptics **do not work properly in the simulator** | P0 |
| Light mode | P0 |
| Dark mode | P0 |
| Reduce Motion on | P1 |
| Dynamic Type at larger sizes | P1 |
| Safe areas — notch and home indicator | P0 |
| Keyboard — every form; the comment composer especially | P0 |

### Functional matrix

| Check | Pri |
| --- | --- |
| Fresh install → sign up → profile setup → create group → post bet | P0 |
| Existing account sign-in | P0 |
| Password reset end to end **on a real device with real email** | P0 |
| Invite link: `https://` on a device without the app installed | P0 |
| Deep link: `betta://` with the app installed | P1 |
| Media permissions: grant, deny, and deny-then-enable-in-Settings | P0 |
| Notification permission: grant and deny | P0 |
| Slow network (Network Link Conditioner, 3G) | P1 |
| **No network** — every screen must fail legibly | P0 |
| Account deletion, once built | P0 |
| Sign out, then sign in as someone else on the same device | P1 |
| Release build, not just dev — Metro inlining differs | P0 |

---

## 6. App Store review notes

Reviewers reject what they do not understand. Give them this:

> Betta is a private social app for friendly bets between people who
> already know each other. It does **not** handle money in any form: there are
> no payments, no wallets, no in-app currency and nothing purchasable. When a
> bet is resolved the app records who owes whom, and users settle up between
> themselves outside the app, in cash. No funds ever pass through Betta or
> any payment processor.
>
> There is no public or global discovery — bets exist only inside private groups
> the user has been invited to, and users are found by username prefix search,
> which returns at most ten results and no contact details.
>
> Moderation: comments and bets can be reported by pressing and holding them,
> and users can be blocked from the same sheet. Objectionable content is
> filtered on submission, the terms carry a no-tolerance policy agreed to at
> sign-up, and reports are acted on within 24 hours.
>
> Demo account: appreview@betta.local / AppReview-2026!
> It is pre-seeded with a group of five, an open bet with a side still free to
> join, a three-option bet, a locked bet, a resolved bet with its ledger, a
> private bet, a one-on-one duel, and a comment thread — so the whole flow is
> visible without needing a second device.

**Provide a working demo account (P0).** An app whose content only exists inside
private groups is otherwise an empty screen to a reviewer, and "we couldn't
evaluate it" is a rejection.

**It exists and it works.** `appreview@betta.local` is confirmed, has a
password, is age-verified, carries a terms version, and **signed in on
2026-12-25 at 09:45 UTC** — so the credentials in
`app_store_product/04-app-review/review-notes.md` are the credentials that
work. Four friend accounts sit alongside it. The reviewer sees two groups and
six bets: three open (one with a side still free), one locked, two resolved.

### Making the demo account

`supabase/seed/review_account.sql`, pasted into the Supabase SQL editor of the
project the submitted build points at. It creates the reviewer plus four
friends, one group, one duel, five bets and a thread, and it is idempotent.

It is exercised by `supabase/test/run.sh` — section 37 of the policy checks
asserts that the reviewer sees both groups and all five bets, that the
three-option bet really has three options, that there is a side left to join,
that each group nets to zero, that the winning side nets to exactly the pot,
that somebody else's comment exists to press and hold, and that a stranger sees
none of it. A seed that half-applies is worse than none, because it looks like
it worked and the reviewer finds the hole.

The ledger amounts in it came out of `computeBetPayouts`, the canonical module
(CLAUDE.md §5), and are pasted as literals rather than recomputed. Do not edit
them by hand; change the bet in the app and let the RPC write the rows.

**What it deliberately does not seed: photos and video.** `bet_media` rows
point at objects in a private bucket, and a row without its object renders as a
broken image — worse than no media. Add one from a device before you submit,
which is also the only way to check the picker's permission prompt.

**Post a new bet with a photo; the seeded ones cannot take one.** Attachments are
picked on the new-bet screen and nowhere else, there is no editing a bet
afterwards, and the three open bets belong to other accounts. As the reviewer:
the group → new bet → add a photo → post.

**Still not done, and measured rather than assumed.** On 2026-12-25 every one of
the reviewer's six bets had **zero attachments and zero proof**. The 10
`bet_media` rows on the project belong to other accounts, so they do nothing for
a reviewer. That means media, the proof gallery and the double-tap-to-like hero
are all invisible on the account Apple will actually use — while the screenshots
promise them. One new bet with a photo fixes the first and the last; a proof
photo on a resolved bet the reviewer was in covers the gallery.

---

## 7. What must not ship

| Item | Where | Risk | Pri |
| --- | --- | --- | --- |
| **Demo mode** | `src/lib/demo.ts`, `src/components/demo-entry.tsx` | **Has reached a deployable build before.** Metro inlines and *caches* `EXPO_PUBLIC_*`, so an export after a demo export inherits `"1"` and ships the "Skip sign-in" button — with the variable name nowhere in the output | **P0** |
| Placeholder Supabase project | `.env` | Pointing release at `demo.supabase.co` | P0 |
| `.env` committed | gitignored ✅ | — | ✅ |
| Seed data | `supabase/seed/test_members.sql` | Only applied by the test harness; never run it against production | P0 |
| Debug UI | `DemoBadge` | Gated by `DEMO_AVAILABLE` | ✅ |
| Service-role key | not present ✅ | Would bypass all RLS | ✅ |

### The only honest demo-mode check

Grepping the bundle for `EXPO_PUBLIC_ENABLE_DEMO` **finds nothing even when the
flag is on**, because Metro folds in the value, not the name. Grepping for the
button text always finds it, because the component is imported either way.

**Load the built app and look for "Skip sign-in".** That is the check.
`build:web` passes `--clear` for this reason; any deploy path must too.

**Done once, on the wrong artifact.** The deployed web build was loaded in a
real browser on 2026-12-25 and renders "Continue with Google", the email form
and **no demo button**. That is the same Metro pipeline and the same `--clear`,
so it is good evidence the flag is not leaking — and it is *not* the binary you
submit. Grepping that bundle for the button text finds it, as predicted, which
is the whole reason this paragraph exists.

**Repeat the look on the TestFlight build before you submit.**

---

## 8. What is actually left

Rewritten on 2026-12-25 against the verified state. The old four-phase list is
gone because most of it was struck through: what remains is short enough to be
one list, in the order it unblocks the next thing.

### Before you submit

0. **Close the Apple token gap** (§0, item 2). It is code plus a key from the
   developer account.
1. **Custom SMTP.** Supabase → Authentication → Emails, with a Resend or
   SendGrid account in your name. Needed before real users, who cannot reset a
   password without it; not needed to build or to pass review.
2. **Check the Supabase redirect allow-list** holds `betta://` and
   `https://betta.weinsteinben2.workers.dev/**`. Dashboard-only — there is no
   API or SQL path to read it, so it cannot be verified from the repository.

### Build and test

3. `eas build --platform ios --profile production`. Expect 20–30 minutes.
   Signing: let EAS create the certificate and profile.
4. `eas submit --platform ios --latest`, then wait for processing.
5. **Install from TestFlight and look for "Skip sign-in"** (§7). The only honest
   check, and the web build does not substitute for it.
6. **Sign in as `appreview@betta.local` on the device and post a new bet with a
   photo** (§6). Fixes the reviewer's media blind spot and exercises the
   picker's permission prompt in the same minute.
7. **Work the device matrix** in §5 on real hardware: iPhone SE and a Pro, light
   and dark, Airplane Mode, media permissions granted and denied, notifications
   granted and denied, and password reset end to end on a real address — which
   is item 1 again, from the other end.
8. **Open the invite link on a phone without the app installed.** Today an
   `https://` link opens the web build; Universal Links are deliberately a
   post-approval item (§P2), so what you are checking is that it lands
   somewhere coherent rather than nowhere.

### App Store Connect

Nothing here is engineering. Every answer is already drafted.

9. App record with bundle id `app.betta.mobile`, and **category Social
   Networking — never Casino**.
10. Icon, from `app_store_product/02-app-icon/`.
11. Screenshots, in the order `01-screenshots/HOW-TO-UPLOAD.md` gives: lead with
    `01b-feed-alt.png`, then `05-settle-up.png`. **Do not lead with the odds bar
    and a large ₪ figure** — out of context it is the most gambling-looking
    screen you have.
12. Name, subtitle, description, keywords, promotional text — §3.1, or
    `03-listing-copy/listing.md`. Character counts are already checked.
13. **Privacy Policy and Support URLs — the extensionless form** (§0).
14. Privacy nutrition labels — the answer sheet in §2.5, screen by screen.
15. Age rating questionnaire — the answer sheet in §2.8.
16. **Set the rating to 16+**, matching the terms. 12+ and 17+ no longer exist.
    See §2.8.
17. App Review Information: the review notes in §6, and the demo credentials —
    which were verified working on 2026-12-25. **If it is after mid-February
    2027, re-run `review_account.sql` first**: the open bets close from
    2027-02-23, and a closed bet is one the reviewer cannot join.
18. Set release to **Manually release this version**, then submit.

### The one that is not a task

19. **Somebody reads `reports` within 24 hours.** The table has 0 rows, so the
    mechanism is untested and the promise is already made: the terms commit you
    to it on every account that has agreed to them. This is a habit, not a
    deployment, and it is the only item on this page that cannot be finished.

### If you are rejected under guideline 5.3

**Reply, do not redesign.** The argument is written in §2.1 and in
`04-app-review/review-notes.md`, the app genuinely does not touch money, and the
settle-up screen says so in the app's own words. A rewrite in a panic is how a
two-day appeal becomes a two-week one.

### After approval (P2)

20. Universal Links — `apple-app-site-association` plus the associated-domains
    entitlement — so invite links open the app rather than the web build.
21. **Keep the legal pages deployed.** Apple re-checks the privacy policy URL
    for as long as the app is listed, and those pages come out of the web build
    (§0b). Retiring the app half of that deployment is fine; letting the pages
    go dark is grounds for removal.
22. Overpayment handling (CLAUDE.md §7.3).
23. Crash reporting — and revisit the nutrition labels when you add it, because
    right now the privacy story is the cleanest it will ever be.
24. `my_stats.bets_settled` counting ledger rows, so zero-winner bets go
    uncounted. A decision, not a bug.

---

## 9. What this pass could not reach

Recorded so the next reader does not mistake an unchecked thing for a checked
one. None of these is a repository problem.

| | Why not |
| --- | --- |
| **Custom SMTP** | A Supabase dashboard setting with no API or SQL surface. Nothing in the repo or the database reveals it either way |
| **Supabase redirect allow-list** | Same |
| **App Store Connect state** | No credentials here, and no reason for there to be |
| **Whether an iOS build exists** | EAS is not authenticated in this environment |
| **The iOS binary's demo button** | Needs TestFlight on a device. The web build was checked instead, and said so |
| **Real hardware, in every sense** | Media picker, camera, push and haptics do not work properly in the simulator, and the simulator is not here either |
| **`supabase/test/run.sh`** | Needs a local PostgreSQL 16. CI runs it on every pull request; last run on `main` was green |
