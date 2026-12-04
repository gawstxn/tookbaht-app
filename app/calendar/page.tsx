"use client"

import { useTranslation } from "react-i18next"
import { TabScreen } from "@/components/app"
import { TabHeader } from "@/components/ui/primitives"

/** Placeholder until the money calendar lands. */
export default function CalendarPage() {
  const { t: tr } = useTranslation()
  return (
    <TabScreen>
      <TabHeader title={tr("nav.calendar")} />
    </TabScreen>
  )
}
