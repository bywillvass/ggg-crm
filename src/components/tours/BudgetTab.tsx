"use client"

import { Plus, Trash2 } from "lucide-react"
import {
  updateTourSetting, addCostLine, updateCostLine, deleteCostLine, type TourData,
} from "@/app/(app)/tours/actions"
import {
  aud, pct, pnl, budget, COST_SECTION_LABELS, SENSITIVITY_FEES, type CostSection, type PeopleBasis,
} from "@/lib/tours/calc"
import { cn } from "cn"
import { TextCell, NumberCell, DateCell, SelectCell, Th, Td, TableWrap, SectionTitle, Stat, useSaver } from "./cells"
import type { TourModel } from "./model"

const SETTING_SECTIONS = [
  { id: "tour_dates", label: "Tour dates" },
  { id: "group", label: "Group composition" },
  { id: "costs", label: "Cost inputs" },
  { id: "revenue", label: "Revenue inputs" },
] as const

const BASES: PeopleBasis[] = ["players", "parents", "staff", "travellers", "fixed"]
const BASIS_LABELS: Record<PeopleBasis, string> = {
  players: "x players", parents: "x parents", staff: "x staff", travellers: "x all travellers", fixed: "fixed number",
}

export function BudgetTab({ data, model }: { data: TourData; model: TourModel }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const b = model.budget

  return (
    <div className="space-y-2">
      {SETTING_SECTIONS.map((sec) => (
        <div key={sec.id}>
          <SectionTitle>{sec.label}</SectionTitle>
          <TableWrap>
            <table className="w-full min-w-[900px]">
              <tbody className="divide-y">
                {data.settings.filter((s) => s.section === sec.id).map((s) => {
                  const isDate = s.key.endsWith("_date")
                  return (
                    <tr key={s.key}>
                      <Td className="px-3 w-[38%]">
                        {s.label}
                        <button
                          title="Toggle estimate"
                          onClick={() => save(() => updateTourSetting(tourId, s.key, { is_estimate: !s.is_estimate }))}
                          className={cn(
                            "ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                            s.is_estimate ? "bg-amber-100 text-amber-800" : "text-gray-300 hover:bg-gray-100"
                          )}
                        >
                          Estimate
                        </button>
                      </Td>
                      <Td className="w-40">
                        {isDate ? (
                          <DateCell value={s.value} onSave={(v) => save(() => updateTourSetting(tourId, s.key, { value: v }))} />
                        ) : (
                          <NumberCell value={s.value == null || s.value === "" ? null : Number(s.value)} step="any"
                            onSave={(v) => save(() => updateTourSetting(tourId, s.key, { value: v == null ? null : String(v) }))} />
                        )}
                      </Td>
                      <Td><TextCell value={s.note} className="text-gray-500" onSave={(v) => save(() => updateTourSetting(tourId, s.key, { note: v }))} /></Td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        </div>
      ))}

      <SectionTitle>Group</SectionTitle>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Players" value={b.totalPlayers} />
        <Stat label="Parents" value={b.totalParents} />
        <Stat label="Staff" value={b.totalStaff} />
        <Stat label="Squads" value={b.squads} />
        <Stat label="Travelling group" value={b.travellers} />
      </div>

      <SectionTitle>Cost build-up</SectionTitle>
      <TableWrap>
        <table className="w-full min-w-[900px]">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th className="w-[34%]">Cost line</Th>
              <Th right>Per person</Th>
              <Th right>People</Th>
              <Th right>Total</Th>
              <Th className="w-56" />
            </tr>
          </thead>
          {(Object.keys(COST_SECTION_LABELS) as CostSection[]).map((sec) => (
            <tbody key={sec} className="divide-y border-b">
              <tr className="bg-gray-50/60">
                <Td className="px-3 font-semibold text-[#0C0F4C]" >{COST_SECTION_LABELS[sec]}</Td>
                <Td /><Td />
                <Td right className="font-semibold">{aud(b.subtotals[sec])}</Td>
                <Td className="text-right">
                  <button className="inline-flex items-center gap-1 px-2 text-xs text-gray-500 hover:text-gray-900" onClick={() => save(() => addCostLine(tourId, sec))}>
                    <Plus className="h-3 w-3" /> Custom line
                  </button>
                </Td>
              </tr>
              {b.lines.filter((l) => l.section === sec).map((l) => l.custom ? (
                <tr key={l.id} className="bg-amber-50/30">
                  <Td><TextCell value={l.label} onSave={(v) => save(() => updateCostLine(tourId, l.id, { label: v ?? "Custom cost" }))} /></Td>
                  <Td><NumberCell value={l.perPerson} nullable={false} step="any" onSave={(v) => save(() => updateCostLine(tourId, l.id, { per_person_aud: v ?? 0 }))} /></Td>
                  <Td>
                    {l.custom.people_basis === "fixed"
                      ? <NumberCell value={l.people} nullable={false} step="any" onSave={(v) => save(() => updateCostLine(tourId, l.id, { people_fixed: v ?? 0 }))} />
                      : <div className="px-2 text-right text-sm tabular-nums">{l.people}</div>}
                  </Td>
                  <Td right>{aud(l.total, 2)}</Td>
                  <Td className="flex items-center gap-1">
                    <SelectCell value={l.custom.people_basis} options={BASES} labels={BASIS_LABELS} onSave={(v) => v && save(() => updateCostLine(tourId, l.id, { people_basis: v }))} />
                    <button title="Delete line" className="p-1 text-gray-300 hover:text-red-500" onClick={() => save(() => deleteCostLine(tourId, l.id))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </Td>
                </tr>
              ) : (
                <tr key={l.id}>
                  <Td className="px-3 pl-6 text-gray-700">{l.label}</Td>
                  <Td right>{aud(l.perPerson, 2)}</Td>
                  <Td right>{l.people}</Td>
                  <Td right>{aud(l.total, 2)}</Td>
                  <Td />
                </tr>
              ))}
            </tbody>
          ))}
          <tbody className="divide-y">
            <tr><Td className="px-3 font-medium">Total before contingency</Td><Td /><Td /><Td right className="font-medium">{aud(b.costBeforeContingency, 2)}</Td><Td /></tr>
            <tr><Td className="px-3 text-gray-600">Contingency ({pct(model.settings.contingency_pct)})</Td><Td /><Td /><Td right>{aud(b.contingency, 2)}</Td><Td /></tr>
            <tr className="bg-gray-50"><Td className="px-3 font-semibold">Total cost</Td><Td /><Td /><Td right className="font-semibold">{aud(b.totalCost, 2)}</Td><Td /></tr>
            <tr><Td className="px-3 text-gray-600">Average per traveller</Td><Td /><Td right>{b.travellers}</Td><Td right>{aud(b.avgPerTraveller, 2)}</Td><Td /></tr>
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}

export function PnlTab({ model }: { model: TourModel }) {
  const { settings: s, budget: b, pnl: p } = model
  const line = (label: string, value: string, opts?: { strong?: boolean; sub?: string; tone?: "good" | "bad" }) => (
    <tr className={cn(opts?.strong && "bg-gray-50")}>
      <Td className={cn("px-3", opts?.strong && "font-semibold")}>{label}</Td>
      <Td right className={cn(opts?.strong && "font-semibold", opts?.tone === "good" && "text-green-700", opts?.tone === "bad" && "text-red-600")}>{value}</Td>
      <Td right className="text-gray-500 w-24">{opts?.sub}</Td>
    </tr>
  )
  const tone = (n: number) => (n >= 0 ? "good" : "bad") as "good" | "bad"
  // Sensitivity: same fee for players and parents, costs unchanged
  const custom = b.lines.filter((l) => l.custom).map((l) => l.custom!)
  const sens = SENSITIVITY_FEES.map((fee) => ({ fee, r: pnl(s, budget(s, custom), { player: fee, parent: fee }) }))

  return (
    <div className="space-y-2">
      <SectionTitle>Profit and loss (full squads)</SectionTitle>
      <TableWrap>
        <table className="w-full">
          <tbody className="divide-y">
            {line(`Players (${b.totalPlayers} x ${aud(p.playerFee)})`, aud(b.totalPlayers * p.playerFee))}
            {line(`Parents (${b.totalParents} x ${aud(p.parentFee)})`, aud(b.totalParents * p.parentFee))}
            {line("Sponsorship", aud(s.sponsorship_aud))}
            {line("Fundraiser", aud(s.fundraiser_aud))}
            {line("Revenue", aud(p.revenue), { strong: true })}
            {line("Costs before contingency", aud(-b.costBeforeContingency, 2))}
            {line("Gross surplus", aud(p.grossSurplus, 2), { strong: true, sub: pct(p.grossPct), tone: tone(p.grossSurplus) })}
            {line("Contingency", aud(-b.contingency, 2))}
            {line("Net surplus", aud(p.netSurplus, 2), { strong: true, sub: pct(p.netPct), tone: tone(p.netSurplus) })}
          </tbody>
        </table>
      </TableWrap>

      <SectionTitle>Break-even and margins</SectionTitle>
      <TableWrap>
        <table className="w-full">
          <tbody className="divide-y">
            {line("Break-even fee per person", aud(p.breakEven, 2))}
            {line("Break-even fee incl. contingency", aud(p.breakEvenWithContingency, 2))}
            {line("Direct cost per player", aud(p.costPerPlayer, 2))}
            {line("Margin per player", aud(p.playerMargin, 2), { tone: tone(p.playerMargin) })}
            {line("Direct cost per parent", aud(p.costPerParent, 2))}
            {line("Margin per parent", aud(p.parentMargin, 2), { tone: tone(p.parentMargin) })}
            {line("Family all-in cost (player fee + indicative airfare)", aud(p.familyAllIn))}
          </tbody>
        </table>
      </TableWrap>

      <SectionTitle>Sensitivity (same fee for players and parents)</SectionTitle>
      <TableWrap>
        <table className="w-full">
          <thead className="border-b bg-gray-50">
            <tr><Th>Fee</Th><Th right>Revenue</Th><Th right>Gross surplus</Th><Th right>Net surplus</Th><Th right>Net margin</Th></tr>
          </thead>
          <tbody className="divide-y">
            {sens.map(({ fee, r }) => (
              <tr key={fee} className={cn(fee === s.player_fee_aud && "bg-amber-50 font-medium")}>
                <Td className="px-2">{aud(fee)}</Td>
                <Td right>{aud(r.revenue)}</Td>
                <Td right>{aud(r.grossSurplus, 2)}</Td>
                <Td right className={cn(r.netSurplus < 0 && "text-red-600")}>{aud(r.netSurplus, 2)}</Td>
                <Td right>{pct(r.netPct)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}
