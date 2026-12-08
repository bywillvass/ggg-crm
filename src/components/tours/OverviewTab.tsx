"use client"

import { format } from "date-fns"
import type { TourData } from "@/app/(app)/tours/actions"
import { aud, pct } from "@/lib/tours/calc"
import { cn } from "cn"
import { Th, Td, TableWrap, SectionTitle, Stat } from "./cells"
import { isOverdue, openTasks } from "./PlanTab"
import type { TourModel } from "./model"

export function OverviewTab({ data, model }: { data: TourData; model: TourModel }) {
  const cols = [
    ...model.squadSummaries.map((s) => ({ label: s.squad.squad_code ?? s.squad.title, t: s.totals })),
    { label: "Total", t: model.overall },
  ]
  const rows: { label: string; get: (t: TourModel["overall"]) => string; warn?: (t: TourModel["overall"]) => boolean }[] = [
    { label: "Target players", get: (t) => String(t.target) },
    { label: "Players in squad", get: (t) => String(t.players) },
    { label: "Players with an invoice", get: (t) => String(t.withInvoice) },
    { label: "Players with a payment", get: (t) => String(t.withPayment) },
    { label: "Spots left", get: (t) => String(t.spotsLeft), warn: (t) => t.spotsLeft < 0 },
    { label: "Travellers now / budgeted", get: (t) => `${t.travellers} / ${t.budgetedTravellers}` },
    { label: "Invoiced", get: (t) => aud(t.invoiced) },
    { label: "Paid", get: (t) => aud(t.paid) },
    { label: "Agreed fees", get: (t) => aud(t.agreed) },
    { label: "Still to invoice", get: (t) => aud(t.stillToInvoice) },
    { label: "Still owing", get: (t) => aud(t.stillOwing) },
  ]
  const o = model.overall
  const p = model.pnl
  const next = openTasks(data.tasks).slice(0, 5)

  return (
    <div className="space-y-2">
      <SectionTitle>Squads</SectionTitle>
      <TableWrap>
        <table className="w-full">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th />
              {cols.map((c) => <Th key={c.label} right>{c.label}</Th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.label}>
                <Td className="px-3 text-gray-600">{r.label}</Td>
                {cols.map((c) => (
                  <Td key={c.label} right className={cn(c.label === "Total" && "font-semibold", r.warn?.(c.t) && "text-red-600")}>{r.get(c.t)}</Td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <SectionTitle>Fees</SectionTitle>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Agreed fees" value={aud(o.agreed)} />
        <Stat label="Invoiced" value={aud(o.invoiced)} />
        <Stat label="Paid" value={aud(o.paid)} />
        <Stat label="Still to invoice" value={aud(o.stillToInvoice)} />
        <Stat label="Still owing" value={aud(o.stillOwing)} />
      </div>

      <SectionTitle>Budget (full squads)</SectionTitle>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Total cost" value={aud(model.budget.totalCost, 2)} sub={`incl. ${aud(model.budget.contingency, 2)} contingency`} />
        <Stat label="Revenue" value={aud(p.revenue)} />
        <Stat label="Gross surplus" value={aud(p.grossSurplus, 2)} sub={pct(p.grossPct)} tone={p.grossSurplus >= 0 ? "good" : "bad"} />
        <Stat label="Net surplus" value={aud(p.netSurplus, 2)} sub={pct(p.netPct)} tone={p.netSurplus >= 0 ? "good" : "bad"} />
      </div>

      <SectionTitle>Next open tasks</SectionTitle>
      <TableWrap>
        <table className="w-full">
          <tbody className="divide-y">
            {next.length === 0 && <tr><td className="p-3 text-sm text-gray-400">Nothing open</td></tr>}
            {next.map((t) => (
              <tr key={t.id}>
                <Td className="px-3 w-12 text-gray-400">{t.ref}</Td>
                <Td className="px-2">{t.title}</Td>
                <Td className="px-2 whitespace-nowrap text-gray-500">{t.owner}</Td>
                <Td className={cn("px-3 whitespace-nowrap text-right", isOverdue(t) ? "text-red-600 font-medium" : "text-gray-500")}>
                  {t.due_at ? format(new Date(t.due_at), "d MMM yyyy") : t.due_label}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}
