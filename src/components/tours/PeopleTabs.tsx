"use client"

import { Download, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  addStaff, updateStaff, deleteStaff, updateTraveller, updatePlayerDob, updateRoom, type TourData,
} from "@/app/(app)/tours/actions"
import { STAFF_STATUSES, ROOM_TYPES, type RoomType } from "@/lib/tours/calc"
import { cn } from "cn"
import { TextCell, DateCell, SelectCell, Th, Td, TableWrap, Stat, useSaver, downloadCsv } from "./cells"
import { travellerRows, roomRows, type TourModel } from "./model"

const STAFF_ROLES = ["Head coach", "Technical director", "Manager", "Social media manager", "Physio", "Other"] as const

export function StaffTab({ data }: { data: TourData }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const squadOptions = [...data.squads.map((s) => s.squad_code ?? ""), "Both"]
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => save(() => addStaff(tourId))}><Plus className="h-3.5 w-3.5 mr-1" /> Add staff</Button>
      </div>
      <TableWrap>
        <table className="w-full min-w-[1100px]">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th className="w-48">Role</Th><Th className="w-52">Name</Th><Th className="w-32">Status</Th><Th className="w-24">Squad</Th>
              <Th className="w-52">Email</Th><Th className="w-36">Mobile</Th><Th>Notes</Th><Th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.staff.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-sm text-gray-400">No staff yet</td></tr>}
            {data.staff.map((s) => {
              const up = (p: Parameters<typeof updateStaff>[2]) => save(() => updateStaff(tourId, s.id, p))
              return (
                <tr key={s.id} className={cn(s.status === "To find" && "bg-amber-50/50")}>
                  <Td><SelectCell value={s.role as (typeof STAFF_ROLES)[number]} options={STAFF_ROLES} onSave={(v) => v && up({ role: v })} /></Td>
                  <Td><TextCell value={s.name} placeholder="To find" onSave={(v) => up({ name: v })} /></Td>
                  <Td><SelectCell value={s.status as (typeof STAFF_STATUSES)[number]} options={STAFF_STATUSES} onSave={(v) => v && up({ status: v })} /></Td>
                  <Td><SelectCell value={s.squad} options={squadOptions} onSave={(v) => up({ squad: v })} /></Td>
                  <Td><TextCell value={s.email} onSave={(v) => up({ email: v })} /></Td>
                  <Td><TextCell value={s.phone} onSave={(v) => up({ phone: v })} /></Td>
                  <Td><TextCell value={s.notes} onSave={(v) => up({ notes: v })} /></Td>
                  <Td>
                    <button className="p-1 text-gray-300 hover:text-red-500" title="Delete"
                      onClick={() => { if (confirm("Remove this staff member? Their manifest and rooming details go too.")) save(() => deleteStaff(tourId, s.id)) }}>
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

export function TravellersTab({ data, model }: { data: TourData; model: TourModel }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const rows = travellerRows(data, model)

  function exportCsv() {
    downloadCsv(`${data.event.slug}-manifest.csv`, [
      ["Type", "Squad", "Family", "Name", "Date of birth", "Passport number", "Passport expiry", "Nationality",
        "Booking ref", "Outbound flight", "Outbound date", "Return flight", "Return date", "Notes"],
      ...rows.map((r) => [r.kind, r.squad, r.family, r.name, r.dob, r.details?.passport_number, r.details?.passport_expiry,
        r.details?.nationality, r.details?.booking_ref, r.details?.outbound_flight, r.details?.outbound_date,
        r.details?.return_flight, r.details?.return_date, r.details?.notes]),
    ])
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          One row per traveller in a counting squad place, plus staff. Rows appear when you add a travelling parent, extra parent or siblings on the Squads tab.
        </p>
        <Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-3.5 w-3.5 mr-1" /> CSV for YellowFields</Button>
      </div>
      <TableWrap>
        <table className="w-full min-w-[2000px]">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th className="w-28">Type</Th><Th className="w-14">Squad</Th><Th className="w-48">Family</Th><Th className="w-48">Name</Th>
              <Th className="w-36">DOB</Th><Th className="w-36">Passport no.</Th><Th className="w-36">Passport expiry</Th><Th className="w-32">Nationality</Th>
              <Th className="w-28">Booking ref</Th><Th className="w-28">Outbound</Th><Th className="w-36">Out date</Th>
              <Th className="w-28">Return</Th><Th className="w-36">Return date</Th><Th>Notes</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const up = (p: Parameters<typeof updateTraveller>[2]) => save(() => updateTraveller(tourId, r.key, p))
              const keyStr = "staff_id" in r.key ? r.key.staff_id : `${r.key.participant_id}-${r.key.kind}-${r.key.idx}`
              const d = r.details
              return (
                <tr key={keyStr} className={cn(r.kind === "Player" && "border-t-2 border-t-gray-100")}>
                  <Td className="px-2 text-gray-500">{r.kind}</Td>
                  <Td className="px-2 text-gray-500">{r.squad}</Td>
                  <Td className="px-2 text-gray-500 whitespace-nowrap">{r.family}</Td>
                  <Td className={cn(!r.nameEditable && "px-2 whitespace-nowrap")}>
                    {r.nameEditable ? <TextCell value={r.name} placeholder="Sibling's name" onSave={(v) => up({ name: v })} /> : r.name}
                  </Td>
                  <Td>
                    <DateCell value={r.dob} onSave={(v) => r.playerId ? save(() => updatePlayerDob(tourId, r.playerId!, v)) : up({ dob: v })} />
                  </Td>
                  <Td><TextCell value={d?.passport_number} onSave={(v) => up({ passport_number: v })} /></Td>
                  <Td><DateCell value={d?.passport_expiry} onSave={(v) => up({ passport_expiry: v })} /></Td>
                  <Td><TextCell value={d?.nationality} onSave={(v) => up({ nationality: v })} /></Td>
                  <Td><TextCell value={d?.booking_ref} onSave={(v) => up({ booking_ref: v })} /></Td>
                  <Td><TextCell value={d?.outbound_flight} onSave={(v) => up({ outbound_flight: v })} /></Td>
                  <Td><DateCell value={d?.outbound_date} onSave={(v) => up({ outbound_date: v })} /></Td>
                  <Td><TextCell value={d?.return_flight} onSave={(v) => up({ return_flight: v })} /></Td>
                  <Td><DateCell value={d?.return_date} onSave={(v) => up({ return_date: v })} /></Td>
                  <Td><TextCell value={d?.notes} onSave={(v) => up({ notes: v })} /></Td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}

export function RoomingTab({ data, model }: { data: TourData; model: TourModel }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const rows = roomRows(data, model)
  const totals = ROOM_TYPES.map((t) => ({
    type: t,
    rooms: rows.filter((r) => r.effective === t).length,
    guests: rows.filter((r) => r.effective === t).reduce((a, r) => a + r.guests, 0),
  }))

  function exportCsv() {
    downloadCsv(`${data.event.slug}-rooming.csv`, [
      ["Family / staff", "Squad", "Guests", "Room", "Special requests"],
      ...rows.map((r) => [r.label, r.squad, r.guests, r.effective, r.specialRequests]),
    ])
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {totals.map((t) => <Stat key={t.type} label={t.type} value={t.rooms} sub={`${t.guests} guests`} />)}
      </div>
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-3.5 w-3.5 mr-1" /> Rooming CSV</Button>
      </div>
      <TableWrap>
        <table className="w-full min-w-[900px]">
          <thead className="border-b bg-gray-50">
            <tr>
              <Th>Family / staff</Th><Th className="w-16">Squad</Th><Th right className="w-16">Guests</Th>
              <Th className="w-44">Suggested</Th><Th className="w-48">Room requested</Th><Th>Special requests</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => {
              const keyStr = "staff_id" in r.key ? r.key.staff_id : r.key.participant_id
              return (
                <tr key={keyStr}>
                  <Td className="px-2 whitespace-nowrap">{r.label}</Td>
                  <Td className="px-2 text-gray-500">{r.squad}</Td>
                  <Td right>{r.guests}</Td>
                  <Td className="px-2 text-gray-500">{r.suggested}</Td>
                  <Td>
                    <SelectCell<RoomType> value={r.requested} options={ROOM_TYPES} placeholder="Use suggested"
                      onSave={(v) => save(() => updateRoom(tourId, r.key, { room_requested: v }))} />
                  </Td>
                  <Td><TextCell value={r.specialRequests} onSave={(v) => save(() => updateRoom(tourId, r.key, { special_requests: v }))} /></Td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableWrap>
    </div>
  )
}
