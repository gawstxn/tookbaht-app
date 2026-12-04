# Newfeat PR 1: Cut Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove four features (streak, wishlist, foreign-currency entry, the month-card share image) without losing money data or breaking old backups.

**Architecture:** Each cut is removed end to end: route, components, `lib/` code, store slice, locale keys, whatsNew entries, tests. Two new migrations change the database. One drops the streak from the evening reminder and clears the dead settings keys. The other drops `wishes` and redefines the admin functions that counted it. Backup restore keeps accepting files that still have `wishes`.

**Tech Stack:** Next.js 16 App Router, React 19, Zustand, i18next, Supabase Postgres (RLS, pg_cron), Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-05-newfeat-2-design.md` (ส่วนที่ 1)

## Global Constraints

- Branch: `claude/eager-curie-sbo2zg`. Commit type `feat!:` for the PR. **No version bump in this PR** (owner-approved exception; 2.0.0 lands in PR 2).
- Migration names: `20261205000000_…` and `20261205000001_…`. Today (`TZ=Asia/Bangkok date +%F`) is 2026-12-05, which is later than the newest file `20261017000009`. After merge, run `npx supabase db push`.
- Keep: USD rate (`lib/rates.ts` `latestUsdRate`/`refreshUsdRate`, `/api/rates` without params, `lib/fx.ts`), the `transactions.orig_amount / orig_currency / fx_rate` columns, and showing an existing entry's original amount (`formatForeign`, `formatRate` in `TxDetailSheet` and the add screen when editing).
- Keep: trip split (`/tags`), IOUs, shared subs, tax, year summary, slip reader, the monthly insights page, the 20:00 reminder.
- Every string removed from one locale is removed from the other. No emoji, no hex in components, no native dialogs.
- Legal text: remove the Wishlist and Streak paragraphs from `PrivacyContent.tsx` in both languages. **Do not bump `TERMS_VERSION` here**; PR 2 bumps it once for the whole release.
- Remove whatsNew entries: `streak`, `tiers`, `tierArt`, `perfectWeek`, `wishlist`, `tripCurrency`, `monthCard` (both the `RELEASES` items and their `whatsNew.<key>` copy). An item whose release becomes empty loses its whole `RELEASES` row.
- Verify with `npm run format`, `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`.

## Review Focus

1. **Old backup with `wishes`.** Restoring a `tookbaht` backup made before this PR must succeed and simply skip wishes. Owned by Task 3.
2. **Leftover settings keys.** Profiles still hold `noSpend`, `streak`, `streakMilestone` and `tripCurrencies`, and devices keep a cached store with `wishes`. Loading must not crash, and the migration strips those keys. Owned by Tasks 1 and 3.
3. **Saved add-chip prefs containing `"currency"`.** `settings.addChips.order/hidden` may still list `"currency"`. The add screen must drop it silently (`chipOrder`/`chipHidden` filter unknown keys). Owned by Task 4.
4. **Editing an old foreign-currency entry.** An entry with `origCurrency: "JPY"` still shows its original amount and rate when opened or edited, and saving it does not erase `orig_*`. Owned by Task 4.
5. **Links to removed pages.** Old pushes and notifications point at `/streak` or `/wishlist`, and so does the PWA history. Both routes are deleted, so they hit the app's not-found page. Keep it that way, with no redirect work. Check that no in-app link still targets them (grep). Owned by Task 6.

---

### Task 1: Evening reminder without the streak (DB + push text)

**Files:**

- Create: `supabase/migrations/20261205000000_reminder_without_streak.sql`
- Modify: `lib/pushText.ts:157-186`, `app/api/cron/evening/route.ts:3,23,37`
- Test: `tests/db/logReminders.test.ts` (replace the "says where the streak stands…" case), `tests/unit/pushText.test.ts` (replace the "mentions the streak…" case)

**Interfaces:**

- Produces: `pending_log_reminders()` returns `table (user_id uuid, date date)`. It is still service-role only and keeps the same filters minus the `noSpend` clause.
- Produces: `logReminderText(lang: Lang): { title: string; body: string; url: "/add" }`. `StreakState` is deleted.

- [ ] **Step 1: Write the failing tests**
  - DB: `it("returns only who and which day, and ignores old streak settings")`. Set settings to `{"dailyReminder": true, "streak": {"n": 12, "last": <yesterday>, "left": 2}, "noSpend": [{"d": <today>, "at": <today>}]}` and assert `select * from public.pending_log_reminders()` gives exactly one row whose keys are `["date", "user_id"]`. A `noSpend` for today no longer suppresses it. (`migratedDb()` in `tests/db/setup.ts` always applies every migration, so the one-off `update` that strips old keys can't be seeded before it runs. That line is checked in review, not by a test.)
  - Unit: `logReminderText("th")` equals `{ title: "วันนี้มีอะไรจดไหม", body: "จดรายจ่ายของวันนี้ไว้ก่อนลืม", url: "/add" }`. `logReminderText("en")` equals `{ title: "Anything to log today?", body: "Log today's spending before you forget", url: "/add" }`. Neither title nor body matches `/streak|ต่อเนื่อง/`.
- [ ] **Step 2: Run** `npx vitest run tests/db/logReminders.test.ts tests/unit/pushText.test.ts`. Expected: FAIL (the extra columns are still there and the old text has no "before you forget").
- [ ] **Step 3: Write the migration.** `drop function public.pending_log_reminders();` then recreate it with `returns table (user_id uuid, date date)`, the same `security definer`, `search_path = ''`, `dailyReminder`, `deletion_requested_at`, no-entry-today and not-already-sent filters, and the same revoke/grant as `20261016000000`. Add `update public.profiles set settings = settings - 'streak' - 'noSpend' - 'streakMilestone' - 'tripCurrencies' where settings ?| array['streak','noSpend','streakMilestone','tripCurrencies'];`. Header comment: the streak was removed in Newfeat 2.0.0.
- [ ] **Step 4: Update the code.** In `lib/pushText.ts`, replace `StreakState` and `logReminderText` with the one-argument version using the exact copy from Step 1. In `route.ts`, use the row type `{ user_id: string; date: string }` and call `logReminderText(pusher.lang(r.user_id))`.
- [ ] **Step 5: Run** the two test files again. Expected: PASS.
- [ ] **Step 6: Commit** `feat!: evening reminder no longer mentions a streak`

### Task 2: Remove the streak from the app

**Files:**

- Delete: `app/streak/` (whole folder), `components/streak.tsx`, `components/TierBadge.tsx`, `lib/streak.ts`, `tests/unit/streak.test.ts`, and any tier art assets only these import (check `public/` with grep for `tier`)
- Modify: `app/page.tsx:14,72,77` (drop `StreakChip`, `StreakSync`), `app/profile/page.tsx:15,18,51,175-201` (drop the tier ring and the `/streak` link; the avatar keeps a plain ring or none, matching the surrounding hero styling), `lib/store.ts:150,1025-1029` (drop the `noSpend` action and its type), `lib/types.ts:200-207` (drop `noSpend`, `streakMilestone`, `streak`), `app/add/page.tsx:83` (comment only: `?date=` starts on a past day), locales (`streak.*`, `whatsNew.streak|tiers|tierArt|perfectWeek`, and any `notif`/`settings` keys used only by the streak), `lib/whatsNew.ts` (remove those four items)
- Test: `tests/unit/whatsNew.test.ts` (existing tests must still pass)

**Interfaces:**

- Consumes: Task 1's `logReminderText(lang)`.
- Produces: `Settings` without `noSpend` / `streakMilestone` / `streak`.

- [ ] **Step 1: Delete the files and references listed above.** Use `grep -rn "streak\|Streak\|noSpend\|TierBadge\|tier\." app components lib` until it returns only `insights.noSpend` / `insights.noSpendDay`. Those are the "no spending" chart labels and stay.
- [ ] **Step 2: Remove the locale keys** from both `th.ts` and `en.ts`, the same set in each. `npx tsc --noEmit` must pass. The en/th key-parity check, if a test has one, must pass too.
- [ ] **Step 3: Remove the Streak paragraph** in `components/legal/PrivacyContent.tsx` in both languages.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit && npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit** `feat!: remove the logging streak and tiers`

### Task 3: Remove the wishlist (DB, store, backup, admin, notifications)

**Files:**

- Create: `supabase/migrations/20261205000001_drop_wishes.sql`
- Delete: `app/wishlist/`, `lib/wishes.ts`, `tests/unit/wishes.test.ts`, `tests/db/wishes.test.ts`
- Modify: `lib/types.ts` (`Wish`), `lib/db.ts:13,83-90,184,284,326-368`, `lib/store.ts:19,42,135-141,169,190,203,354,853-935`, `lib/backup.ts:12,37,110-131`, `lib/legacyImport.ts:17,149-152,180,188`, `lib/notifications.ts:13,54,60,220-230`, `components/notifications.tsx:26,36,43,58`, `lib/admin.ts:39,62,137`, `lib/alertText.ts:70`, `app/admin/users/page.tsx:282`, `app/profile/page.tsx` (the wishlist row), locales (`wish.*`, `notif.wishReady*`, `whatsNew.wishlist`), `lib/whatsNew.ts`, `components/legal/PrivacyContent.tsx` (Wishlist paragraph, both languages)
- Test: `tests/db/admin.test.ts:80`, `tests/unit/backup.test.ts`, `tests/unit/notifications.test.ts`, `tests/unit/errorReport.test.ts` (drop `wishes` from fixtures)

**Interfaces:**

- Produces: `admin_user_detail(p_user uuid)` returns `(accounts, subscriptions, ious, savings_goals, entries, entries_day, entries_week, feedback, feedback_day, push_devices, data_bytes)`. That is the old list without `wishes`, with the same grants. `AdminUserDetail` in `lib/admin.ts` and `ROW_CAPS` lose `wishes`.
- Produces: `buildNotifications(input)` with no `wishes` field. The `"wish"` kind is removed from `NotifKind`.
- Produces: `BackupData` without `wishes`. `parseBackup(raw)` ignores any `wishes` it finds.

- [ ] **Step 1: Write the failing tests.**
  - `tests/unit/backup.test.ts`: `it("restores an old backup that still has a wishlist, skipping it")`. Take a valid backup fixture, add `wishes: [{ id: "w1", name: "x", price: 100, … }]` and also `wishes: "garbage"`. In both cases `parseBackup` succeeds, and the result has no `wishes` key (`expect("wishes" in result).toBe(false)`).
  - `tests/db/admin.test.ts`: the detail row equals the existing expectation minus `wishes`.
  - `tests/db/admin.test.ts` (or `alerts.test.ts`): `select public.collect_alerts()` runs without error after the migration.
  - `tests/db/privileges.test.ts`/`rls.test.ts`: if either lists every table, remove `wishes` from the list.
- [ ] **Step 2: Run** `npx vitest run tests/unit/backup.test.ts tests/db/admin.test.ts tests/db/alerts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write the migration.**
  - `drop function public.admin_user_detail(uuid);` then recreate it from `20261017000006:161-203` without the `wishes` count and without the `wishes` size term. Re-apply the same revoke/grant.
  - `create or replace function public.collect_alerts(...)`, copied from `20261017000008` minus the `wishes` union line.
  - Finally `drop table public.wishes;`.
  - Check `20261013000000_wishes.sql` for triggers or functions that only serve `wishes`, such as a row-cap trigger function made just for it, and drop those too.
- [ ] **Step 4: Remove the code.**
  - Delete every file and reference listed above.
  - In `lib/store.ts`, the offline cache load (line 354) must keep working with a cached object that still has `wishes`. Spread it as today and leave the extra key unread; don't add `wishes` back.
  - In `lib/backup.ts`, drop the field and its validation; `parseBackup` no longer reads `raw.wishes`.
  - In `lib/legacyImport.ts`, drop the `wishes` table from the import and replace lists.
- [ ] **Step 5: Run** `npm test && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 6: Commit** `feat!: remove the wishlist`

### Task 4: Remove foreign-currency entry (keep USD)

**Files:**

- Delete: `components/CurrencySheet.tsx`, `lib/fxRates.ts`
- Modify:
  - `app/add/page.tsx:10,26-28,90-145,184,224-227,243-255,294,381-397`: remove the currency chip, `foreign`, `dayRate`, the converted line, and `tripCurrencies`. The editing branch at 412-414, which shows an existing entry's original amount, stays.
  - `lib/addChips.ts:2`: `ADD_CHIPS = ["tag", "tax", "split", "slip"]`
  - `components/AddChipsSheet.tsx:11`
  - `app/tags/page.tsx:7,12,41-62,116-140`: remove the trip-currency row, the sheet and the foreign total
  - `lib/types.ts:187`: drop `tripCurrencies`
  - `lib/currencies.ts`: keep `FxCurrency`, `isFxCurrency`, `formatForeign`, `formatRate`, `currencySymbol`; delete `fxToBaht` and `FX_CURRENCIES` only if nothing else uses them; `isFxCurrency` keeps validating old rows in `lib/db.ts`
  - `app/api/rates/route.ts`: remove the `?currency=&date=` branch, so it always returns `{ usd }`
  - `lib/rates.ts`: delete `rateOn` if unused
  - locales: `fxEntry.*` except keys still used by `TxDetailSheet`/editing; `currency.*` only if unused; `whatsNew.tripCurrency`
  - `lib/whatsNew.ts`
- Test: `tests/unit/addChips.test.ts`, `tests/unit/currencies.test.ts`

**Interfaces:**

- Produces: `AddChip = "tag" | "tax" | "split" | "slip"`.
- Produces: `GET /api/rates` returns `{ usd: UsdRate | null }` and ignores query params.

- [ ] **Step 1: Write the failing test** in `tests/unit/addChips.test.ts`: `it("drops a saved 'currency' button")`. Assert `chipOrder({ order: ["currency", "slip", "tag"], hidden: ["currency"] })` equals `["slip", "tag", "tax", "split"]` and `chipHidden({ hidden: ["currency", "tax"] })` equals `["tax"]`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/addChips.test.ts`. Expected: FAIL ("currency" is still known).
- [ ] **Step 3: Make the changes listed under Files.** Remove fx-entry cases from `currencies.test.ts` only for functions you deleted. Keep `formatForeign`/`formatRate` tests. Keep `tests/db/tripCurrency.test.ts`, because the column still accepts old values.
- [ ] **Step 4: Check by hand.**
  - With an existing JPY entry in local Supabase (insert one via SQL), open it from the transactions list: the detail sheet shows the yen amount and rate.
  - Edit its note and save. `orig_currency` is still `JPY` in the DB.
- [ ] **Step 5: Run** `npm test && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 6: Commit** `feat!: remove logging in foreign currencies (USD subscriptions stay)`

### Task 5: Remove the month-card share image

**Files:**

- Delete: `components/MonthCardSheet.tsx`, `lib/monthCard.ts`, `tests/unit/monthCard.test.ts`
- Modify: `app/insights/page.tsx:7,~155-172` (remove the share row, the `sharing` state and the sheet; the monthly stats stay), locales (`monthCard.*`, `whatsNew.monthCard`), `lib/whatsNew.ts`

- [ ] **Step 1: Delete and edit as listed.** Afterwards `grep -rn "monthCard\|MonthCard" app components lib tests` returns nothing.
- [ ] **Step 2: Run** `npm test && npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 3: Commit** `feat!: remove the month card share image`

### Task 6: Sweep and verify

- [ ] **Step 1: Grep for leftovers.** `grep -rn "/streak\|/wishlist\|Wish\b\|wishes\|tripCurrenc\|CurrencySheet\|MonthCard\|TierBadge" app components lib public tests README.md AGENTS.md` should return nothing. The new migrations' comments and old migrations don't count. Remove the README feature bullets for the four cut features.
- [ ] **Step 2: Check the unused-copy gap.** For each removed locale namespace, `grep -rn "t(\"<ns>\.\|tr(\"<ns>\." app components lib` returns nothing. Also check `whatsNew.test.ts`: every `RELEASES` key still has copy in both locales.
- [ ] **Step 3: Run** `npm run format && npm run lint && npm test && npx tsc --noEmit && npm run build`. Expected: all green, build succeeds.
- [ ] **Step 4: UI check** against local Supabase (`npx supabase start && npx supabase migration up`, then dev login).
  - At 414×896 in light and dark, screenshot `/`, `/profile`, `/add`, `/tags`, `/insights`, and the notification centre.
  - Confirm there's no flame chip, no tier ring, no currency chip, no trip-currency row and no share row.
  - Confirm the layouts close up with no gaps.
  - Open `/streak` and `/wishlist` and confirm both show not-found.
- [ ] **Step 5: Commit** any sweep fixes as `chore: remove leftovers of cut features`, then push `claude/eager-curie-sbo2zg`.

After merge, in this order:

1. Wait until the Vercel production deploy is Ready.
2. Run `npx supabase db push`. This applies both migrations and drops `wishes` in production.

The app from before this PR reads `wishes` when it loads, so if the push runs first, the old app can't load. An installed PWA still open on the old version needs a relaunch after the push.
