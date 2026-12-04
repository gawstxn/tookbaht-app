"use client"

import { PushScreen } from "@/components/app"
import { SavingsGoals } from "@/components/SavingsGoals"
import { MonthSwitcher } from "@/components/pickers"
import { Icon } from "@/components/ui/Icon"
import { Bar, Empty, HeroCard, IconButton, ListCard, PushHeader } from "@/components/ui/primitives"
import { categoryLabel } from "@/lib/constants"
import { baht, todayISO } from "@/lib/format"
import { rolloverCarry } from "@/lib/budget"
import { daysLeftInMonth, monthPace, monthTransactions, spendByCategory, summarize } from "@/lib/selectors"
import { useTranslation } from "react-i18next"
import { useStore, useViewPeriod } from "@/lib/store"

export default function GoalsPage() {
  const transactions = useStore((s) => s.transactions)
  const goals = useStore((s) => s.goals)
  const period = useViewPeriod()
  const { t: tr } = useTranslation()
  const today = todayISO()
  const month = monthTransactions(transactions, period)
  const sum = summarize(month)
  const byCat = spendByCategory(month)
  const pace = monthPace(period, today)
  const left = daysLeftInMonth(period, today)

  const incomePct = goals.incomeTarget ? sum.income / goals.incomeTarget : 0
  const expensePct = goals.expenseBudget ? sum.expense / goals.expenseBudget : 0
  const plannedByNow = goals.expenseBudget * pace
  const ahead = sum.expense - plannedByNow
  const remaining = goals.expenseBudget - sum.expense
  const perDay = left > 0 ? Math.max(0, remaining) / left : 0

  const carry = rolloverCarry(goals, transactions, period)
  const cats = Object.entries(goals.categoryBudgets)
    .filter(([, b]) => b > 0)
    .map(([key, base]) => {
      const budget = base + (carry[key] ?? 0)
      const spent = byCat[key] ?? 0
      const r = spent / budget
      const over = r > 1
      const fast = !over && r > pace && pace < 1
      return { key, budget, spent, r, over, fast }
    })
    .sort((a, b) => b.r - a.r)

  const hasGoals = goals.incomeTarget > 0 || goals.expenseBudget > 0

  return (
    <PushScreen>
      <PushHeader
        title={tr("goals.title")}
        backHref="/"
        action={<IconButton href="/goals/edit" icon="pencil" label={tr("goals.set")} variant="dark" />}
      />
      <div className="-mt-2 flex items-center justify-center gap-1 text-[13px] text-muted">
        <MonthSwitcher />
        {left > 0 ? <span>{tr("goals.left", { count: left })}</span> : null}
      </div>

      {hasGoals ? (
        <HeroCard label={tr("goals.summary")} className="gap-[18px]">
          {goals.incomeTarget > 0 ? (
            <div className="flex flex-col gap-2">
              <MeterHead icon="in" color="var(--color-accent-on-hero)" label={tr("goals.incomeGoal")} pct={incomePct} />
              <Amount value={sum.income} of={goals.incomeTarget} />
              <Bar value={incomePct} color="var(--color-accent-on-hero)" />
              <span className="text-xs text-on-ink-muted">
                {sum.income >= goals.incomeTarget
                  ? tr("goals.reached")
                  : tr("goals.toGo", { amount: baht(goals.incomeTarget - sum.income) })}
              </span>
            </div>
          ) : null}
          {goals.expenseBudget > 0 ? (
            <div
              className={
                goals.incomeTarget > 0 ? "flex flex-col gap-2 border-t border-ink-line pt-4" : "flex flex-col gap-2"
              }
            >
              <MeterHead icon="out" color="var(--color-peach)" label={tr("goals.expenseBudget")} pct={expensePct} />
              <Amount value={sum.expense} of={goals.expenseBudget} />
              <Bar
                value={expensePct}
                color="var(--color-peach)"
                marker={pace > 0 && pace < 1 ? { at: pace, color: "var(--color-on-hero)" } : undefined}
              />
              <div className="flex items-center justify-between text-xs text-on-ink-muted">
                {remaining < 0 ? (
                  <span className="font-semibold text-peach">{tr("goals.over", { amount: baht(-remaining) })}</span>
                ) : ahead > 0 && pace < 1 ? (
                  <span className="font-semibold text-peach">{tr("goals.ahead", { amount: baht(ahead) })}</span>
                ) : (
                  <span>{tr("goals.onPlan")}</span>
                )}
                {left > 0 && remaining > 0 ? <span>{tr("goals.perDayLeft", { amount: baht(perDay) })}</span> : null}
              </div>
            </div>
          ) : null}
        </HeroCard>
      ) : (
        <Empty>{tr("goals.empty")}</Empty>
      )}

      {cats.length ? (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{tr("goals.byCategory")}</h2>
            {pace > 0 && pace < 1 ? <span className="text-xs text-muted">{tr("goals.paceHint")}</span> : null}
          </div>
          <ListCard className="py-1">
            {cats.map((c) => (
              <div key={c.key} className="flex flex-col gap-1.5 py-2.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{categoryLabel(c.key)}</span>
                  <span className="font-mono text-[13px]">
                    <span className="font-semibold">{baht(c.spent)}</span>
                    <span className="text-muted"> / {baht(c.budget)}</span>
                  </span>
                </div>
                <Bar
                  value={c.r}
                  height={6}
                  track="var(--color-divider)"
                  color={c.over ? "var(--color-expense)" : c.fast ? "var(--color-warn)" : "var(--color-income)"}
                  marker={pace > 0 && pace < 1 ? { at: pace, color: "var(--color-ink)" } : undefined}
                />
                {carry[c.key] ? (
                  <span className="text-xs text-income">{tr("goals.carried", { amount: baht(carry[c.key]) })}</span>
                ) : null}
                <span className={c.over ? "text-xs font-semibold text-danger" : "text-xs text-muted"}>
                  {c.over
                    ? tr("goals.over", { amount: baht(c.spent - c.budget) })
                    : tr("goals.catLeft", { amount: baht(c.budget - c.spent) }) + (c.fast ? tr("goals.fast") : "")}
                </span>
              </div>
            ))}
          </ListCard>
        </section>
      ) : null}

      <SavingsGoals />
    </PushScreen>
  )
}

function MeterHead({ icon, color, label, pct }: { icon: "in" | "out"; color: string; label: string; pct: number }) {
  return (
    <div className="flex items-center justify-between text-[13px] text-on-ink-muted">
      <span className="flex items-center gap-1.5">
        <Icon name={icon} size={14} strokeWidth={2.2} style={{ color }} />
        {label}
      </span>
      <span className="font-mono font-semibold" style={{ color }}>
        {Math.round(pct * 100)}%
      </span>
    </div>
  )
}

function Amount({ value, of }: { value: number; of: number }) {
  return (
    <span className="font-mono text-[28px] leading-tight font-semibold tracking-tight">
      {baht(value)}
      <span className="text-[15px] text-on-ink-faint"> / {baht(of)}</span>
    </span>
  )
}
