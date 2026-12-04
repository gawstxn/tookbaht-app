"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { TabScreen } from "@/components/app"
import { Icon } from "@/components/ui/Icon"
import { Empty, ListCard, TabHeader } from "@/components/ui/primitives"
import { FEATURE_GROUPS, FEATURE_TONE, searchFeatures, type Feature } from "@/lib/features"

/** Every screen of the app in one list, grouped, with a search over names and descriptions. */
export default function FeaturesPage() {
  const { t: tr } = useTranslation()
  const [query, setQuery] = useState("")
  const found = useMemo(
    () => searchFeatures(query, (f) => `${tr(`features.${f.id}.name`)} ${tr(`features.${f.id}.desc`)}`),
    [query, tr],
  )
  const groups = FEATURE_GROUPS.map((g) => ({ g, items: found.filter((f) => f.group === g) })).filter(
    (x) => x.items.length,
  )

  return (
    <TabScreen>
      <TabHeader title={tr("features.title")} />

      <label className="flex min-h-11 items-center gap-2 rounded-[14px] border border-line bg-card px-3.5">
        <Icon name="search" size={18} className="shrink-0 text-muted" />
        <span className="sr-only">{tr("features.search")}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr("features.search")}
          enterKeyHint="search"
          className="min-w-0 grow bg-transparent text-base outline-none placeholder:text-faint"
        />
      </label>

      {groups.map(({ g, items }) => (
        <section key={g} className="flex flex-col gap-2">
          <h2 className="px-1 text-[13px] font-semibold text-muted">{tr(`features.group.${g}`)}</h2>
          <ListCard>
            {items.map((f) => (
              <FeatureRow key={f.id} f={f} />
            ))}
          </ListCard>
        </section>
      ))}
      {groups.length ? null : <Empty>{tr("features.none")}</Empty>}
    </TabScreen>
  )
}

function FeatureRow({ f }: { f: Feature }) {
  const { t: tr } = useTranslation()
  const tone = FEATURE_TONE[f.tone]
  return (
    <Link href={f.route} className="flex min-h-[60px] items-center gap-3 py-2.5">
      <span
        aria-hidden="true"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: tone.bg, color: tone.fg }}
      >
        <Icon name={f.icon} size={20} strokeWidth={1.9} />
      </span>
      <span className="flex min-w-0 grow flex-col">
        <span className="text-[15px] font-semibold">{tr(`features.${f.id}.name`)}</span>
        <span className="truncate text-xs text-muted">{tr(`features.${f.id}.desc`)}</span>
      </span>
      <Icon name="chevronRight" size={16} strokeWidth={2.2} className="shrink-0 text-faint" />
    </Link>
  )
}
