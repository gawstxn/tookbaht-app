# Newfeat PR 2: Rebrand, Tabs, Shortcuts, Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Tookbaht as Newfeat 2.0.0, with a new name, logo and purple accent (lime selectable), new tabs (หน้าหลัก · ฟีเจอร์ · + · ปฏิทิน · ฉัน), user-chosen shortcuts on Home, a money calendar, and one Discord channel.

**Architecture:**

- One feature registry, `lib/features.ts`, drives the Features tab, the shortcut grid and the shortcut editor.
- The calendar is a pure function, `lib/moneyCalendar.ts`, built on the existing schedule helpers.
- The accent works like the theme:
  - a `data-accent` attribute on `<html>`
  - set by a boot script before first paint
  - stored per device in localStorage
- Tokens are renamed from `lime*` to `accent*`, plus `accent-on-hero` for accent colour on the dark cards.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4 tokens, Zustand, i18next, Supabase, Vitest + PGlite, Playwright (checks only).

**Spec:** `docs/superpowers/specs/2026-12-05-newfeat-2-design.md` (ส่วนที่ 2–5). Screen designs: the "Newfeat · แท็บใหม่" canvas (local copy `/tmp/claude-0/s/530502001192/scratchpad/nf/project/*.dc.html`). The canvas purple `#6242E3` is superseded by `#6940ED`.

## Global Constraints

- Builds on PR 1 (same branch `claude/eager-curie-sbo2zg`, commits after `1489f9c`). Conventional Commits.
- Version `2.0.0` via `npm version 2.0.0 --no-git-tag-version` (Task 9 only).
- Name "Newfeat" in both languages. Keep:
  - the `tookbaht-` localStorage keys
  - `dev@tookbaht.local`
  - the domain `tookbaht.gawstxn.dev`
  - every URL of an existing page
- Accent: purple `#6940ED` is the default. Lime `#D4F06A` is the alternative. Hex values only in `app/globals.css` (swatches included). Components use tokens.
- Every string goes in both `th.ts` and `en.ts`. No emoji. No native pickers or dialogs. Every change shows a toast. Bottom sheets for choices.
- Tab roots become `/`, `/features`, `/calendar`, `/profile`. `/transactions` and `/subscriptions` become pushed screens with `useGoBack`.
- Shortcuts are stored in `profiles.settings.shortcuts` as an array of feature ids:
  - at most 8
  - unknown ids dropped
  - unset means the default list
- Migration name for the shortcuts check: `20261205000002_settings_shortcuts.sql`.
- Legal: update both languages, bump `TERMS_VERSION` to `"r5"`, and set `TERMS_UPDATED` from `TZ=Asia/Bangkok date +%F`.
- Verify with `npm run format`, `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`. Check the UI at 414×896 in light and dark, in purple and lime, in Thai and English at 390px, and check transitions at 10× slow.

## Review Focus

1. **Accent flash and contrast.** A lime user must see no purple flash on launch: the boot script sets `data-accent` before paint. Every accent token pair (accent/on-accent, accent-ink/accent-tint, accent-on-hero/hero) must pass 4.5:1 in all four combinations. Owned by Task 1 (a unit test parses `globals.css`).
2. **Bad shortcut data.** A `settings.shortcuts` value that has duplicates, unknown ids, more than 8 entries, or isn't an array must still give a valid grid. An empty array is a real choice ("no shortcuts") and is kept, not reset to defaults. Owned by Task 4.
3. **Calendar month edges.** These must be right: a 31st-day subscription in a 30-day month, February, a month entirely in the past (no events) or in the future (no spending), installments that end mid-month, paused schedules, and card due days past the month's length. Owned by Task 6.
4. **Thai label length.** Shortcut short names must ellipsise and never wrap. Feature descriptions must stay on one line at 390px in Thai. Owned by Tasks 5 and 7 (UI check).
5. **Back from former tab screens.** `/transactions` and `/subscriptions` opened from Features or a shortcut must slide in and slide back. Old links from pushes or the notification centre must still open them. Owned by Task 5 (10× slow check).

---

### Task 1: Accent tokens and per-device accent switch

**Files:**

- Modify: `app/globals.css` (tokens), `app/layout.tsx:61` (boot script), every file using `lime` (21 files, from `grep -rln "lime" app components lib`)
- Create: `lib/accent.ts`
- Test: `tests/unit/accent.test.ts`, `tests/unit/contrast.test.ts`

**Interfaces:**

- Produces:
  - `type Accent = "purple" | "lime"`
  - `ACCENT_STORAGE_KEY = "tookbaht-accent"`
  - `accentPref(): Accent` (anything stored other than `"lime"` means purple)
  - `setAccentPref(a: Accent): void` (stores the value and sets `document.documentElement.dataset.accent`)
  - `ACCENT_BOOT_SCRIPT: string`
- Produces these tokens, the colour roles every later task uses:
  - `accent`, `on-accent`, `accent-tint`, `accent-ink`, `accent-on-hero`
  - `swatch-purple`, `swatch-lime` (fixed colours, unaffected by the theme)
- Token values. Tune each until the contrast test passes, keeping the hue:

| token          | purple light | purple dark | lime light | lime dark |
| -------------- | ------------ | ----------- | ---------- | --------- |
| accent         | #6940ED      | #7B57F5     | #D4F06A    | #D4F06A   |
| on-accent      | #FFFFFF      | #FFFFFF     | #1C1E1B    | #1C1E1B   |
| accent-tint    | #ECE6FD      | #2A2348     | #E9F3C7    | #2C3614   |
| accent-ink     | #5130C8      | #B9A8FF     | #4D6B12    | #C9E36A   |
| accent-on-hero | #B9A8FF      | #B9A8FF     | #D4F06A    | #D4F06A   |

- Purple is the `@theme` default.
- Lime overrides live under `:root[data-accent="lime"]`.
- The dark values live under `:root[data-theme="dark"]` and `:root[data-theme="dark"][data-accent="lime"]`.

- [ ] **Step 1: Write the failing tests.**
  - `accent.test.ts`:
    - `accentPref()` returns `"purple"` for empty storage, `"lime"` for `"lime"`, and `"purple"` for `"garbage"`
    - `setAccentPref("lime")` sets `document.documentElement.dataset.accent === "lime"` and stores `"lime"`
    - running `ACCENT_BOOT_SCRIPT` through `new Function` with `"lime"` stored sets the attribute
  - `contrast.test.ts`:
    - reads `app/globals.css`
    - resolves each token for the 4 combinations: `@theme` defaults, then the dark block, the lime block and the dark+lime block, in cascade order
    - asserts WCAG ratio ≥ 4.5 for `accent`/`on-accent`, `accent-ink`/`accent-tint` and `accent-on-hero`/`hero`, plus ≥ 3 for `accent` on `paper` (UI graphics)
- [ ] **Step 2: Run** `npx vitest run tests/unit/accent.test.ts tests/unit/contrast.test.ts`. Expected: FAIL (no module, no tokens).
- [ ] **Step 3: Implement.**
  - Write `lib/accent.ts` mirroring `lib/theme.ts`.
  - Add the boot script to the inline script in `app/layout.tsx`.
  - Set the tokens and drop the old `--color-lime*` and `--color-on-lime` tokens.
  - Rename every use. Decide by the surface the colour sits on:
    - On `hero`, `ink-2` or other dark cards (`text-lime` on the home hero, bars and icons inside `HeroCard`/`GoalTile`, `MeterHead` on `/goals` if it's inside a hero, the toast): use `accent-on-hero`.
    - Elsewhere: `bg-lime` becomes `bg-accent`, `text-on-lime` becomes `text-on-accent`, `lime-tint` becomes `accent-tint`, `lime-ink` becomes `accent-ink`, and `var(--color-lime)` becomes `var(--color-accent)`.
  - `SEG_COLORS` in `app/subscriptions/page.tsx` keeps its first entry as `var(--color-accent)`.
- [ ] **Step 4: Run** the two tests. Expected: PASS. Then run `grep -rn "lime" app components lib`. Expected: no hits except the `"lime"` accent value in `lib/accent.ts` and the locale/settings code.
- [ ] **Step 5: Commit** `feat: accent colour tokens, purple by default with lime per device`

### Task 2: Name, logo, icons, splash, OG image, backup name

**Files:**

- Copy from `/tmp/claude-0/s/530502001192/scratchpad/newfeat-assets/`:
  - `apple-touch-icon-180.png` → `public/icons/apple-touch-icon.png`
  - `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` → `public/icons/`
  - `favicon.ico` → `app/favicon.ico`
  - `favicon.svg` → `app/icon.svg`
  - `logo.svg` → `public/logo.svg`
- Regenerate: all 12 `public/splash/splash-*.png`
  - same sizes as now
  - background = paper `#F3F0E8`
  - the dark icon centred, at the same size and corner radius ratio as the current splash
  - use a short Python/PIL script in the scratchpad
  - `lib/splash.json` is unchanged unless a size changes
- Regenerate: `app/opengraph-image.png` from `scripts/og-image.html`. Swap the ฿ tile for `public/logo.svg`, set the name to "Newfeat", and use the new tagline. Edit the HTML, then screenshot it at 1200×630.
- Modify:
  - `app/manifest.ts`, `app/layout.tsx` (title, applicationName, siteName, OG title, appleWebApp title)
  - `app/opengraph-image.alt.txt`
  - `app/terms/page.tsx`, `app/privacy/page.tsx` (metadata titles)
  - `app/login/page.tsx`: the ฿ tile becomes `<img src="/logo.svg">` at an explicit 52×52 size (iOS sizing rule) and the name becomes Newfeat
  - `app/profile/page.tsx`: CSV name `newfeat-…csv`, footer `Newfeat v…`
  - `components/PayMeSheet.tsx:74`: `newfeat-promptpay.png`
  - `lib/appLock.ts:126`: `rp.name`
  - `public/sw.js:6`: `newfeat-static-${VERSION}`
  - `lib/backup.ts`: write `app: "newfeat"`; accept `"tookbaht"` and `"newfeat"`; `backupFileName` returns `newfeat-backup-YYYY-MM-DD.json`
  - locales: every "Tookbaht"; `brand.tagline` becomes "ของที่ใช้บ่อย รวมไว้ในที่เดียว" / "What you use most, in one place"
  - `package.json` `name`: `newfeat` (via `npm pkg set name=newfeat`; keep the lockfile in sync)
  - README title, intro and logo; AGENTS.md title
- Test: `tests/unit/backup.test.ts`

**Interfaces:**

- Produces: `BACKUP_APPS = ["newfeat", "tookbaht"]`. `makeBackup` writes `"newfeat"`.

- [ ] **Step 1: Write the failing tests** in `backup.test.ts`:
  - `makeBackup(...).app === "newfeat"`
  - `parseBackup` of a file with `app: "tookbaht"` succeeds
  - `backupFileName(new Date("2026-09-25T10:00:00Z")) === "newfeat-backup-2026-09-25.json"` (update the old expectation)
  - a file with `app: "other"` fails with `"format"`
- [ ] **Step 2: Run** `npx vitest run tests/unit/backup.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** everything under Files.
- [ ] **Step 4: Run** the backup tests (expected: PASS), then `grep -rn -i "tookbaht" app components lib public scripts README.md | grep -v "tookbaht-\|tookbaht.local\|tookbaht.gawstxn"`. Expected: no hits.
- [ ] **Step 5: Look at the pictures.** Read a splash PNG, the OG PNG and the login screen screenshot.
- [ ] **Step 6: Commit** `feat: rename to Newfeat with the new logo, icons and splash`

### Task 3: Discord in one channel

**Files:**

- Modify: `lib/discord.ts`, `.env.example`, README (Discord section)
- Test: `tests/unit/health.test.ts`

**Interfaces:**

- Produces:
  - `webhookUrl(channel)` and `webhookSet(channel)` read `DISCORD_WEBHOOK_URL` first, then fall back to that channel's old variable. The spec says the new variable wins and the old ones keep rooms separate only while the new one is unset.
  - `discordMessage(channel: DiscordChannel, embeds)` sets the username by channel: `"Newfeat · ฟีดแบค"` / `"Newfeat · แจ้งเตือน"` / `"Newfeat · Error"`.
  - The feedback colour is `0x6940ed`.

- [ ] **Step 1: Write the failing tests:**
  - `it("uses the one shared webhook for every channel, falling back to the old ones")`:
    - stub `DISCORD_WEBHOOK_URL`, then assert all three channels return it
    - unset it, set only the alerts variable, and assert alerts returns its own URL while feedback returns null
    - set both the new and the old feedback variable, and assert the new one wins
  - `it("names the sender by channel")`: `discordMessage("alerts", []).username === "Newfeat · แจ้งเตือน"`
  - the feedback embed `color === 0x6940ed`
- [ ] **Step 2: Run** `npx vitest run tests/unit/health.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Update the callers of `discordMessage`. The admin health check already calls `webhookSet`/`pingWebhook` per channel, so it checks the URL that will actually be used.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat: post all Discord messages to one channel`

### Task 4: Feature registry and shortcut settings

**Files:**

- Create: `lib/features.ts`, `supabase/migrations/20261205000002_settings_shortcuts.sql`
- Modify: `lib/types.ts` (`Settings.shortcuts?: string[]`), `components/ui/Icon.tsx` (add `grid` and `trend`), locales (`features.*`)
- Test: `tests/unit/features.test.ts`, `tests/db/settings.test.ts`

**Interfaces:**

- Produces:
  - `type FeatureId = "tx" | "acc" | "cats" | "subs" | "cash" | "check" | "goals" | "stats" | "year" | "tax" | "ious" | "trip"`
  - `type FeatureGroup = "daily" | "monthly" | "plan" | "friends"`
  - `interface Feature { id: FeatureId; group: FeatureGroup; route: string; icon: IconName; tone: "ink" | "income" | "expense" | "transfer" | "warn" }`
- Produces `FEATURES: Feature[]`, in spec order with these routes:
  - tx `/transactions`, acc `/accounts`, cats `/categories`
  - subs `/subscriptions`, cash `/cashflow`, check `/accounts/check`
  - goals `/goals`, stats `/insights`, year `/insights/year`, tax `/tax`
  - ious `/ious`, trip `/tags`
- Icons: tx list, acc card, cats tag, subs repeat, cash trend, check check, goals target, stats chart, year calendar, tax percent, ious users, trip briefcase.
- Tones follow the canvas:
  - ink: tx, cats, year
  - transfer: acc, stats
  - expense: subs
  - income: cash, check, ious
  - warn: goals, tax
  - trip: the canvas colour
- Produces:
  - `DEFAULT_SHORTCUTS: FeatureId[] = ["tx", "acc", "subs", "goals", "stats", "cash", "ious", "trip"]`
  - `MAX_SHORTCUTS = 8`
  - `shortcutIds(saved: unknown): FeatureId[]`
  - `toggleShortcut(ids: FeatureId[], id: FeatureId): FeatureId[]` (removes if present; appends if below 8; otherwise unchanged)
  - `searchFeatures(query: string, text: (f: Feature) => string): Feature[]` (case-insensitive substring over the name plus description; an empty query returns all)
  - `FEATURE_TONE: Record<Feature["tone"], { fg: string; bg: string }>` (CSS vars, used by later tasks)
- Locale keys: `features.title`, `features.search`, `features.none`, `features.group.<g>`, and `features.<id>.name|short|desc`.
  - Thai short names: รายการ, บัญชี, หมวดหมู่, รายเดือน, เงินพอจ่าย, ตรวจยอด, งบ, สถิติ, สรุปปี, ภาษี, ยืม-คืน, หารทริป.
  - Full names and descriptions come from the canvas `Features.dc.html`.

- [ ] **Step 1: Write the failing tests.**
  - `features.test.ts`:
    - `shortcutIds(undefined)` equals `DEFAULT_SHORTCUTS`
    - `shortcutIds([])` equals `[]`
    - `shortcutIds(["tax", "nope", "tax", "tx"])` equals `["tax", "tx"]`
    - `shortcutIds("x")` equals `DEFAULT_SHORTCUTS`
    - `shortcutIds([...12 ids])` has length 8
    - `toggleShortcut(DEFAULT_SHORTCUTS, "tax")` is unchanged (full)
    - `toggleShortcut(["tx"], "tx")` equals `[]`
    - `searchFeatures("ภาษ", name)` returns `[tax]`
    - every `FEATURES` id has `name`, `short` and `desc` in both locales
  - DB:
    - `update profiles set settings = jsonb_set(settings, '{shortcuts}', '["a","b","c","d","e","f","g","h","i"]')` rejects with `/shortcuts/`
    - 8 entries is accepted
    - a non-array `shortcuts` is rejected
- [ ] **Step 2: Run** `npx vitest run tests/unit/features.test.ts tests/db/settings.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The migration adds:

  ```sql
  alter table public.profiles add constraint profiles_settings_shortcuts check (
    not settings ? 'shortcuts'
    or (jsonb_typeof(settings->'shortcuts') = 'array' and jsonb_array_length(settings->'shortcuts') <= 8)
  );
  ```

  Add a comment explaining why.

- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: feature registry and shortcut settings`

### Task 5: New tabs, Features page, former tab screens become pushed

**Files:**

- Create: `app/features/page.tsx`
- Modify:
  - `components/app.tsx:17-22` (`TABS`)
  - `components/AppShell.tsx:25` (`TAB_ROOTS = ["/", "/features", "/calendar", "/profile"]`)
  - `app/transactions/page.tsx`, `app/subscriptions/page.tsx`: `TabScreen`/`TabHeader` become `PushScreen`/`PushHeader` with `useGoBack("/features")`; keep any header actions as `PushHeader` actions
  - locales: `nav.features`, `nav.calendar`, `nav.me`; drop `nav.transactions` and `nav.monthly` if they become unused
- Test: none new beyond the UI check (pure layout). `features.test.ts` already covers search.

**Interfaces:**

- Consumes: `FEATURES`, `FEATURE_TONE` and `searchFeatures` from Task 4.
- Produces: `TABS` = home `/` (home icon), features `/features` (grid icon), calendar `/calendar` (calendar icon), me `/profile` (user icon).

- [ ] **Step 1: Build `/features` from `Features.dc.html`.**
  - A search field (plain text input).
  - The 4 groups as `ListCard`s.
  - Each row: a 40px round icon in its tone tint, the name, a one-line description that ellipsises, and a chevron. Each row is a `Link` to the route.
  - An empty state of `features.none`.
  - Wrapped in `TabScreen` with `TabHeader`.
- [ ] **Step 2: Update the tabs and the pushed screens.** `/calendar` doesn't exist until Task 6. Add a placeholder page in this task that Task 6 replaces, so the tab never 404s mid-branch.
- [ ] **Step 3: Run** `npx tsc --noEmit && npm run lint`. Expected: clean.
- [ ] **Step 4: Commit** `feat: Features tab, new tab bar, transactions and subscriptions as pushed screens`

### Task 6: Money calendar

**Files:**

- Create: `lib/moneyCalendar.ts`, `app/calendar/page.tsx` (replaces the placeholder)
- Test: `tests/unit/moneyCalendar.test.ts`

**Interfaces:**

- Consumes: `dueDatesUntil` (lib/format), `summarize` and `accountDue` (lib/selectors), the subscription `thb` converter the way `cashFlow` takes it.
- Produces:

  ```ts
  export interface CalendarEvent {
    date: ISODate
    kind: "bill" | "income" | "card"
    label: string
    /** Baht, positive; null when unknown (a card due date beyond the next one). */
    amount: number | null
    subscriptionId: string | null
    accountId: string | null
    /** Bills of changing amount: the amount is an estimate. */
    estimate: boolean
    /** Installment n of `of`. */
    n?: number
    of?: number
  }
  export interface CalendarDay {
    date: ISODate
    spent: number
    events: CalendarEvent[]
  }
  export interface CalendarMonth {
    days: CalendarDay[]
    spent: number
    upcoming: number
  }
  export function moneyCalendar(
    month: string /* YYYY-MM */,
    input: {
      txs: Transaction[]
      subs: Subscription[]
      accounts: Account[]
      today: ISODate
      thb?: (s: Subscription) => number
    },
  ): CalendarMonth
  ```

- Rules. The month is the calendar month, not the pay cycle.
  - **`spent`:** for each day on or before today, the day's `summarize(...).expense`. The month's `spent` is their sum.
  - **Events** appear only for dates after today, within the month:
    - Each non-paused schedule's due dates, with installments stopping after the last one. `entryType` "out" is a bill and "in" is income. Transfers are left out.
    - Each credit card with `dueDay`: its due day in the month (clamped to the month length) if after today. The amount is `accountDue(...).owed` when that due date equals the date, else null. A card with owed ≤ 0 is left out.
  - **`upcoming`:** the sum of bill amounts (not income or cards).
- [ ] **Step 1: Write the failing tests.** Each uses fixed dates.
  - `it("totals spending per day up to today and nothing after")`
  - `it("puts each schedule's future charges on their days, income apart from bills")`
  - `it("a 31st-day monthly bill lands on the 30th in a 30-day month and on 28/29 Feb")`
  - `it("stops an installment plan after its last charge and numbers them")`
  - `it("leaves out paused schedules and transfers")`
  - `it("marks the next card due day with what is owed, clamped to the month")`
  - `it("a past month has spending and no events; a future month has events and no spending")`
  - `it("sums upcoming bills only")`
- [ ] **Step 2: Run** `npx vitest run tests/unit/moneyCalendar.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3: Implement `moneyCalendar`.**
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Build `/calendar` from `Calendar.dc.html`.**
  - Month title with prev/next chevron buttons. The state is local, starting at the current month.
  - Two summary cards: `calendar.spent` and `calendar.upcoming`.
  - A 7-column grid with weekday initials in the locale. Each cell shows the day number and either spent (past and today, in `text-expense`) or up to 3 dots (bill `--color-expense`, income `--color-income`, card `--color-transfer`).
  - Today has a `bg-chip` background. The selected day has a `bg-ink text-on-ink` background, so dots and amount switch to `on-ink`.
  - A legend.
  - The list for the selected day:
    - Past or today: that day's transactions as `TxRow`, which opens `TxDetailSheet`.
    - Future: events as rows (mono/icon, label, meta, amount; `≈` for estimates). Subscription rows link to `/subscriptions/[id]`; card rows link to `/accounts/[id]`.
    - An empty state.
  - `useMemo` over the store data.
  - `SpendCalendar` on `/insights` stays. It's a per-pay-cycle heat map, which the calendar doesn't replace.
- [ ] **Step 6: Commit** `feat: money calendar tab`

### Task 7: Home with hero, shortcuts and the shortcut editor

**Files:**

- Modify: `app/page.tsx`
- Create: `components/Shortcuts.tsx` (grid plus editor sheet)
- Locales: `home.greeting.morning|afternoon|evening`, `home.left`, `home.spentOf`, `home.leftToday`, `shortcuts.title|edit|add|editTitle|count|reset|done|saved|resetDone|full`

**Interfaces:**

- Consumes: `FEATURES`, `FEATURE_TONE`, `DEFAULT_SHORTCUTS`, `MAX_SHORTCUTS`, `shortcutIds` and `toggleShortcut` (Task 4); `setSettings`; `dailyAllowance`, `summarize` and `budgetBanner` (existing).

- [ ] **Step 1: Build the page in this order (from `Main.dc.html`).**
  1. **Header:** the date (weekday, day, month in the locale), a greeting by hour (before 12 / before 17 / after), and `NotificationBell`. The `MonthSwitcher` is removed. Home always shows the current pay period.
  2. **`HeroCard`:**
     - "เหลือเดือนนี้ · <month>" with the eye button (keep the existing hide-amounts behaviour and toast)
     - the large net amount
     - the bar "ใช้ไป X จากงบ Y · %", only when `expenseBudget` is set
     - two cells: รายรับ (`+income`, `accent-on-hero`) and ใช้ได้อีกวันนี้ (`allowance.left`, shown only when there is an allowance)
     - the whole card links to `/goals`
  3. **Shortcuts:**
     - a section header with an แก้ไข button
     - a 4-column grid of `aspect-square rounded-2xl border border-line bg-card` (16px radius) cards
     - each card: a 26px icon in its tone colour and the short name in one line with `truncate` (padding 0 6px, 12px)
     - empty slots, up to 8, are dashed cards with + that open the editor
  4. **Conditional cards:** in the same order and conditions as now (`BudgetBannerCard` only when `banner.tone !== "ok"`, `CashFlowAlert`, `BillsDue`, `LeftoverCard`, `MonthCheckCard`).
  5. **ใกล้ตัดเงิน:** keep the existing 3 cards. `SectionHeader` links to `/calendar` with the label `overview.seeCalendar`.
  6. **Removed:** the allowance card, both IOU cards and recent transactions. `WhatsNew` stays.
- [ ] **Step 2: Build the editor sheet.**
  - Groups as in Features. Each row: round icon, full name, and a radio-style check on the right.
  - A `shortcuts.count` counter ("เลือกแล้ว {{n}}/8"). At 8, unselected rows get `opacity-40` and `aria-disabled`.
  - Toggling calls `setSettings({ shortcuts })` and shows a toast (`shortcuts.saved`).
  - "คืนค่าเริ่มต้น" sets `DEFAULT_SHORTCUTS`, with a toast and an undo that restores the previous list.
  - "เสร็จ" closes the sheet.
- [ ] **Step 3: Run** `npx tsc --noEmit && npm run lint && npm test`. Expected: clean.
- [ ] **Step 4: Commit** `feat: Home with shortcuts you pick`

### Task 8: Me tab and accent picker

**Files:**

- Modify: `app/profile/page.tsx`, `app/settings/page.tsx`, `components/settingsUi.tsx` (`ChoiceSheet` option `swatch?: string`), locales (`accent.*`, `me.*`)

**Interfaces:**

- Consumes: `accentPref`/`setAccentPref` (Task 1), `themePref`/`setThemePref`, `LockSettings`, `PushToggle`.
- Produces: `ChoiceSheet` options `{ value, label, swatch?: string }`. With a swatch, the row shows a 22px circle filled with that CSS colour before the label. An optional `note` prop renders under the list.

- [ ] **Step 1: Restructure Me** (from `Me.dc.html`). The tab title is `nav.me` ("ฉัน").
  - The profile card stays.
  - **`InstallPrompt` row:** stays.
  - **หน้าตา group:**
    - ธีม (moved from settings, same `ChoiceSheet`)
    - สีหลัก: `ChoiceSheet` with swatches `var(--color-swatch-purple)` and `var(--color-swatch-lime)`, labels "ม่วง (ค่าเริ่มต้น)" / "เขียวแบบเดิม", and the note "ไอคอนบนหน้าจอหลักไม่เปลี่ยนตามสีนี้". Picking shows a toast `accent.saved`.
  - **บัญชีและแอป group:**
    - ตั้งค่า → `/settings`
    - ล็อกแอป: opens `LockSettings`, which moves here from settings
    - การแจ้งเตือน: a `Sheet` holding `PushToggle` and the monthly-summary and evening-reminder switches, which move here from settings
    - พร้อมเพย์ของฉัน (stays: a personal setting, not a feature)
    - สำรองและส่งออกข้อมูล (the existing "data" sheet)
    - แจ้งปัญหา
  - **ผู้ดูแล** (admins).
  - **บัญชี:** manage account, log out.
  - **Footer:** `Newfeat v{version} · {commit}`, plus links to terms and privacy.
  - **Rows removed from Me:** accounts, cashflow, categories, IOUs, savings goals (now in Features). The สกุลเงิน info row and its sheet move to `/settings` (display group).
- [ ] **Step 2: Slim `/settings`.** It keeps language, tab bar style, keypad maths, the สกุลเงิน row, pay cycle and storage. The theme row, lock and notifications groups move out. Update its doc comment.
- [ ] **Step 3: Run** `npx tsc --noEmit && npm run lint && npm test`. Expected: clean.
- [ ] **Step 4: Commit** `feat: Me tab with theme and accent pickers`

### Task 9: Version, what's new, legal, docs

**Files:**

- Modify: `package.json` + lockfile (`npm version 2.0.0 --no-git-tag-version`), `lib/whatsNew.ts`, locales (`whatsNew.newfeat|tabs|calendar|accent`), `components/legal/PrivacyContent.tsx`, `components/legal/TermsContent.tsx`, `lib/legal.ts`, README (features list: tabs, shortcuts, calendar, accent; Discord env), AGENTS.md (name, tab roots in the Navigation section)
- Test: `tests/unit/whatsNew.test.ts`, `tests/unit/legal.test.ts` (existing; they must pass)

- [ ] **Step 1: Add the release entry.**
  - `RELEASES` gets `{ version: "2.0.0", items: [newfeat/sparkle-ish icon, tabs grid, calendar, accent] }`.
  - Each item has copy in both locales.
  - The icons must exist in `Icon`.
- [ ] **Step 2: Update the legal text** in both languages:
  - the name Newfeat (the app is the same service, renamed)
  - shortcuts are kept in the account settings
  - the accent colour is kept on the device next to the theme
  - `TERMS_VERSION = "r5"`, `TERMS_UPDATED` = today from the clock
- [ ] **Step 3: Run** `npm test`. Expected: PASS (including the `legal.test.ts` future-date check).
- [ ] **Step 4: Commit** `feat!: Newfeat 2.0.0`

### Task 10: Verify everything

- [ ] **Step 1:** Run `npm run format && npm run lint && npm test && npx tsc --noEmit && npm run build`. Expected: all green.
- [ ] **Step 2: Grep for rule breaks in the diff since `1489f9c`:** hex colours in `app/` or `components/`; `<select`, `type="date"`, `confirm(` or `alert(`; emoji. Expected: none new.
- [ ] **Step 3: UI check** against local Supabase on a production build (as in PR 1), with a Playwright script in the scratchpad.
  - At 414×896, screenshot Home, Features (and a search with no results), Calendar (today, a past day, a future day), Me, the accent sheet, the shortcut editor (full at 8), Settings, Transactions and Subscriptions:
    - light/purple
    - dark/purple
    - light/lime
    - dark/lime
  - Do Thai and English at 390px for Home, Features and the shortcut editor.
  - Reload with lime stored and screenshot at first paint to confirm no purple.
- [ ] **Step 4: Animation check.** Set the CDP `Animation.setPlaybackRate` to 0.1. Then:
  - Screenshot mid-flight going Features → Transactions and back, and Home shortcut → Subscriptions and back. They should slide with no ghosting.
  - Check that a tab-to-tab switch is instant.
- [ ] **Step 5: Commit** fixes as `fix: …` within the branch, then push.

Needs a real iPhone, as the PR test plan will say: the new home-screen icon, the splash, and no accent flash when opening the installed app.
