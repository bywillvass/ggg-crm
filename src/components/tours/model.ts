// Turns the raw tour data into the rows each tab shows. All maths goes through lib/tours/calc.
import type { TourData, TourInvoice, TourMember, TourSquad } from "@/app/(app)/tours/actions"
import {
  budget, pnl, parseSettings, memberTotals, squadTotals, squadTarget, counts, yobWarning, suggestedRoom,
  type CustomCostLine, type SquadMember, type TourStatus, type RoomType, type CostSection, type PeopleBasis,
} from "@/lib/tours/calc"
import type { Tables } from "@/lib/database.types"

type Contact = TourData["contactsById"][string]

export function contactName(c: Pick<Contact, "first_name" | "last_name"> | null | undefined) {
  return c ? [c.first_name, c.last_name].filter(Boolean).join(" ") || "Unnamed" : ""
}

export function playerName(p: TourMember["players"] | TourInvoice["players"]) {
  return p ? [p.first_name, p.last_name].filter(Boolean).join(" ").replace(/\s+/g, " ") || "Unnamed player" : "Unknown player"
}

export type MemberRow = {
  member: TourMember
  squad: TourSquad
  entry: Tables<"tour_entries"> | null
  primary: Contact | null
  travellingParent: Contact | null
  extraParent: Contact | null
  rowParent: Contact | null // travelling parent, else primary contact
  linkedContacts: Contact[]
  invoices: TourInvoice[]
  calc: SquadMember
  totals: ReturnType<typeof memberTotals>
  counting: boolean
  yobWarning: string | null
}

export function buildModel(data: TourData) {
  const settings = parseSettings(data.settings)
  const custom: CustomCostLine[] = data.costLines.map((c) => ({
    id: c.id,
    section: c.section as CostSection,
    label: c.label,
    per_person_aud: Number(c.per_person_aud),
    people_basis: c.people_basis as PeopleBasis,
    people_fixed: Number(c.people_fixed),
    note: c.note,
  }))
  const b = budget(settings, custom)
  const p = pnl(settings, b)

  const invoicesByPlayer = new Map<string, TourInvoice[]>()
  for (const inv of data.invoices) {
    if (!inv.player_id) continue
    invoicesByPlayer.set(inv.player_id, [...(invoicesByPlayer.get(inv.player_id) ?? []), inv])
  }

  const rows: MemberRow[] = []
  for (const squad of data.squads) {
    for (const member of squad.members) {
      const entry = member.tour_entries
      const linkedContacts = (member.players?.player_contacts ?? [])
        .slice()
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
        .flatMap((pc) => (pc.contacts ? [pc.contacts] : []))
      const primary = linkedContacts[0] ?? null
      const travellingParent = entry?.travelling_parent_id ? data.contactsById[entry.travelling_parent_id] ?? null : null
      const extraParent = entry?.extra_parent_id ? data.contactsById[entry.extra_parent_id] ?? null : null
      const invoices = member.player_id ? invoicesByPlayer.get(member.player_id) ?? [] : []
      const calc: SquadMember = {
        tourStatus: (entry?.tour_status as TourStatus | null) ?? null,
        hasTravellingParent: !!travellingParent,
        hasExtraParent: !!extraParent,
        siblings: entry?.siblings_travelling ?? 0,
        feeOverride: entry?.fee_override_cents != null ? entry.fee_override_cents / 100 : null,
        discount: (entry?.discount_cents ?? 0) / 100,
        invoices: invoices.map((i) => ({ amount: i.total_cents / 100, status: i.status })),
      }
      rows.push({
        member, squad, entry, primary, travellingParent, extraParent,
        rowParent: travellingParent ?? primary,
        linkedContacts, invoices, calc,
        totals: memberTotals(calc, settings),
        counting: counts(calc),
        yobWarning: yobWarning(member.players?.birth_year ?? null, squad.birth_years),
      })
    }
  }

  const squadSummaries = data.squads.map((squad) => {
    const members = rows.filter((r) => r.squad.id === squad.id).map((r) => r.calc)
    return { squad, totals: squadTotals(members, settings, squadTarget(squad.squad_code, settings)) }
  })
  const overall = squadTotals(rows.map((r) => r.calc), settings, squadSummaries.reduce((a, s) => a + s.totals.target, 0))

  return { settings, budget: b, pnl: p, rows, squadSummaries, overall }
}

export type TourModel = ReturnType<typeof buildModel>

// ─── Manifest and rooming rows ───────────────────────────────────────────────

export type TravellerRow = {
  key: { participant_id: string; kind: "player" | "parent" | "extra_parent" | "sibling"; idx: number } | { staff_id: string }
  kind: "Player" | "Parent" | "Extra parent" | "Sibling" | "Staff"
  family: string
  squad: string
  name: string
  nameEditable: boolean // siblings and staff names are typed here
  playerId: string | null // a player's DOB lives on the player record
  dob: string | null
  details: Tables<"tour_travellers"> | null
}

export function travellerRows(data: TourData, model: TourModel): TravellerRow[] {
  const find = (pred: (t: Tables<"tour_travellers">) => boolean) => data.travellers.find(pred) ?? null
  const out: TravellerRow[] = []
  for (const r of model.rows.filter((r) => r.counting)) {
    const pid = r.member.id
    const family = playerName(r.member.players)
    const squad = r.squad.squad_code ?? ""
    const detail = (kind: string, idx = 1) => find((t) => t.participant_id === pid && t.kind === kind && t.idx === idx)
    out.push({
      key: { participant_id: pid, kind: "player", idx: 1 }, kind: "Player", family, squad, name: family,
      nameEditable: false, playerId: r.member.player_id, dob: r.member.players?.dob ?? null, details: detail("player"),
    })
    if (r.travellingParent) {
      const d = detail("parent")
      out.push({ key: { participant_id: pid, kind: "parent", idx: 1 }, kind: "Parent", family, squad, name: contactName(r.travellingParent), nameEditable: false, playerId: null, dob: d?.dob ?? null, details: d })
    }
    if (r.extraParent) {
      const d = detail("extra_parent")
      out.push({ key: { participant_id: pid, kind: "extra_parent", idx: 1 }, kind: "Extra parent", family, squad, name: contactName(r.extraParent), nameEditable: false, playerId: null, dob: d?.dob ?? null, details: d })
    }
    for (let i = 1; i <= r.calc.siblings; i++) {
      const d = detail("sibling", i)
      out.push({ key: { participant_id: pid, kind: "sibling", idx: i }, kind: "Sibling", family, squad, name: d?.name ?? "", nameEditable: true, playerId: null, dob: d?.dob ?? null, details: d })
    }
  }
  for (const s of data.staff) {
    const d = find((t) => t.staff_id === s.id)
    out.push({ key: { staff_id: s.id }, kind: "Staff", family: "Staff", squad: s.squad ?? "", name: s.name ?? `${s.role} (to find)`, nameEditable: false, playerId: null, dob: d?.dob ?? null, details: d })
  }
  return out
}

export type RoomRow = {
  key: { participant_id: string } | { staff_id: string }
  label: string
  squad: string
  guests: number
  suggested: RoomType
  requested: RoomType | null
  effective: RoomType
  specialRequests: string | null
}

export function roomRows(data: TourData, model: TourModel): RoomRow[] {
  const out: RoomRow[] = []
  for (const r of model.rows.filter((r) => r.counting)) {
    const room = data.rooms.find((x) => x.participant_id === r.member.id)
    const suggested = suggestedRoom(r.totals.travelling)
    const requested = (room?.room_requested as RoomType | null) ?? null
    out.push({
      key: { participant_id: r.member.id },
      label: `${playerName(r.member.players)} family`,
      squad: r.squad.squad_code ?? "",
      guests: r.totals.travelling,
      suggested, requested, effective: requested ?? suggested,
      specialRequests: room?.special_requests ?? null,
    })
  }
  for (const s of data.staff) {
    const room = data.rooms.find((x) => x.staff_id === s.id)
    const suggested = suggestedRoom(1, true)
    const requested = (room?.room_requested as RoomType | null) ?? null
    out.push({
      key: { staff_id: s.id },
      label: `${s.name ?? "To find"} (${s.role})`,
      squad: "Staff",
      guests: 1,
      suggested, requested, effective: requested ?? suggested,
      specialRequests: room?.special_requests ?? null,
    })
  }
  return out
}
