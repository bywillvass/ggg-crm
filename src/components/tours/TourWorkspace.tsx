"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { ArrowLeft, Calendar, MapPin, Truck } from "lucide-react"
import type { TourData } from "@/app/(app)/tours/actions"
import { cn } from "cn"
import { buildModel } from "./model"
import { OverviewTab } from "./OverviewTab"
import { SquadsTab } from "./SquadsTab"
import { InvoicesTab } from "./InvoicesTab"
import { BudgetTab, PnlTab } from "./BudgetTab"
import { StaffTab, TravellersTab, RoomingTab } from "./PeopleTabs"
import { PlanTab } from "./PlanTab"

const TABS = ["Overview", "Squads", "Invoices", "Budget", "P&L", "Staff", "Travellers", "Rooming", "Plan"] as const
type Tab = (typeof TABS)[number]

function day(d: string | null | undefined) {
  return d ? format(new Date(d.length === 10 ? `${d}T00:00:00` : d), "d MMM yyyy") : ""
}

export function TourWorkspace({ data }: { data: TourData }) {
  const [tab, setTab] = useState<Tab>("Overview")
  const model = useMemo(() => buildModel(data), [data])
  const e = data.event
  const depart = data.settings.find((s) => s.key === "depart_date")?.value
  const leave = data.settings.find((s) => s.key === "leave_athens_date")?.value

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <Link href={`/events/${e.id}`} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">
          <ArrowLeft className="h-3 w-3" /> Event page
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-[#0C0F4C]">{e.title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
          <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{day(depart ?? e.start_at)} to {day(leave ?? e.end_at)}</span>
          {e.tournament_start && <span>Tournament {day(e.tournament_start)} to {day(e.tournament_end)}</span>}
          {e.city && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{e.city}</span>}
          {e.supplier && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{e.supplier}</span>}
          <span className="flex gap-1.5">
            {data.squads.map((s) => (
              <Link key={s.id} href={`/events/${s.id}`} className="rounded-full border px-2 py-0.5 text-xs hover:bg-gray-50">{s.squad_code}</Link>
            ))}
          </span>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              tab === t ? "border-[#C9A227] text-[#0C0F4C]" : "border-transparent text-gray-500 hover:text-gray-700"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && <OverviewTab data={data} model={model} />}
      {tab === "Squads" && <SquadsTab data={data} model={model} />}
      {tab === "Invoices" && <InvoicesTab data={data} model={model} />}
      {tab === "Budget" && <BudgetTab data={data} model={model} />}
      {tab === "P&L" && <PnlTab model={model} />}
      {tab === "Staff" && <StaffTab data={data} />}
      {tab === "Travellers" && <TravellersTab data={data} model={model} />}
      {tab === "Rooming" && <RoomingTab data={data} model={model} />}
      {tab === "Plan" && <PlanTab data={data} />}
    </div>
  )
}
