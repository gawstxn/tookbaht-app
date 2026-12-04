"use client"

import Link from "next/link"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Icon } from "@/components/ui/Icon"
import { PrimaryButton, SectionHeader, Sheet, cx } from "@/components/ui/primitives"
import {
  DEFAULT_SHORTCUTS,
  FEATURES,
  FEATURE_GROUPS,
  FEATURE_TONE,
  MAX_SHORTCUTS,
  featureById,
  shortcutIds,
  toggleShortcut,
  type FeatureId,
} from "@/lib/features"
import { useStore } from "@/lib/store"

/** The features pinned to Home, as two rows of four, with empty slots that open the editor. */
export function Shortcuts() {
  const { t: tr } = useTranslation()
  const saved = useStore((s) => s.settings.shortcuts)
  const ids = shortcutIds(saved)
  const [editing, setEditing] = useState(false)

  return (
    <section className="flex flex-col gap-2.5">
      <SectionHeader
        title={tr("shortcuts.title")}
        aside={
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-9 px-0.5 text-[13px] font-medium text-muted"
          >
            {tr("shortcuts.edit")}
          </button>
        }
      />
      <div className="grid grid-cols-4 gap-2.5">
        {ids.map((id) => {
          const f = featureById(id)
          return (
            <Link
              key={id}
              href={f.route}
              className="flex aspect-square min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-card text-center text-xs font-medium"
            >
              <Icon name={f.icon} size={26} strokeWidth={1.9} style={{ color: FEATURE_TONE[f.tone].fg }} />
              <span className="max-w-full truncate px-1.5">{tr(`features.${id}.short`)}</span>
            </Link>
          )
        })}
        {Array.from({ length: MAX_SHORTCUTS - ids.length }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setEditing(true)}
            aria-label={tr("shortcuts.add")}
            className="flex aspect-square min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-line-strong text-xs text-muted"
          >
            <Icon name="plus" size={22} strokeWidth={2.2} />
            <span aria-hidden="true">{tr("shortcuts.addShort")}</span>
          </button>
        ))}
      </div>
      <ShortcutEditor open={editing} onClose={() => setEditing(false)} ids={ids} />
    </section>
  )
}

function ShortcutEditor({ open, onClose, ids }: { open: boolean; onClose: () => void; ids: FeatureId[] }) {
  const { t: tr } = useTranslation()
  const full = ids.length >= MAX_SHORTCUTS
  const save = (next: FeatureId[], text: string, undo?: FeatureId[]) => {
    const { setSettings, notify } = useStore.getState()
    setSettings({ shortcuts: next })
    notify(
      text,
      undo
        ? {
            action: {
              label: tr("common.undo"),
              run: () => useStore.getState().setSettings({ shortcuts: undo }),
            },
          }
        : undefined,
    )
  }
  const isDefault = ids.length === DEFAULT_SHORTCUTS.length && ids.every((id, i) => id === DEFAULT_SHORTCUTS[i])

  return (
    <Sheet open={open} onClose={onClose} title={tr("shortcuts.editTitle")}>
      <div className="-mt-2 flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">{tr("shortcuts.count", { n: ids.length, max: MAX_SHORTCUTS })}</span>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => save(DEFAULT_SHORTCUTS, tr("shortcuts.resetDone"), ids)}
          className="min-h-9 shrink-0 text-[13px] font-medium text-muted disabled:opacity-40"
        >
          {tr("shortcuts.reset")}
        </button>
      </div>
      {FEATURE_GROUPS.map((g) => (
        <section key={g} className="flex flex-col">
          <h3 className="pt-2 text-xs font-semibold text-muted">{tr(`features.group.${g}`)}</h3>
          {FEATURES.filter((f) => f.group === g).map((f) => {
            const on = ids.includes(f.id)
            const blocked = !on && full
            const tone = FEATURE_TONE[f.tone]
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                aria-disabled={blocked || undefined}
                onClick={() => {
                  if (blocked) return useStore.getState().notify(tr("shortcuts.full", { max: MAX_SHORTCUTS }))
                  save(toggleShortcut(ids, f.id), tr("shortcuts.saved"))
                }}
                className={cx(
                  "flex min-h-[52px] w-full items-center gap-3 border-b border-divider text-left last:border-b-0",
                  blocked && "opacity-40",
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  style={{ background: tone.bg, color: tone.fg }}
                >
                  <Icon name={f.icon} size={18} strokeWidth={1.9} />
                </span>
                <span className="min-w-0 grow truncate text-[15px]">{tr(`features.${f.id}.name`)}</span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                    on ? "bg-accent text-on-accent" : "border-2 border-line-strong",
                  )}
                >
                  {on ? <Icon name="check" size={14} strokeWidth={3} /> : null}
                </span>
              </button>
            )
          })}
        </section>
      ))}
      <PrimaryButton onClick={onClose}>{tr("shortcuts.done")}</PrimaryButton>
    </Sheet>
  )
}
