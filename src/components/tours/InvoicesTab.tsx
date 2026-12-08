"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckCircle2, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/select"
import {
  addTourInvoice, updateTourInvoice, markTourInvoicePaid, deleteTourInvoice, type TourData,
} from "@/app/(app)/tours/actions"
import { aud, INVOICE_TYPES, INVOICE_STATUS_LABELS, type TourInvoiceStatus } from "@/lib/tours/calc"
import { cn } from "cn"
import { TextCell, MoneyCell, DateCell, SelectCell, Th, Td, TableWrap, Stat, useSaver } from "./cells"
import { playerName, type TourModel } from "./model"

const STATUSES = Object.keys(INVOICE_STATUS_LABELS) as TourInvoiceStatus[]
const TRAVELLERS = ["Player", "Parent", "Player + parent", "Extra parent", "Sibling", "Other"] as const

export function InvoicesTab({ data, model }: { data: TourData; model: TourModel }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const [squadF, setSquadF] = useState("")
  const [playerF, setPlayerF] = useState("")
  const [statusF, setStatusF] = useState("")
  const [newFor, setNewFor] = useState("")

  const rowByPlayer = new Map(model.rows.map((r) => [r.member.player_id, r]))
  const players = model.rows.slice().sort((a, b) => playerName(a.member.players).localeCompare(playerName(b.member.players)))

  const shown = data.invoices.filter((inv) => {
    const r = rowByPlayer.get(inv.player_id)
    if (squadF && r?.squad.id !== squadF) return false
    if (playerF && inv.player_id !== playerF) return false
    if (statusF && inv.status !== statusF) return false
    return true
  })
  const total = (xs: typeof shown) => xs.reduce((a, i) => a + i.total_cents, 0) / 100
  const paid = shown.filter((i) => i.status === "paid")

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Invoices" value={shown.length} />
        <Stat label="Invoiced" value={aud(total(shown))} />
        <Stat label="Paid" value={aud(total(paid))} tone="good" />
        <Stat label="Not yet paid" value={aud(total(shown) - total(paid))} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={squadF} onChange={(e) => setSquadF(e.target.value)} className="w-32">
          <option value="">All squads</option>
          {data.squads.map((s) => <option key={s.id} value={s.id}>{s.squad_code}</option>)}
        </Select>
        <Select value={playerF} onChange={(e) => setPlayerF(e.target.value)} className="w-56">
          <option value="">All players</option>
          {players.map((r) => <option key={r.member.id} value={r.member.player_id ?? ""}>{playerName(r.member.players)}</option>)}
        </Select>
        <Select value={statusF} onChange={(e) => setStatusF(e.target.value)} className="w-36">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{INVOICE_STATUS_LABELS[s]}</option>)}
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Select value={newFor} onChange={(e) => setNewFor(e.target.value)} className="w-56">
            <option value="">New invoice for...</option>
            {players.map((r) => <option key={r.member.id} value={r.member.player_id ?? ""}>{playerName(r.member.players)}</option>)}
          </Select>
          <Button size="sm" variant="outline" disabled={!newFor} onClick={() => { save(() => addTourInvoice(tourId, newFor)); setNewFor("") }}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Add
          </Button>
        </div>
      </div>

      <TableWrap>
        <table className="w-full min-w-[1500px]">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th className="w-28">Number</Th>
              <Th className="w-36">Date</Th>
              <Th>Player</Th>
              <Th className="w-14">Squad</Th>
              <Th className="w-40">Traveller</Th>
              <Th className="w-32">Type</Th>
              <Th right className="w-28">Amount</Th>
              <Th className="w-32">Status</Th>
              <Th className="w-36">Paid on</Th>
              <Th className="w-80">Xero description</Th>
              <Th className="w-64">Note</Th>
              <Th className="w-28" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.length === 0 && <tr><td colSpan={12} className="p-4 text-center text-sm text-gray-400">No invoices</td></tr>}
            {shown.map((inv) => {
              const r = rowByPlayer.get(inv.player_id)
              const up = (p: Parameters<typeof updateTourInvoice>[2]) => save(() => updateTourInvoice(tourId, inv.id, p))
              return (
                <tr key={inv.id}>
                  <Td><TextCell value={inv.number} onSave={(v) => v && up({ number: v })} /></Td>
                  <Td><DateCell value={inv.issue_date} onSave={(v) => v && up({ issue_date: v, due_date: v })} /></Td>
                  <Td className="px-2 whitespace-nowrap">
                    {inv.player_id
                      ? <Link href={`/players/${inv.player_id}`} className="text-[#0C0F4C] hover:underline">{playerName(inv.players)}</Link>
                      : "-"}
                  </Td>
                  <Td className="px-2 text-gray-500">{r?.squad.squad_code}</Td>
                  <Td><SelectCell value={inv.traveller as (typeof TRAVELLERS)[number] | null} options={TRAVELLERS} onSave={(v) => up({ traveller: v })} /></Td>
                  <Td><SelectCell value={inv.invoice_type as (typeof INVOICE_TYPES)[number] | null} options={INVOICE_TYPES} onSave={(v) => up({ invoice_type: v })} /></Td>
                  <Td><MoneyCell cents={inv.total_cents} nullable={false} onSave={(v) => up({ total_cents: v ?? 0 })} /></Td>
                  <Td>
                    <SelectCell
                      value={STATUSES.includes(inv.status as TourInvoiceStatus) ? (inv.status as TourInvoiceStatus) : null}
                      options={STATUSES}
                      labels={INVOICE_STATUS_LABELS}
                      placeholder={inv.status}
                      className={cn(inv.status === "paid" && "text-green-700 font-medium", inv.status === "check_xero" && "text-amber-700")}
                      onSave={(v) => v && up({ status: v })}
                    />
                  </Td>
                  <Td><DateCell value={inv.paid_on} onSave={(v) => up({ paid_on: v })} /></Td>
                  <Td><TextCell value={inv.xero_description} onSave={(v) => up({ xero_description: v })} /></Td>
                  <Td><TextCell value={inv.notes} onSave={(v) => up({ notes: v })} /></Td>
                  <Td className="whitespace-nowrap text-right">
                    {inv.status !== "paid" && (
                      <button className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-green-700 hover:bg-green-50" onClick={() => save(() => markTourInvoicePaid(tourId, inv.id))}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark paid
                      </button>
                    )}
                    <button className="p-1 text-gray-300 hover:text-red-500" title="Delete invoice"
                      onClick={() => { if (confirm(`Delete invoice ${inv.number}?`)) save(() => deleteTourInvoice(tourId, inv.id)) }}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}
