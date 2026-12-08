"use client"

import { useState } from "react"
import Link from "next/link"
import { AlertTriangle, Trash2, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  updateSquadMember, setSquadParent, addPlayerToSquad, removeFromSquad,
  type TourData, type SquadPatch,
} from "@/app/(app)/tours/actions"
import { searchPlayersForLink, type PlayerLinkOption } from "@/app/(app)/players/actions"
import { LinkSearchPicker } from "@/components/shared/LinkSearchPicker"
import { TOUR_STATUSES, STATES, FLIGHTS, PASSPORTS, aud, COUNTING_STATUSES } from "@/lib/tours/calc"
import { cn } from "cn"
import { TextCell, NumberCell, MoneyCell, SelectCell, Th, Td, TableWrap, SectionTitle, useSaver } from "./cells"
import { contactName, playerName, type MemberRow, type TourModel } from "./model"

const NEW = "__new__"

function ParentCell({ row, slot, onSet }: {
  row: MemberRow
  slot: "travelling" | "extra"
  onSet: (p: { contactId: string } | { name: string } | null) => void
}) {
  const current = slot === "travelling" ? row.travellingParent : row.extraParent
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState("")
  const options = [...row.linkedContacts]
  if (current && !options.some((c) => c.id === current.id)) options.push(current)

  if (adding) {
    return (
      <input
        autoFocus
        value={name}
        placeholder="Parent's full name"
        onChange={(e) => setName(e.target.value)}
        onBlur={() => { if (name.trim()) onSet({ name: name.trim() }); setAdding(false); setName("") }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          if (e.key === "Escape") { setName(""); setAdding(false) }
        }}
        className="w-full rounded border border-[#C9A227] px-1.5 py-1 text-sm outline-none"
      />
    )
  }
  return (
    <select
      value={current?.id ?? ""}
      onChange={(e) => {
        const v = e.target.value
        if (v === NEW) setAdding(true)
        else onSet(v ? { contactId: v } : null)
      }}
      className={cn("w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-sm outline-none hover:border-gray-200 focus:border-[#C9A227]", !current && "text-gray-400")}
    >
      <option value="">None</option>
      {options.map((c) => <option key={c.id} value={c.id}>{contactName(c)}</option>)}
      <option value={NEW}>+ Add new parent...</option>
    </select>
  )
}

export function SquadsTab({ data, model }: { data: TourData; model: TourModel }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [picked, setPicked] = useState<PlayerLinkOption | null>(null)
  const patch = (r: MemberRow, p: SquadPatch) => save(() => updateSquadMember(tourId, r.member.id, p))

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">
        Only {COUNTING_STATUSES.join(", ")} count towards a squad. Year of birth, state, club and position edit the player record; parent email and mobile edit the parent&apos;s contact.
      </p>
      {data.squads.map((squad) => {
        const rows = model.rows.filter((r) => r.squad.id === squad.id)
        const summary = model.squadSummaries.find((s) => s.squad.id === squad.id)!.totals
        return (
          <div key={squad.id}>
            <SectionTitle
              action={
                <Button size="sm" variant="outline" onClick={() => { setAddingTo(addingTo === squad.id ? null : squad.id); setPicked(null) }}>
                  <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add player
                </Button>
              }
            >
              {squad.squad_code}
              <span className="ml-2 font-normal normal-case tracking-normal text-gray-500">
                {summary.players}{summary.target ? ` / ${summary.target}` : ""} players · {summary.travellers} travellers · agreed {aud(summary.agreed)}
                {squad.birth_years?.length ? ` · born ${squad.birth_years.join("/")}` : ""}
              </span>
            </SectionTitle>

            {addingTo === squad.id && (
              <div className="mb-3 max-w-xl space-y-2 rounded-lg border bg-white p-3">
                <LinkSearchPicker
                  search={searchPlayersForLink}
                  selected={picked}
                  onSelect={setPicked}
                  linkedIds={rows.map((r) => r.member.player_id ?? "")}
                  placeholder="Search players by name, club or ID..."
                  noun="player"
                  renderDetails={(p) => [p.birthYear, p.club, p.parents.length ? `Parent: ${p.parents.join(", ")}` : "No guardian linked"].filter(Boolean).join(" · ")}
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setAddingTo(null)}>Cancel</Button>
                  <Button
                    size="sm"
                    disabled={!picked}
                    className="bg-[#C9A227] hover:bg-[#b8911f] text-white"
                    onClick={() => { if (picked) save(() => addPlayerToSquad(tourId, squad.id, picked.id)); setAddingTo(null); setPicked(null) }}
                  >
                    Add to {squad.squad_code}
                  </Button>
                </div>
              </div>
            )}

            <TableWrap>
              <table className="w-full min-w-[2400px]">
                <thead className="border-b bg-gray-50">
                  <tr>
                    <Th className="sticky left-0 bg-gray-50 min-w-44">Player</Th>
                    <Th className="min-w-40">Status</Th>
                    <Th>Squad</Th>
                    <Th className="min-w-20">YOB</Th>
                    <Th className="min-w-20">State</Th>
                    <Th className="min-w-36">Club</Th>
                    <Th className="min-w-40">Travelling parent</Th>
                    <Th className="min-w-40">Extra parent</Th>
                    <Th right className="min-w-16">Siblings</Th>
                    <Th right className="min-w-24">Fee override</Th>
                    <Th right className="min-w-24">Discount</Th>
                    <Th className="min-w-28">Position</Th>
                    <Th className="min-w-16">Jersey</Th>
                    <Th className="min-w-20">Uniform</Th>
                    <Th className="min-w-52">Parent email</Th>
                    <Th className="min-w-32">Parent mobile</Th>
                    <Th className="min-w-36">Flights</Th>
                    <Th className="min-w-32">Passports</Th>
                    <Th className="min-w-64">Notes</Th>
                    <Th right>Travelling</Th>
                    <Th right>Agreed</Th>
                    <Th right>Invoiced</Th>
                    <Th right>Paid</Th>
                    <Th right>To invoice</Th>
                    <Th right>Owing</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.length === 0 && (
                    <tr><td colSpan={26} className="p-4 text-center text-sm text-gray-400">No players in this squad yet</td></tr>
                  )}
                  {rows.map((r) => {
                    const pl = r.member.players
                    return (
                      <tr key={r.member.id} className={cn(!r.counting && "bg-gray-50/70 text-gray-500")}>
                        <Td className="sticky left-0 bg-inherit px-2 whitespace-nowrap">
                          <Link href={`/players/${r.member.player_id}`} className="font-medium text-[#0C0F4C] hover:underline">{playerName(pl)}</Link>
                          {r.yobWarning && (
                            <span title={r.yobWarning} className="ml-1 inline-flex items-center text-amber-600">
                              <AlertTriangle className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </Td>
                        <Td><SelectCell value={r.calc.tourStatus} options={TOUR_STATUSES} placeholder="Set status" onSave={(v) => patch(r, { tour_status: v })} /></Td>
                        <Td>
                          <SelectCell
                            value={r.squad.id}
                            options={data.squads.map((s) => s.id)}
                            labels={Object.fromEntries(data.squads.map((s) => [s.id, s.squad_code ?? ""]))}
                            onSave={(v) => v && v !== r.squad.id && patch(r, { event_id: v })}
                          />
                        </Td>
                        <Td title={r.yobWarning ?? undefined}>
                          <NumberCell value={pl?.birth_year} onSave={(v) => patch(r, { birth_year: v })} className={cn(r.yobWarning && "bg-amber-50 text-amber-800")} />
                        </Td>
                        <Td><SelectCell value={(pl?.state?.toUpperCase() ?? null) as (typeof STATES)[number] | null} options={STATES} onSave={(v) => patch(r, { state: v })} /></Td>
                        <Td><TextCell value={pl?.current_club} onSave={(v) => patch(r, { current_club: v })} /></Td>
                        <Td><ParentCell row={r} slot="travelling" onSet={(p) => save(() => setSquadParent(tourId, r.member.id, "travelling", p))} /></Td>
                        <Td><ParentCell row={r} slot="extra" onSet={(p) => save(() => setSquadParent(tourId, r.member.id, "extra", p))} /></Td>
                        <Td><NumberCell value={r.calc.siblings} nullable={false} onSave={(v) => patch(r, { siblings_travelling: Math.max(0, Math.round(v ?? 0)) })} /></Td>
                        <Td><MoneyCell cents={r.entry?.fee_override_cents} placeholder="-" onSave={(v) => patch(r, { fee_override_cents: v })} /></Td>
                        <Td><MoneyCell cents={r.entry?.discount_cents ?? 0} nullable={false} onSave={(v) => patch(r, { discount_cents: v ?? 0 })} /></Td>
                        <Td><TextCell value={pl?.position} onSave={(v) => patch(r, { position: v })} /></Td>
                        <Td><TextCell value={r.entry?.jersey_no} onSave={(v) => patch(r, { jersey_no: v })} /></Td>
                        <Td><TextCell value={r.member.shirt_size} onSave={(v) => patch(r, { shirt_size: v })} /></Td>
                        <Td><TextCell value={r.rowParent?.email} placeholder={r.rowParent ? "" : "Add a parent first"} onSave={(v) => patch(r, { parent_email: v })} /></Td>
                        <Td><TextCell value={r.rowParent?.phone} onSave={(v) => patch(r, { parent_phone: v })} /></Td>
                        <Td><SelectCell value={r.entry?.flights as (typeof FLIGHTS)[number] | null} options={FLIGHTS} onSave={(v) => patch(r, { flights: v })} /></Td>
                        <Td><SelectCell value={r.entry?.passports_received as (typeof PASSPORTS)[number] | null} options={PASSPORTS} onSave={(v) => patch(r, { passports_received: v })} /></Td>
                        <Td><TextCell value={r.member.notes} onSave={(v) => patch(r, { notes: v })} /></Td>
                        <Td right>{r.totals.travelling}</Td>
                        <Td right>{aud(r.totals.agreed)}</Td>
                        <Td right>{aud(r.totals.invoiced)}</Td>
                        <Td right>{aud(r.totals.paid)}</Td>
                        <Td right className={cn(r.totals.leftToInvoice > 0 && r.counting && "text-amber-700")}>{aud(r.totals.leftToInvoice)}</Td>
                        <Td right>{aud(r.totals.balanceOwing)}</Td>
                        <Td>
                          <button
                            title="Remove from squad"
                            className="p-1 text-gray-300 hover:text-red-500"
                            onClick={() => { if (confirm(`Remove ${playerName(pl)} from ${r.squad.squad_code}? Their tour details are deleted too.`)) save(() => removeFromSquad(tourId, r.member.id)) }}
                          >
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
      })}
    </div>
  )
}
