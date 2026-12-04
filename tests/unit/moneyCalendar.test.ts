import { describe, expect, it } from "vitest"
import { moneyCalendar } from "@/lib/moneyCalendar"
import type { Account, Subscription, Transaction } from "@/lib/types"

const acc = (p: Partial<Account>): Account => ({
  id: "pay",
  name: "บัญชีเงินเดือน",
  kind: "bank",
  openingBalance: 4000,
  mono: "",
  tone: "",
  fxFeePct: 0,
  ...p,
})
const sub = (p: Partial<Subscription>): Subscription => ({
  id: "s",
  kind: "recurring",
  entryType: "out",
  name: "ค่าเน็ต",
  amount: 100,
  currency: "THB",
  cycle: "month",
  startDate: "2026-01-22",
  accountId: "pay",
  category: "bills",
  remind: true,
  autoLog: true,
  paused: false,
  tone: "",
  ...p,
})
let n = 0
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `t${n++}`,
  type: "out",
  amount: 100,
  date: "2026-06-05",
  title: "",
  category: "food",
  accountId: "pay",
  createdAt: n,
  ...p,
})
const none = { txs: [], subs: [], accounts: [acc({})] }
const day = (m: ReturnType<typeof moneyCalendar>, date: string) => m.days.find((d) => d.date === date)!

describe("money calendar", () => {
  it("totals spending per day up to today and nothing after", () => {
    const txs = [
      tx({ date: "2026-06-03", amount: 120 }),
      tx({ date: "2026-06-03", amount: 30 }),
      tx({ date: "2026-06-03", type: "in", amount: 999 }),
      tx({ date: "2026-06-10", amount: 50 }),
      tx({ date: "2026-06-20", amount: 70 }),
      tx({ date: "2026-05-31", amount: 500 }),
    ]
    const m = moneyCalendar("2026-06", { ...none, txs, today: "2026-06-10" })
    expect(m.days).toHaveLength(30)
    expect(day(m, "2026-06-03").spent).toBe(150)
    expect(day(m, "2026-06-10").spent).toBe(50)
    expect(day(m, "2026-06-20").spent).toBe(0)
    expect(m.spent).toBe(200)
  })

  it("puts each schedule's future charges on their days, income apart from bills", () => {
    const subs = [
      sub({ id: "net", startDate: "2026-01-22", amount: 599 }),
      sub({ id: "salary", name: "เงินเดือน", entryType: "in", startDate: "2026-01-25", amount: 30000 }),
      sub({ id: "gym", startDate: "2026-06-01", cycle: "week", amount: 50 }),
    ]
    const m = moneyCalendar("2026-06", { ...none, subs, today: "2026-06-10" })
    expect(day(m, "2026-06-22").events.find((e) => e.subscriptionId === "net")).toMatchObject({
      kind: "bill",
      label: "ค่าเน็ต",
      amount: 599,
      estimate: false,
    })
    expect(day(m, "2026-06-25").events).toEqual([expect.objectContaining({ kind: "income", amount: 30000 })])
    // Weekly from 1 Jun: the 8th has passed, the 15th, 22nd and 29th are ahead.
    expect(m.days.filter((d) => d.events.some((e) => e.subscriptionId === "gym")).map((d) => d.date)).toEqual([
      "2026-06-15",
      "2026-06-22",
      "2026-06-29",
    ])
    expect(day(m, "2026-06-08").events).toEqual([])
  })

  it("a 31st-day monthly bill lands on the 30th in a 30-day month and on 28/29 Feb", () => {
    const subs = [sub({ startDate: "2026-01-31" })]
    const dates = (month: string) =>
      moneyCalendar(month, { ...none, subs, today: `${month}-01` })
        .days.filter((d) => d.events.length)
        .map((d) => d.date)
    expect(dates("2026-06")).toEqual(["2026-06-30"])
    expect(dates("2026-02")).toEqual(["2026-02-28"])
    expect(moneyCalendar("2028-02", { ...none, subs, today: "2028-02-01" }).days.at(-1)!.events).toHaveLength(1)
  })

  it("stops an installment plan after its last charge and numbers them", () => {
    const subs = [sub({ startDate: "2026-04-15", installments: 3, amount: 1000 })]
    const june = moneyCalendar("2026-06", { ...none, subs, today: "2026-04-01" })
    expect(day(june, "2026-06-15").events[0]).toMatchObject({ n: 3, of: 3, amount: 1000 })
    const july = moneyCalendar("2026-07", { ...none, subs, today: "2026-04-01" })
    expect(july.days.flatMap((d) => d.events)).toEqual([])
  })

  it("leaves out paused schedules and transfers", () => {
    const subs = [sub({ id: "p", paused: true }), sub({ id: "m", entryType: "move", toAccountId: "card" })]
    const m = moneyCalendar("2026-06", { ...none, subs, today: "2026-06-01" })
    expect(m.days.flatMap((d) => d.events)).toEqual([])
  })

  it("marks the next card due day with what is owed, clamped to the month", () => {
    const card = acc({ id: "card", name: "บัตรเครดิต", kind: "credit", openingBalance: 0, dueDay: 31 })
    const txs = [tx({ accountId: "card", amount: 1200, date: "2026-06-02" })]
    const m = moneyCalendar("2026-06", { txs, subs: [], accounts: [acc({}), card], today: "2026-06-10" })
    expect(day(m, "2026-06-30").events).toEqual([
      expect.objectContaining({ kind: "card", label: "บัตรเครดิต", amount: 1200, accountId: "card" }),
    ])
    // A later month's due day is shown without an amount; nothing is owed yet that far ahead.
    const aug = moneyCalendar("2026-08", { txs, subs: [], accounts: [acc({}), card], today: "2026-06-10" })
    expect(day(aug, "2026-08-31").events).toEqual([expect.objectContaining({ kind: "card", amount: null })])
    // Nothing owed: no reminder.
    const paid = moneyCalendar("2026-06", { txs: [], subs: [], accounts: [card], today: "2026-06-10" })
    expect(paid.days.flatMap((d) => d.events)).toEqual([])
  })

  it("a past month has spending and no events; a future month has events and no spending", () => {
    const subs = [sub({ startDate: "2026-01-22" })]
    const txs = [tx({ date: "2026-05-04", amount: 80 })]
    const may = moneyCalendar("2026-05", { ...none, txs, subs, today: "2026-06-10" })
    expect([may.spent, may.days.flatMap((d) => d.events).length]).toEqual([80, 0])
    const july = moneyCalendar("2026-07", { ...none, txs, subs, today: "2026-06-10" })
    expect([july.spent, day(july, "2026-07-22").events.length]).toEqual([0, 1])
  })

  it("sums upcoming bills only", () => {
    const subs = [
      sub({ id: "a", startDate: "2026-01-20", amount: 300, variable: true }),
      sub({ id: "b", startDate: "2026-01-05", amount: 200 }),
      sub({ id: "c", entryType: "in", startDate: "2026-01-25", amount: 30000 }),
    ]
    const card = acc({ id: "card", kind: "credit", openingBalance: 0, dueDay: 28 })
    const txs = [tx({ accountId: "card", amount: 500, date: "2026-06-02" })]
    const m = moneyCalendar("2026-06", { txs, subs, accounts: [acc({}), card], today: "2026-06-10" })
    expect(m.upcoming).toBe(300)
    expect(day(m, "2026-06-20").events[0].estimate).toBe(true)
  })
})

describe("money calendar on today", () => {
  it("keeps what is due today until it is logged", () => {
    const subs = [sub({ id: "net", startDate: "2026-01-10", amount: 599, autoLog: false })]
    const card = acc({ id: "card", name: "บัตร", kind: "credit", openingBalance: 0, dueDay: 10 })
    const spend = tx({ accountId: "card", amount: 800, date: "2026-06-02" })
    const m = moneyCalendar("2026-06", { txs: [spend], subs, accounts: [acc({}), card], today: "2026-06-10" })
    expect(
      day(m, "2026-06-10")
        .events.map((e) => e.kind)
        .sort(),
    ).toEqual(["bill", "card"])
    expect(m.upcoming).toBe(599)
    const logged = tx({ date: "2026-06-10", amount: 599, subscriptionId: "net" })
    const after = moneyCalendar("2026-06", {
      txs: [spend, logged],
      subs,
      accounts: [acc({}), card],
      today: "2026-06-10",
    })
    expect(day(after, "2026-06-10").events.map((e) => e.kind)).toEqual(["card"])
    expect(after.upcoming).toBe(0)
  })
})
