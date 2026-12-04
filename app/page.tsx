"use client"

import Link from "next/link"
import { useMemo } from "react"
import { SubMono, TabScreen, TxIcon } from "@/components/app"
import { Icon } from "@/components/ui/Icon"
import { BillsDue } from "@/components/bills"
import { BudgetBannerCard } from "@/components/BudgetBanner"
import { LeftoverCard } from "@/components/LeftoverCard"
import { MonthCheckCard } from "@/components/MonthCheckCard"
import { CashFlowAlert } from "@/components/cashflow"
import { NotificationBell } from "@/components/notifications"
import { Shortcuts } from "@/components/Shortcuts"
import { WhatsNew } from "@/components/WhatsNew"
import { Bar, Empty, HeroCard, SectionHeader, TabHeader } from "@/components/ui/primitives"
import { budgetBanner, dailyAllowance, rolloverCarry, withCarry } from "@/lib/budget"
import { formatMoney } from "@/lib/fx"
import { baht, fromISO, monthNames, splitDecimals, todayISO, weekdayNames } from "@/lib/format"
import { periodOf } from "@/lib/period"
import { isService, monthTransactions, summarize, upcomingSubscriptions } from "@/lib/selectors"
import { useTranslation } from "react-i18next"
import { useStartDay, useStore } from "@/lib/store"
import { setAmountsHidden, useAmountsHidden } from "@/lib/hideAmounts"

/** Morning before noon, afternoon before five, evening after. */
const greeting = (hour: number) => (hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening")

export default function HomePage() {
  const transactions = useStore((s) => s.transactions)
  const subscriptions = useStore((s) => s.subscriptions)
  const goals = useStore((s) => s.goals)
  const startDay = useStartDay()
  const { t: tr } = useTranslation()
  const hidden = useAmountsHidden()
  const today = todayISO()
  // Home always shows the pay period today is in, whatever month other screens are looking at.
  const period = useMemo(() => periodOf(today, startDay), [today, startDay])

  const month = useMemo(() => monthTransactions(transactions, period), [transactions, period])
  const sum = useMemo(() => summarize(month), [month])
  const upcoming = useMemo(
    () =>
      upcomingSubscriptions(
        subscriptions.filter((s) => s.entryType !== "in"),
        today,
      ).slice(0, 3),
    [subscriptions, today],
  )
  const monthGoals = useMemo(
    () => withCarry(goals, rolloverCarry(goals, transactions, period)),
    [goals, transactions, period],
  )
  const banner = budgetBanner(monthGoals, month, period, today)
  const allowance = useMemo(() => dailyAllowance(goals, month, period, today), [goals, month, period, today])
  const [whole, dec] = splitDecimals(sum.net)
  const spentPct = goals.expenseBudget ? sum.expense / goals.expenseBudget : 0
  const date = fromISO(today)

  return (
    <TabScreen>
      <TabHeader
        title={tr(`home.greeting.${greeting(new Date().getHours())}`)}
        eyebrow={`${weekdayNames()[date.getDay()]} ${date.getDate()} ${monthNames()[date.getMonth()]}`}
        actions={<NotificationBell />}
      />

      <HeroCard className="relative gap-3.5">
        {/* The whole card opens the budget screen; the eye button sits above the link. */}
        <Link href="/goals" aria-label={tr("goals.title")} className="absolute inset-0 rounded-[28px]" />
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-on-ink-muted">
              {tr("home.left", { month: monthNames()[Number(period.key.slice(5)) - 1] })}
            </span>
            <button
              type="button"
              aria-pressed={hidden}
              aria-label={tr(hidden ? "overview.showAmounts" : "overview.hideAmounts")}
              onClick={() => {
                setAmountsHidden(!hidden)
                useStore.getState().notify(tr(hidden ? "overview.amountsShown" : "overview.amountsHidden"))
              }}
              className="relative -my-3 -mr-3 flex h-11 w-11 items-center justify-center text-on-ink-muted"
            >
              <Icon name={hidden ? "eyeOff" : "eye"} size={18} strokeWidth={2} />
            </button>
          </div>
          <span className="font-mono text-4xl leading-tight font-semibold tracking-tight">
            {sum.net < 0 && !hidden ? "−" : ""}
            {whole.replace("-", "")}
            <span className="text-xl text-on-ink-faint">{dec}</span>
          </span>
        </div>
        {goals.expenseBudget ? (
          <div className="flex flex-col gap-1.5">
            <Bar value={spentPct} color={spentPct > 1 ? "var(--color-expense)" : "var(--color-peach)"} />
            <span className="flex justify-between gap-2 text-xs text-on-ink-muted">
              <span>{tr("home.spentOf", { spent: baht(sum.expense), budget: baht(goals.expenseBudget) })}</span>
              <span>{Math.round(spentPct * 100)}%</span>
            </span>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5 border-t border-ink-line pt-3">
          <span className="flex flex-col">
            <span className="text-xs text-on-ink-muted">{tr("type.in")}</span>
            <span className="font-mono text-base font-semibold">+{baht(sum.income)}</span>
          </span>
          {allowance ? (
            <span className="flex flex-col">
              <span className="text-xs text-on-ink-muted">
                {allowance.left >= 0 ? tr("home.leftToday") : tr("allowance.over")}
              </span>
              <span
                className="font-mono text-base font-semibold"
                style={{ color: allowance.left < 0 ? "var(--color-peach)" : "var(--color-accent-on-hero)" }}
              >
                {baht(Math.abs(allowance.left))}
              </span>
            </span>
          ) : null}
        </div>
      </HeroCard>

      <Shortcuts />

      {banner.tone === "ok" ? null : <BudgetBannerCard banner={banner} />}
      <CashFlowAlert />
      <BillsDue />
      <LeftoverCard />
      <MonthCheckCard />

      <section className="flex flex-col gap-2.5">
        <SectionHeader title={tr("overview.upcoming")} href="/calendar" linkLabel={tr("overview.seeCalendar")} />
        {upcoming.length ? (
          <div className="grid grid-cols-3 gap-2">
            {upcoming.map(({ sub, days }) => (
              <Link
                key={sub.id}
                href={`/subscriptions/${sub.id}`}
                className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3"
              >
                <div className="flex items-center justify-between">
                  {isService(sub) ? (
                    <SubMono s={sub} size={30} />
                  ) : (
                    <TxIcon type={sub.entryType} category={sub.category} size={30} />
                  )}
                  <span
                    className="rounded-full bg-chip px-2 py-px text-[11px] font-semibold whitespace-nowrap"
                    style={
                      days <= 7 ? { background: "var(--color-accent)", color: "var(--color-on-accent)" } : undefined
                    }
                  >
                    {days <= 0 ? tr("common.today") : tr("common.days", { count: days })}
                  </span>
                </div>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] font-medium">{sub.name}</span>
                  <span className="font-mono text-sm font-semibold">
                    {sub.variable ? "≈ " : ""}
                    {formatMoney(sub.amount, sub.currency)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Empty>{tr("overview.noSubs")}</Empty>
        )}
      </section>

      <WhatsNew />
    </TabScreen>
  )
}
