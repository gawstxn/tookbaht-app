"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { AccountMark, SubMono, TabScreen, TxIcon, TxRow } from "@/components/app"
import { TxDetailSheet } from "@/components/TxDetailSheet"
import { Icon } from "@/components/ui/Icon"
import { Card, Empty, IconButton, ListCard, TabHeader, cx } from "@/components/ui/primitives"
import { daysInMonth, monthKey, monthLabel, shiftMonth, shortDate, todayISO, weekdayNamesShort } from "@/lib/format"
import { subTHB } from "@/lib/fx"
import { baht } from "@/lib/money"
import { moneyCalendar, type CalendarEvent } from "@/lib/moneyCalendar"
import { isService } from "@/lib/selectors"
import { useStore } from "@/lib/store"
import type { Transaction } from "@/lib/types"

const DOT: Record<CalendarEvent["kind"], string> = {
  bill: "var(--color-expense)",
  income: "var(--color-income)",
  card: "var(--color-transfer)",
}

/** One calendar month of money: what went out each day so far, and what is due on the days ahead. */
export default function CalendarPage() {
  const { t: tr } = useTranslation()
  const txs = useStore((s) => s.transactions)
  const subs = useStore((s) => s.subscriptions)
  const accounts = useStore((s) => s.accounts)
  const usdRate = useStore((s) => s.usdRate)
  const today = todayISO()
  const [month, setMonth] = useState(() => monthKey(today))
  const [picked, setPicked] = useState<string | null>(null)
  const [detail, setDetail] = useState<Transaction | null>(null)

  const cal = useMemo(
    () =>
      moneyCalendar(month, {
        txs,
        subs,
        accounts,
        today,
        thb: (s) => subTHB(s, accounts, usdRate) ?? s.amount,
      }),
    [month, txs, subs, accounts, today, usdRate],
  )
  // Today in the current month, else the 1st.
  const selected = picked?.startsWith(month) ? picked : monthKey(today) === month ? today : `${month}-01`
  const dayTxs = useMemo(
    () =>
      selected <= today
        ? txs.filter((t) => t.date === selected).sort((a, b) => b.createdAt - a.createdAt)
        : ([] as Transaction[]),
    [txs, selected, today],
  )
  const events = cal.days.find((d) => d.date === selected)?.events ?? []

  const [y, m] = month.split("-").map(Number)
  const lead = new Date(y, m - 1, 1).getDay()
  const length = daysInMonth(y, m - 1)
  const selLabel = shortDate(selected, false)
  const go = (n: number) => {
    setMonth(shiftMonth(month, n))
    setPicked(null)
  }

  return (
    <TabScreen>
      <TabHeader
        title={tr("calendar.title")}
        subtitle={monthLabel(month)}
        actions={
          <>
            <IconButton icon="back" label={tr("calendar.prev")} onClick={() => go(-1)} />
            <IconButton icon="chevronRight" label={tr("calendar.next")} onClick={() => go(1)} />
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2">
        <Card className="flex flex-col px-3.5 py-2.5">
          <span className="text-xs text-muted">{tr("calendar.spent")}</span>
          <span className="font-mono text-lg font-semibold">{baht(cal.spent)}</span>
        </Card>
        <Card className="flex flex-col px-3.5 py-2.5">
          <span className="text-xs text-muted">{tr("calendar.upcoming")}</span>
          <span className="font-mono text-lg font-semibold">{baht(cal.upcoming)}</span>
        </Card>
      </div>

      <Card className="rounded-[22px] px-2.5 py-3">
        <div className="grid grid-cols-7 pb-1.5 text-center text-[11px] text-muted" aria-hidden="true">
          {weekdayNamesShort().map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {Array.from({ length: lead }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {cal.days.map((d) => {
            const day = Number(d.date.slice(8))
            const on = d.date === selected
            const isToday = d.date === today
            return (
              <button
                key={d.date}
                type="button"
                aria-pressed={on}
                aria-label={`${day} ${monthLabel(month)}`}
                onClick={() => setPicked(d.date)}
                className={cx(
                  "flex h-[50px] min-w-0 flex-col items-center gap-px rounded-xl pt-1.5",
                  on ? "bg-ink text-on-ink" : isToday && "bg-chip",
                  !on && d.date < today && "opacity-75",
                )}
              >
                <span className={cx("text-sm leading-tight", (on || isToday) && "font-bold")}>{day}</span>
                {d.spent > 0 ? (
                  <span
                    className={cx(
                      "max-w-full truncate font-mono text-[9px] leading-tight",
                      on ? "text-on-ink" : "text-expense",
                    )}
                  >
                    −{baht(d.spent).slice(1)}
                  </span>
                ) : null}
                {d.events.length ? (
                  <span className="flex h-[5px] gap-0.5">
                    {d.events.slice(0, 3).map((e, i) => (
                      <span
                        key={i}
                        className="h-[5px] w-[5px] rounded-full"
                        style={{ background: on ? "var(--color-on-ink)" : DOT[e.kind] }}
                      />
                    ))}
                  </span>
                ) : null}
              </button>
            )
          })}
          {Array.from({ length: (7 - ((lead + length) % 7)) % 7 }, (_, i) => (
            <span key={`a${i}`} />
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-x-3.5 gap-y-1 pt-2 text-[11px] text-muted">
          {(["bill", "income", "card"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: DOT[k] }} />
              {tr(`calendar.legend.${k}`)}
            </span>
          ))}
        </div>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-[15px] font-semibold">
          {selected === today
            ? tr("calendar.today", { date: selLabel })
            : selected > today
              ? tr("calendar.ahead", { date: selLabel })
              : selLabel}
        </h2>
        {dayTxs.length ? (
          <ListCard>
            {dayTxs.map((t) => (
              <TxRow key={t.id} t={t} onClick={() => setDetail(t)} />
            ))}
          </ListCard>
        ) : null}
        {/* Today shows what was logged and, under it, what is still due. */}
        {events.length ? (
          <ListCard>
            {events.map((e, i) => (
              <EventRow key={i} e={e} />
            ))}
          </ListCard>
        ) : null}
        {dayTxs.length || events.length ? null : <Empty>{tr("calendar.empty")}</Empty>}
      </section>

      <TxDetailSheet tx={detail} onClose={() => setDetail(null)} />
    </TabScreen>
  )
}

function EventRow({ e }: { e: CalendarEvent }) {
  const { t: tr } = useTranslation()
  const subs = useStore((s) => s.subscriptions)
  const accounts = useStore((s) => s.accounts)
  const sub = e.subscriptionId ? subs.find((s) => s.id === e.subscriptionId) : undefined
  const account = accounts.find((a) => a.id === e.accountId)
  const meta =
    e.kind === "card"
      ? tr(e.amount == null ? "calendar.cardLater" : "calendar.cardDue")
      : [
          e.n ? tr("calendar.installment", { n: e.n, of: e.of }) : e.estimate ? tr("calendar.estimate") : null,
          account?.name,
        ]
          .filter(Boolean)
          .join(" · ")
  const href = sub ? `/subscriptions/${sub.id}` : `/accounts/${e.accountId}`
  return (
    <Link href={href} className="flex min-h-[58px] items-center gap-3 py-2.5">
      {e.kind === "card" && account ? (
        <AccountMark account={account} size={36} />
      ) : sub && isService(sub) ? (
        <SubMono s={sub} size={36} />
      ) : (
        <TxIcon type={e.kind === "income" ? "in" : "out"} category={sub?.category} size={36} />
      )}
      <span className="flex min-w-0 grow flex-col">
        <span className="truncate text-[15px] font-medium">{e.label}</span>
        {meta ? <span className="truncate text-xs text-muted">{meta}</span> : null}
      </span>
      {e.amount != null ? (
        <span className={cx("shrink-0 font-mono text-[15px] font-semibold", e.kind === "income" && "text-income")}>
          {e.kind === "income" ? "+" : e.kind === "bill" ? (e.estimate ? "≈ " : "−") : ""}
          {baht(e.amount)}
        </span>
      ) : (
        <Icon name="chevronRight" size={16} strokeWidth={2} className="shrink-0 text-faint" />
      )}
    </Link>
  )
}
