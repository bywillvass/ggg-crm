"use server"

import { revalidatePath, updateTag } from "next/cache"
import { requireAdmin } from "@/lib/auth/role"
import { createClient } from "@/lib/supabase/server"
import type { Tables, TablesUpdate } from "@/lib/database.types"
import { attendanceStatusFor, type TourStatus } from "@/lib/tours/calc"

type Result = { error: string | null }

// ─── Types ───────────────────────────────────────────────────────────────────

type ContactLite = Pick<Tables<"contacts">, "id" | "first_name" | "last_name" | "email" | "phone">

export type TourMember = Tables<"event_participants"> & {
  players: (Pick<Tables<"players">, "id" | "first_name" | "last_name" | "birth_year" | "dob" | "state" | "current_club" | "position"> & {
    player_contacts: (Pick<Tables<"player_contacts">, "id" | "relationship" | "is_primary"> & { contacts: ContactLite | null })[]
  }) | null
  tour_entries: Tables<"tour_entries"> | null
}

export type TourSquad = Tables<"events"> & { members: TourMember[] }

export type TourInvoice = Tables<"invoices"> & {
  players: Pick<Tables<"players">, "id" | "first_name" | "last_name"> | null
}

export type TourData = {
  event: Tables<"events">
  squads: TourSquad[]
  settings: Tables<"tour_settings">[]
  costLines: Tables<"tour_cost_lines">[]
  invoices: TourInvoice[]
  staff: Tables<"tour_staff">[]
  travellers: Tables<"tour_travellers">[]
  rooms: Tables<"tour_rooms">[]
  tasks: Tables<"tasks">[]
  contactsById: Record<string, ContactLite>
}

const SQUAD_ORDER = ["U14", "U16", "TBC"]

// ─── Read ────────────────────────────────────────────────────────────────────

export async function getTour(eventId: string): Promise<TourData | null> {
  await requireAdmin()
  const supabase = await createClient()

  const { data: event } = await supabase.from("events").select("*").eq("id", eventId).single()
  if (!event) return null

  const { data: squadEvents } = await supabase
    .from("events")
    .select("*")
    .eq("parent_event_id", eventId)
    .not("squad_code", "is", null)
    .is("archived_at", null)
  const squadIds = (squadEvents ?? []).map((e) => e.id)

  const [membersRes, settingsRes, costRes, invRes, staffRes, travRes, roomsRes, tasksRes] = await Promise.all([
    squadIds.length
      ? supabase
          .from("event_participants")
          .select(`*,
            players(id, first_name, last_name, birth_year, dob, state, current_club, position,
              player_contacts(id, relationship, is_primary, contacts(id, first_name, last_name, email, phone))),
            tour_entries(*)`)
          .in("event_id", squadIds)
          .not("player_id", "is", null)
      : Promise.resolve({ data: [] }),
    supabase.from("tour_settings").select("*").eq("event_id", eventId).order("sort_order"),
    supabase.from("tour_cost_lines").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase
      .from("invoices")
      .select("*, players(id, first_name, last_name)")
      .eq("event_id", eventId)
      .is("voided_at", null)
      .order("issue_date")
      .order("created_at"),
    supabase.from("tour_staff").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
    supabase.from("tour_travellers").select("*").eq("event_id", eventId),
    supabase.from("tour_rooms").select("*").eq("event_id", eventId),
    supabase.from("tasks").select("*").eq("event_id", eventId).order("ref").order("created_at"),
  ])

  const members = (membersRes.data ?? []) as unknown as TourMember[]
  const byName = (m: TourMember) => `${m.players?.first_name ?? ""} ${m.players?.last_name ?? ""}`.toLowerCase()
  const squads: TourSquad[] = (squadEvents ?? [])
    .sort((a, b) => SQUAD_ORDER.indexOf(a.squad_code ?? "") - SQUAD_ORDER.indexOf(b.squad_code ?? ""))
    .map((s) => ({
      ...s,
      members: members.filter((m) => m.event_id === s.id).sort((a, b) => byName(a).localeCompare(byName(b))),
    }))

  // Travelling/extra parents may not be in the player's linked contacts yet
  const contactIds = new Set<string>()
  for (const m of members) {
    if (m.tour_entries?.travelling_parent_id) contactIds.add(m.tour_entries.travelling_parent_id)
    if (m.tour_entries?.extra_parent_id) contactIds.add(m.tour_entries.extra_parent_id)
  }
  const contactsById: Record<string, ContactLite> = {}
  for (const m of members) for (const pc of m.players?.player_contacts ?? []) if (pc.contacts) contactsById[pc.contacts.id] = pc.contacts
  const missing = [...contactIds].filter((id) => !contactsById[id])
  if (missing.length) {
    const { data } = await supabase.from("contacts").select("id, first_name, last_name, email, phone").in("id", missing)
    for (const c of data ?? []) contactsById[c.id] = c
  }

  return {
    event,
    squads,
    settings: settingsRes.data ?? [],
    costLines: costRes.data ?? [],
    invoices: (invRes.data ?? []) as TourInvoice[],
    staff: staffRes.data ?? [],
    travellers: travRes.data ?? [],
    rooms: roomsRes.data ?? [],
    tasks: tasksRes.data ?? [],
    contactsById,
  }
}

function done(error: { message: string } | null, eventId?: string): Result {
  if (eventId) revalidatePath(`/tours/${eventId}`)
  return { error: error?.message ?? null }
}

// ─── Settings & cost lines ───────────────────────────────────────────────────

export async function updateTourSetting(
  eventId: string,
  key: string,
  patch: Pick<TablesUpdate<"tour_settings">, "value" | "is_estimate" | "note">
): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_settings").update(patch).eq("event_id", eventId).eq("key", key)
  return done(error, eventId)
}

export async function addCostLine(eventId: string, section: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_cost_lines").insert({ event_id: eventId, section, sort_order: Date.now() % 1e9 })
  return done(error, eventId)
}

export async function updateCostLine(eventId: string, id: string, patch: TablesUpdate<"tour_cost_lines">): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_cost_lines").update(patch).eq("id", id)
  return done(error, eventId)
}

export async function deleteCostLine(eventId: string, id: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_cost_lines").delete().eq("id", id)
  return done(error, eventId)
}

// ─── Squads ──────────────────────────────────────────────────────────────────

export type SquadPatch = {
  // tour_entries
  tour_status?: TourStatus | null
  siblings_travelling?: number
  fee_override_cents?: number | null
  discount_cents?: number
  jersey_no?: string | null
  flights?: string | null
  passports_received?: string | null
  travelling_parent_id?: string | null
  extra_parent_id?: string | null
  // event_participants
  shirt_size?: string | null
  notes?: string | null
  event_id?: string // move to another squad
  // players
  birth_year?: number | null
  state?: string | null
  current_club?: string | null
  position?: string | null
  // the parent shown on the row (travelling parent, else primary)
  parent_email?: string | null
  parent_phone?: string | null
}

const ENTRY_KEYS = ["tour_status", "siblings_travelling", "fee_override_cents", "discount_cents", "jersey_no",
  "flights", "passports_received", "travelling_parent_id", "extra_parent_id"] as const
const PARTICIPANT_KEYS = ["shirt_size", "notes", "event_id"] as const
const PLAYER_KEYS = ["birth_year", "state", "current_club", "position"] as const

function pick<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]])) as Pick<T, K>
}

export async function updateSquadMember(tourId: string, participantId: string, patch: SquadPatch): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()

  const { data: ep } = await supabase
    .from("event_participants")
    .select("id, player_id, players(player_contacts(contact_id, is_primary)), tour_entries(travelling_parent_id)")
    .eq("id", participantId)
    .single()
  if (!ep) return { error: "Player not found in squad" }

  const entry = pick(patch, ENTRY_KEYS)
  if (Object.keys(entry).length) {
    const { error } = await supabase.from("tour_entries").upsert({ participant_id: participantId, ...entry })
    if (error) return done(error)
  }

  const epPatch: TablesUpdate<"event_participants"> = pick(patch, PARTICIPANT_KEYS)
  if (patch.tour_status) {
    epPatch.status = attendanceStatusFor(patch.tour_status)
    epPatch.status_updated_at = new Date().toISOString()
  }
  if (Object.keys(epPatch).length) {
    const { error } = await supabase.from("event_participants").update(epPatch).eq("id", participantId)
    if (error) return done(error)
  }

  const playerPatch = pick(patch, PLAYER_KEYS)
  if (Object.keys(playerPatch).length && ep.player_id) {
    const { error } = await supabase.from("players").update(playerPatch).eq("id", ep.player_id)
    if (error) return done(error)
    updateTag("players")
  }

  // Parent email/mobile edit the contact shown on the row
  if ("parent_email" in patch || "parent_phone" in patch) {
    const pcs = (ep.players as unknown as { player_contacts: { contact_id: string; is_primary: boolean }[] } | null)?.player_contacts ?? []
    const contactId = (ep.tour_entries as unknown as { travelling_parent_id: string | null } | null)?.travelling_parent_id
      ?? (pcs.find((pc) => pc.is_primary) ?? pcs[0])?.contact_id
    if (!contactId) return { error: "Add a parent first" }
    const contactPatch: TablesUpdate<"contacts"> = {}
    if ("parent_email" in patch) contactPatch.email = patch.parent_email || null
    if ("parent_phone" in patch) contactPatch.phone = patch.parent_phone || null
    const { error } = await supabase.from("contacts").update(contactPatch).eq("id", contactId)
    if (error) return done(error)
    updateTag("contacts")
  }

  updateTag("events")
  return done(null, tourId)
}

function parentColumn(slot: "travelling" | "extra", id: string | null) {
  return slot === "travelling" ? { travelling_parent_id: id } : { extra_parent_id: id }
}

// Sets the travelling or extra parent. Pass an existing contact, or a name to create one.
// Either way the contact is linked to the player as a parent.
export async function setSquadParent(
  tourId: string,
  participantId: string,
  slot: "travelling" | "extra",
  parent: { contactId: string } | { name: string } | null
): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()

  if (!parent) {
    const { error } = await supabase.from("tour_entries").upsert({ participant_id: participantId, ...parentColumn(slot, null) })
    return done(error, tourId)
  }

  const { data: ep } = await supabase.from("event_participants").select("player_id, players(last_name)").eq("id", participantId).single()
  if (!ep?.player_id) return { error: "Player not found" }

  let contactId: string
  if ("contactId" in parent) {
    contactId = parent.contactId
  } else {
    const parts = parent.name.trim().split(/\s+/)
    const last = parts.length > 1 ? parts.slice(1).join(" ") : (ep.players as unknown as { last_name: string | null } | null)?.last_name ?? null
    const { data: created, error } = await supabase
      .from("contacts")
      .insert({ first_name: parts[0], last_name: last, contact_type: "parent", source: "manual" })
      .select("id")
      .single()
    if (error || !created) return done(error)
    contactId = created.id
    updateTag("contacts")
  }

  const { data: existing } = await supabase
    .from("player_contacts").select("id").eq("player_id", ep.player_id).eq("contact_id", contactId).maybeSingle()
  if (!existing) {
    const { count } = await supabase.from("player_contacts").select("id", { count: "exact", head: true }).eq("player_id", ep.player_id)
    const { error } = await supabase.from("player_contacts").insert({
      player_id: ep.player_id, contact_id: contactId, relationship: "parent", is_primary: !count,
    })
    if (error) return done(error)
  }

  const { error } = await supabase.from("tour_entries").upsert({ participant_id: participantId, ...parentColumn(slot, contactId) })
  updateTag("players")
  return done(error, tourId)
}

export async function addPlayerToSquad(tourId: string, squadEventId: string, playerId: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { data: ep, error } = await supabase
    .from("event_participants")
    .insert({ event_id: squadEventId, player_id: playerId, status: "confirmed", status_updated_at: new Date().toISOString() })
    .select("id")
    .single()
  if (error || !ep) return done(error?.code === "23505" ? { message: "Already in this squad" } : error)
  const { error: e2 } = await supabase.from("tour_entries").insert({ participant_id: ep.id, tour_status: "Selected" })
  updateTag("events")
  return done(e2, tourId)
}

export async function removeFromSquad(tourId: string, participantId: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("event_participants").delete().eq("id", participantId)
  updateTag("events")
  return done(error, tourId)
}

// ─── Invoices ────────────────────────────────────────────────────────────────

async function nextTourInvoiceNumber(supabase: Awaited<ReturnType<typeof createClient>>, prefix: string) {
  const { data } = await supabase.from("invoices").select("number").like("number", `${prefix}%`)
  const max = Math.max(0, ...(data ?? []).map((r) => Number(r.number.slice(prefix.length)) || 0))
  return `${prefix}${String(max + 1).padStart(3, "0")}`
}

function invoicePrefix(event: Pick<Tables<"events">, "slug">) {
  return `${event.slug.split("-").slice(0, 3).map((w) => w[0]).join("").toUpperCase()}-`
}

export async function addTourInvoice(tourId: string, playerId: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const [{ data: event }, { data: pcs }] = await Promise.all([
    supabase.from("events").select("slug").eq("id", tourId).single(),
    supabase.from("player_contacts").select("contact_id, is_primary").eq("player_id", playerId),
  ])
  const contactId = (pcs?.find((p) => p.is_primary) ?? pcs?.[0])?.contact_id
  if (!event) return { error: "Tour not found" }
  if (!contactId) return { error: "Link a parent to this player first" }
  const today = new Date().toISOString().slice(0, 10)
  const { error } = await supabase.from("invoices").insert({
    number: await nextTourInvoiceNumber(supabase, invoicePrefix(event)),
    contact_id: contactId,
    player_id: playerId,
    event_id: tourId,
    issue_date: today,
    due_date: today,
    status: "check_xero",
    invoice_type: "Deposit",
    traveller: "Player",
  })
  updateTag("invoices")
  return done(error, tourId)
}

export async function updateTourInvoice(tourId: string, id: string, patch: TablesUpdate<"invoices">): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const update: TablesUpdate<"invoices"> = { ...patch }
  if (patch.total_cents != null) update.subtotal_cents = patch.total_cents
  if (patch.status || patch.total_cents != null) {
    const { data: cur } = await supabase.from("invoices").select("status, total_cents").eq("id", id).single()
    const status = patch.status ?? cur?.status
    const total = patch.total_cents ?? cur?.total_cents ?? 0
    update.amount_paid_cents = status === "paid" ? total : 0
    if (patch.status && patch.status !== "paid") update.paid_on = null
  }
  const { error } = await supabase.from("invoices").update(update).eq("id", id)
  updateTag("invoices")
  return done(error, tourId)
}

export async function markTourInvoicePaid(tourId: string, id: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { data: inv } = await supabase.from("invoices").select("total_cents").eq("id", id).single()
  const { error } = await supabase
    .from("invoices")
    .update({ status: "paid", paid_on: new Date().toISOString().slice(0, 10), amount_paid_cents: inv?.total_cents ?? 0 })
    .eq("id", id)
  updateTag("invoices")
  return done(error, tourId)
}

export async function deleteTourInvoice(tourId: string, id: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("invoices").delete().eq("id", id)
  updateTag("invoices")
  return done(error, tourId)
}

// ─── Staff ───────────────────────────────────────────────────────────────────

export async function addStaff(tourId: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_staff").insert({ event_id: tourId, sort_order: Date.now() % 1e9 })
  return done(error, tourId)
}

export async function updateStaff(tourId: string, id: string, patch: TablesUpdate<"tour_staff">): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_staff").update(patch).eq("id", id)
  return done(error, tourId)
}

export async function deleteStaff(tourId: string, id: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tour_staff").delete().eq("id", id)
  return done(error, tourId)
}

// ─── Travellers & rooming ────────────────────────────────────────────────────

export type TravellerKey =
  | { participant_id: string; kind: "player" | "parent" | "extra_parent" | "sibling"; idx: number }
  | { staff_id: string }

export async function updateTraveller(
  tourId: string,
  key: TravellerKey,
  patch: Omit<TablesUpdate<"tour_travellers">, "id" | "event_id" | "participant_id" | "staff_id" | "kind" | "idx">
): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  let q = supabase.from("tour_travellers").select("id")
  q = "staff_id" in key
    ? q.eq("staff_id", key.staff_id)
    : q.eq("participant_id", key.participant_id).eq("kind", key.kind).eq("idx", key.idx)
  const { data: existing } = await q.maybeSingle()
  const { error } = existing
    ? await supabase.from("tour_travellers").update(patch).eq("id", existing.id)
    : await supabase.from("tour_travellers").insert({
        event_id: tourId,
        ...("staff_id" in key ? { staff_id: key.staff_id, kind: "staff" } : key),
        ...patch,
      })
  return done(error, tourId)
}

// A player's date of birth lives on the player record
export async function updatePlayerDob(tourId: string, playerId: string, dob: string | null): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("players").update({ dob }).eq("id", playerId)
  updateTag("players")
  return done(error, tourId)
}

export async function updateRoom(
  tourId: string,
  key: { participant_id: string } | { staff_id: string },
  patch: Pick<TablesUpdate<"tour_rooms">, "room_requested" | "special_requests">
): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const col = "staff_id" in key ? "staff_id" : "participant_id"
  const { error } = await supabase
    .from("tour_rooms")
    .upsert({ event_id: tourId, ...key, ...patch }, { onConflict: col })
  return done(error, tourId)
}

// ─── Plan ────────────────────────────────────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// "2026-12-12" becomes a real due date (so overdue works); anything else ("Mid Dec") is kept as a label
function dueFields(due: string | null) {
  const v = (due ?? "").trim()
  if (!v) return { due_at: null, due_label: null }
  if (ISO_DATE.test(v)) return { due_at: `${v}T00:00:00+10:00`, due_label: null }
  return { due_at: null, due_label: v }
}

export async function addTourTask(tourId: string, phase: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tasks").insert({ event_id: tourId, title: "New task", phase, status: "Pending", priority: "MED" })
  updateTag("tasks")
  return done(error, tourId)
}

export async function updateTourTask(
  tourId: string,
  id: string,
  patch: Pick<TablesUpdate<"tasks">, "ref" | "phase" | "title" | "owner" | "status" | "priority" | "notes"> & { due?: string | null }
): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { due, ...rest } = patch
  const update: TablesUpdate<"tasks"> = { ...rest }
  if ("due" in patch) Object.assign(update, dueFields(due ?? null))
  if (patch.status) update.done_at = patch.status === "Done" ? new Date().toISOString() : null
  const { error } = await supabase.from("tasks").update(update).eq("id", id)
  updateTag("tasks")
  return done(error, tourId)
}

export async function deleteTourTask(tourId: string, id: string): Promise<Result> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase.from("tasks").delete().eq("id", id)
  updateTag("tasks")
  return done(error, tourId)
}
