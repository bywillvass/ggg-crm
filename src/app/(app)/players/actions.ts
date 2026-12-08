"use server"

import { unstable_cache, updateTag } from "next/cache"
import { requireAdmin, getAuthUser } from "@/lib/auth/role"
import { mergePlayersCore, type MergeResult } from "@/lib/players/merge"
import { createClient } from "@/lib/supabase/server"
import { serviceClient } from "@/lib/supabase/service"
import { idPrefixFilter, idMatches } from "@/lib/id-search"
import type { Tables, TablesInsert, TablesUpdate } from "@/lib/database.types"

export type PlayerDetail = Tables<"players"> & {
  player_contacts: (Tables<"player_contacts"> & { contacts: Tables<"contacts"> | null })[]
  event_participants: (Tables<"event_participants"> & { events: Tables<"events"> | null })[]
  assessments: Tables<"assessments">[]
  activities: Tables<"activities">[]
  tasks: Tables<"tasks">[]
  invoices: (Tables<"invoices"> & { events: Pick<Tables<"events">, "id" | "title"> | null })[]
}

const _cachedPlayers = unstable_cache(
  async (): Promise<Tables<"players">[]> => {
    const { data } = await serviceClient
      .from("players")
      .select("*")
      .is("archived_at", null)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true })
    return data ?? []
  },
  ["players"],
  { revalidate: 60, tags: ["players"] }
)

export async function listPlayers(filters?: {
  birth_year?: number
  squad?: string
  position?: string
  club?: string
  level?: string
  state?: string
  status?: string
  search?: string
  out_of_age_range?: boolean
}): Promise<Tables<"players">[]> {
  await requireAdmin()

  let results = await _cachedPlayers()

  if (filters?.birth_year) {
    results = results.filter((p) => p.birth_year === filters.birth_year)
  }

  if (filters?.squad) {
    results = results.filter((p) => p.squad === filters.squad)
  }

  if (filters?.out_of_age_range !== undefined) {
    results = results.filter((p) => !!p.out_of_age_range === filters.out_of_age_range)
  }

  if (filters?.position) {
    results = results.filter((p) => p.position === filters.position)
  }

  if (filters?.club) {
    const club = filters.club.toLowerCase()
    results = results.filter((p) => (p.current_club ?? "").toLowerCase().includes(club))
  }

  if (filters?.level) {
    results = results.filter((p) => p.level === filters.level)
  }

  if (filters?.state) {
    results = results.filter((p) => p.state === filters.state)
  }

  if (filters?.status) {
    results = results.filter((p) => p.status === filters.status)
  }

  if (filters?.search) {
    const s = filters.search.toLowerCase()
    results = results.filter(
      (p) =>
        (p.first_name ?? "").toLowerCase().includes(s) ||
        (p.last_name ?? "").toLowerCase().includes(s)
    )
  }

  return results
}

export async function getPlayer(id: string): Promise<PlayerDetail | null> {
  await requireAdmin()
  const supabase = await createClient()

  const { data } = await supabase
    .from("players")
    .select(`
      *,
      player_contacts(*, contacts(*)),
      event_participants(*, events(*)),
      assessments(*),
      activities(*),
      tasks(*),
      invoices(*, events(id, title))
    `)
    .eq("id", id)
    .order("created_at", { referencedTable: "assessments", ascending: false })
    .order("created_at", { referencedTable: "activities", ascending: false })
    .order("issue_date", { referencedTable: "invoices", ascending: true })
    .single()

  return data as PlayerDetail | null
}

export async function createPlayer(
  input: TablesInsert<"players">
): Promise<{ data: Tables<"players"> | null; error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("players")
    .insert(input)
    .select()
    .single()

  updateTag("players")
  return { data, error: error?.message ?? null }
}

export async function updatePlayer(
  id: string,
  updates: TablesUpdate<"players">
): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from("players")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)

  updateTag("players")
  return { error: error?.message ?? null }
}

export async function archivePlayer(id: string): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from("players")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)

  updateTag("players")
  return { error: error?.message ?? null }
}

export async function bulkArchivePlayers(ids: string[]): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()
  const { error } = await supabase
    .from("players")
    .update({ archived_at: new Date().toISOString() })
    .in("id", ids)
  updateTag("players")
  return { error: error?.message ?? null }
}

export async function linkPlayerContact(
  player_id: string,
  contact_id: string,
  relationship: string,
  is_primary: boolean,
  is_emergency: boolean
): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase.from("player_contacts").upsert(
    { player_id, contact_id, relationship, is_primary, is_emergency },
    { onConflict: "player_id,contact_id" }
  )

  updateTag("players")
  return { error: error?.message ?? null }
}

export async function unlinkPlayerContact(id: string): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase.from("player_contacts").delete().eq("id", id)

  updateTag("players")
  return { error: error?.message ?? null }
}

export async function createPlayerWithParent(
  playerData: TablesInsert<"players">,
  parent:
    | { mode: "existing"; contact_id: string }
    | { mode: "new"; first_name: string; last_name?: string | null; phone?: string | null; email?: string | null }
): Promise<{ data: Tables<"players"> | null; error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  let contactId: string

  if (parent.mode === "new") {
    const { data: contact, error: contactErr } = await supabase
      .from("contacts")
      .insert({
        first_name: parent.first_name || null,
        last_name: parent.last_name || null,
        phone: parent.phone ?? null,
        email: parent.email ?? null,
        contact_type: "parent",
        marketing_consent: "none",
      })
      .select("id")
      .single()
    if (contactErr) return { data: null, error: contactErr.message }
    contactId = contact.id
  } else {
    contactId = parent.contact_id
  }

  const { data: player, error: playerErr } = await supabase
    .from("players")
    .insert(playerData)
    .select()
    .single()
  if (playerErr) return { data: null, error: playerErr.message }

  await supabase.from("player_contacts").insert({
    player_id: player.id,
    contact_id: contactId,
    relationship: "guardian",
    is_primary: true,
    is_emergency: false,
  })

  updateTag("players")
  updateTag("contacts")
  return { data: player, error: null }
}

// ─── Merge duplicates ─────────────────────────────────────────────────────────

export type PlayerMergeOption = {
  id: string
  name: string
  dob: string | null
  club: string | null
  createdAt: string
  eventCount: number
  parents: { name: string; email: string | null; phone: string | null }[]
}

export async function searchPlayersForMerge(excludeId: string, query: string): Promise<PlayerMergeOption[]> {
  await requireAdmin()
  const q = query.replace(/[%,()*]/g, " ").trim()
  if (q.length < 2) return []
  const parts = q.split(/\s+/)
  let req = serviceClient
    .from("players")
    .select("id, first_name, last_name, dob, current_club, created_at, player_contacts(is_primary, contacts(first_name, last_name, email, phone)), event_participants(id)")
    .is("archived_at", null)
    .neq("id", excludeId)
  // Match on first name or last name, or both when a full name is typed
  req = parts.length > 1
    ? req.ilike("first_name", `%${parts[0]}%`).ilike("last_name", `%${parts.slice(1).join(" ")}%`)
    : req.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`)
  const { data } = await req.order("first_name").limit(15)
  return (data ?? []).map((p) => ({
    id: p.id,
    name: [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unnamed player",
    dob: p.dob,
    club: p.current_club,
    createdAt: p.created_at,
    eventCount: p.event_participants?.length ?? 0,
    parents: (p.player_contacts ?? [])
      .slice()
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
      .flatMap((pc) => pc.contacts ? [{
        name: [pc.contacts.first_name, pc.contacts.last_name].filter(Boolean).join(" ") || "Unnamed",
        email: pc.contacts.email,
        phone: pc.contacts.phone,
      }] : []),
  }))
}

export async function mergePlayers(
  keepId: string,
  duplicateId: string
): Promise<{ error: string | null; result?: MergeResult }> {
  await requireAdmin()
  const user = await getAuthUser()
  try {
    const result = await mergePlayersCore(serviceClient, keepId, duplicateId, user?.id ?? null)
    for (const tag of ["players", "contacts", "leads", "events", "invoices", "assessments", "tasks"]) updateTag(tag)
    return { error: null, result }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Merge failed" }
  }
}

export type PlayerLinkOption = {
  id: string
  name: string
  birthYear: number | null
  club: string | null
  parents: string[]
}

// Used by "Link player" on a contact: find a player by name, club or ID
export async function searchPlayersForLink(query: string): Promise<PlayerLinkOption[]> {
  await requireAdmin()
  const raw = query.replace(/[%,()*]/g, " ").trim()
  if (raw.length < 2) return []
  const words = raw.toLowerCase().split(/\s+/)
  const idFilter = idPrefixFilter(raw)

  const orParts = [`first_name.ilike.%${words[0]}%`, `last_name.ilike.%${words[0]}%`, `current_club.ilike.%${words[0]}%`]
  if (idFilter) orParts.push(idFilter)

  const { data } = await serviceClient
    .from("players")
    .select("id, first_name, last_name, birth_year, current_club, player_contacts(is_primary, contacts(first_name, last_name))")
    .is("archived_at", null)
    .or(orParts.join(","))
    .order("first_name")
    .limit(30)

  return (data ?? [])
    .filter((p) => {
      if (idMatches(p.id, raw)) return true
      const combined = [p.first_name, p.last_name, p.current_club].filter(Boolean).join(" ").toLowerCase()
      return words.every((w) => combined.includes(w))
    })
    .slice(0, 10)
    .map((p) => ({
      id: p.id,
      name: [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unnamed player",
      birthYear: p.birth_year,
      club: p.current_club,
      parents: (p.player_contacts ?? [])
        .slice()
        .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
        .flatMap((pc) => pc.contacts ? [[pc.contacts.first_name, pc.contacts.last_name].filter(Boolean).join(" ")] : []),
    }))
}
