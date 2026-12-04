"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { PushScreen } from "@/components/app"
import { CycleDaySheet } from "@/components/CycleDaySheet"
import { StorageSettings } from "@/components/StorageSettings"
import { ChoiceSheet, Group, NavRow } from "@/components/settingsUi"
import { ListCard, PrimaryButton, PushHeader, Sheet, SwitchRow } from "@/components/ui/primitives"
import { shortDate } from "@/lib/format"
import { currentLang, type Lang } from "@/lib/i18n"
import { useGoBack } from "@/lib/nav"
import { useStartDay, useStore } from "@/lib/store"
import { setTabBarStyle, useTabBarStyle, type TabBarStyle } from "@/lib/tabBar"

/**
 * How the app behaves: language, tab bar, keypad, currency, when the month starts and what is kept on the
 * device. Theme, accent, app lock and notifications live on the Me tab.
 */
export default function SettingsPage() {
  const { t: tr } = useTranslation()
  const goBack = useGoBack("/profile")
  const settings = useStore((s) => s.settings)
  const setLanguage = useStore((s) => s.setLanguage)
  const setSettings = useStore((s) => s.setSettings)
  const notify = useStore((s) => s.notify)
  const usdRate = useStore((s) => s.usdRate)
  const [sheet, setSheet] = useState<"" | "lang" | "tabBar" | "cycle" | "currency">("")
  const startDay = useStartDay()
  const tabBar = useTabBarStyle()
  const langOptions: { value: Lang; label: string }[] = [
    { value: "th", label: tr("lang.th") },
    { value: "en", label: tr("lang.en") },
  ]
  const tabBarOptions: { value: TabBarStyle; label: string }[] = [
    { value: "floating", label: tr("tabBar.floating") },
    { value: "classic", label: tr("tabBar.classic") },
  ]

  return (
    <PushScreen>
      <PushHeader title={tr("settings.title")} onBack={goBack} />

      <Group title={tr("profile.display")}>
        <NavRow
          label={tr("lang.title")}
          value={langOptions.find((o) => o.value === currentLang())?.label}
          onClick={() => setSheet("lang")}
        />
        <NavRow
          label={tr("tabBar.title")}
          value={tabBarOptions.find((o) => o.value === tabBar)?.label}
          onClick={() => setSheet("tabBar")}
        />
        <SwitchRow
          label={tr("profile.keypadMath")}
          hint={tr("profile.keypadMathHint")}
          checked={settings.keypadMath !== false}
          onChange={(on) => {
            setSettings({ keypadMath: on })
            notify(on ? tr("profile.keypadMathOn") : tr("profile.keypadMathOff"))
          }}
        />
        <NavRow
          label={tr("profile.currency")}
          value={tr("profile.currencyValue")}
          onClick={() => setSheet("currency")}
        />
      </Group>

      <Group title={tr("payCycle.group")}>
        <NavRow
          label={tr("payCycle.row")}
          value={startDay === 1 ? tr("payCycle.calendar") : String(startDay)}
          onClick={() => setSheet("cycle")}
        />
      </Group>

      <Group title={tr("storage.group")}>
        <StorageSettings />
      </Group>

      <ChoiceSheet
        open={sheet === "lang"}
        onClose={() => setSheet("")}
        title={tr("lang.title")}
        options={langOptions}
        value={currentLang()}
        onPick={(v) => {
          setSheet("")
          setLanguage(v)
        }}
      />
      <ChoiceSheet
        open={sheet === "tabBar"}
        onClose={() => setSheet("")}
        title={tr("tabBar.title")}
        options={tabBarOptions}
        value={tabBar}
        onPick={(v) => {
          setSheet("")
          if (v === tabBar) return
          setTabBarStyle(v)
          notify(tr("tabBar.saved", { style: tabBarOptions.find((o) => o.value === v)?.label }))
        }}
      />

      <CycleDaySheet
        open={sheet === "cycle"}
        value={startDay}
        onClose={() => setSheet("")}
        onSave={(day) => {
          setSheet("")
          setSettings({ cycleStartDay: day })
          notify(tr("payCycle.saved", { day }))
        }}
      />
      <Sheet open={sheet === "currency"} onClose={() => setSheet("")} title={tr("profile.currency")}>
        <p className="text-sm text-muted">{tr("profile.currencyLead")}</p>
        <ListCard>
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="text-[15px]">{tr("profile.currencyMain")}</span>
            <span className="text-[13px] font-semibold">{tr("profile.currencyValue")}</span>
          </div>
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="text-[15px]">{tr("profile.usdRate")}</span>
              {usdRate ? (
                <span className="text-xs text-muted">
                  {tr("profile.usdRateAsOf", { date: shortDate(usdRate.date) })}
                </span>
              ) : null}
            </span>
            <span className="font-mono text-[13px] font-semibold">{usdRate ? `฿${usdRate.rate.toFixed(2)}` : "—"}</span>
          </div>
        </ListCard>
        <PrimaryButton onClick={() => setSheet("")}>{tr("common.gotIt")}</PrimaryButton>
      </Sheet>
    </PushScreen>
  )
}
