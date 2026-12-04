import { daysInMonth, dueDatesUntil } from "./format"
import { accountDue, summarize } from "./selectors"
import type { Account, ISODate, Subscription, Transaction } from "./types"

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
  /** What the bills still due this month, today's unlogged ones included, add up to (income and cards apart). */
  upcoming: number
}

/**
 * One calendar month (YYYY-MM) of money: what was spent each day up to today, and what is
 * due from today on: schedules' charges and income (today's only until they are logged), and
 * credit-card due days. Transfers and paused schedules are left out.
 */
export function moneyCalendar(
  month: string,
  input: {
    txs: Transaction[]
    subs: Subscription[]
    accounts: Account[]
    today: ISODate
    thb?: (s: Subscription) => number
  },
): CalendarMonth {
  const { txs, subs, accounts, today, thb = (s) => s.amount } = input
  const [y, m] = month.split("-").map(Number)
  const length = daysInMonth(y, m - 1)
  const first = `${month}-01`
  const last = `${month}-${String(length).padStart(2, "0")}`

  const byDay = new Map<ISODate, Transaction[]>()
  for (const t of txs)
    if (t.date >= first && t.date <= last && t.date <= today) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t])

  // Schedules already logged today: their charge for today is a transaction now, not an event.
  const loggedToday = new Set(txs.filter((t) => t.date === today && t.subscriptionId).map((t) => t.subscriptionId))
  const events = new Map<ISODate, CalendarEvent[]>()
  const add = (e: CalendarEvent) => {
    if (e.date >= today && e.date >= first && e.date <= last) events.set(e.date, [...(events.get(e.date) ?? []), e])
  }

  if (last >= today) {
    for (const s of subs) {
      if (s.paused || (s.entryType !== "in" && s.entryType !== "out")) continue
      dueDatesUntil(s.startDate, s.cycle, last).forEach((date, i) => {
        if ((s.installments && i >= s.installments) || (date === today && loggedToday.has(s.id))) return
        add({
          date,
          kind: s.entryType === "in" ? "income" : "bill",
          label: s.name,
          amount: thb(s),
          subscriptionId: s.id,
          accountId: s.accountId,
          estimate: !!s.variable,
          ...(s.installments ? { n: i + 1, of: s.installments } : {}),
        })
      })
    }
    for (const a of accounts) {
      const next = accountDue(a, txs, today, subs)
      if (!next || next.owed <= 0) continue
      const date = `${month}-${String(Math.min(a.dueDay!, length)).padStart(2, "0")}`
      add({
        date,
        kind: "card",
        label: a.name,
        amount: date === next.due ? next.owed : null,
        subscriptionId: null,
        accountId: a.id,
        estimate: false,
      })
    }
  }

  const days: CalendarDay[] = Array.from({ length }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, "0")}`
    return { date, spent: summarize(byDay.get(date) ?? []).expense, events: events.get(date) ?? [] }
  })
  const upcoming = days.reduce(
    (sum, d) => sum + d.events.reduce((s, e) => s + (e.kind === "bill" ? (e.amount ?? 0) : 0), 0),
    0,
  )
  return { days, spent: days.reduce((s, d) => s + d.spent, 0), upcoming }
}
