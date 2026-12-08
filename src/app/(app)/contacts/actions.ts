"use server"

import { unstable_cache, updateTag } from "next/cache"
import { requireAdmin } from "@/lib/auth/role"
import { createClient } from "@/lib/supabase/server"
import { serviceClient } from "@/lib/supabase/service"
import { idPrefixFilter, idMatches } from "@/lib/id-search"
import { phoneSearchKey, isPhoneQuery } from "@/lib/phone"
import type { Tables, TablesInsert, TablesUpdate, Database } from "@/lib/database.types"

type ConsentType = Database["public"]["Enums"]["consent_type"]
type LeadSource = Database["public"]["Enums"]["lead_source"]

export type ContactWithPlayers = Tables<"contacts"> & {
  player_contacts: { player_id: string }[]
}

const _cachedContacts = unstable_cache(
  async (): Promise<ContactWithPlayers[]> => {
    const { data } = await serviceClient
      .from("contacts")
      .select("*, player_contacts(player_id)")
      .is("archived_at", null)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true })
    return (data ?? []) as ContactWithPlayers[]
  },
  ["contacts"],
  { revalidate: 60, tags: ["contacts"] }
)

export async function listContacts(filters?: {
  tags?: string[]
  consent?: string
  unsubscribed?: boolean
  hasPlayers?: boolean
  source?: string
  search?: string
  archived?: boolean
}): Promise<ContactWithPlayers[]> {
  await requireAdmin()

  let results: ContactWithPlayers[]

  if (filters?.archived === true) {
    // Archived view needs all rows — skip cache
    const supabase = await createClient()
    const { data } = await supabase
      .from("contacts")
      .select("*, player_contacts(player_id)")
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true })
    results = (data ?? []) as ContactWithPlayers[]
  } else {
    results = await _cachedContacts()
  }

  if (filters?.search) {
    const s = filters.search.toLowerCase()
    results = results.filter((c) =>
      (c.first_name ?? "").toLowerCase().includes(s) ||
      (c.last_name ?? "").toLowerCase().includes(s) ||
      (c.email ?? "").toLowerCase().includes(s) ||
      (c.phone ?? "").toLowerCase().includes(s)
    )
  }

  if (filters?.consent) {
    results = results.filter((c) => c.marketing_consent === (filters.consent as ConsentType))
  }

  if (filters?.unsubscribed) {
    results = results.filter((c) => c.unsubscribed_at != null)
  }

  if (filters?.source) {
    results = results.filter((c) => c.source === (filters.source as LeadSource))
  }

  if (filters?.tags?.length) {
    results = results.filter((c) =>
      filters.tags!.some((t) => (c.tags ?? []).includes(t))
    )
  }

  if (filters?.hasPlayers) {
    results = results.filter((c) => c.player_contacts.length > 0)
  }

  return results
}

export type ContactDetail = Tables<"contacts"> & {
  player_contacts: (Tables<"player_contacts"> & { players: Tables<"players"> | null })[]
  leads: Tables<"leads">[]
  activities: Tables<"activities">[]
  tasks: Tables<"tasks">[]
  email_messages: (Pick<Tables<"email_messages">, "id" | "subject" | "status" | "sent_at"> & {
    email_campaigns: Pick<Tables<"email_campaigns">, "name"> | null
  })[]
}

export async function getContact(id: string): Promise<ContactDetail | null> {
  await requireAdmin()
  const supabase = await createClient()

  const { data } = await supabase
    .from("contacts")
    .select(`
      *,
      player_contacts(*, players(*)),
      leads(*),
      activities(*),
      tasks(*),
      email_messages(id, subject, status, sent_at, email_campaigns(name))
    `)
    .eq("id", id)
    .order("created_at", { referencedTable: "activities", ascending: false })
    .single()

  return data as ContactDetail | null
}

export async function createContact(
  input: TablesInsert<"contacts">
): Promise<{ data: Tables<"contacts"> | null; error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("contacts")
    .insert(input)
    .select()
    .single()

  updateTag("contacts")
  return { data, error: error?.message ?? null }
}

export async function updateContact(
  id: string,
  updates: TablesUpdate<"contacts">
): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from("contacts")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)

  updateTag("contacts")
  return { error: error?.message ?? null }
}

export async function archiveContact(id: string): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from("contacts")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)

  updateTag("contacts")
  return { error: error?.message ?? null }
}

export async function mergeContacts(
  masterId: string,
  duplicateId: string
): Promise<{ error: string | null }> {
  await requireAdmin()

  const tables = [
    "player_contacts",
    "leads",
    "activities",
    "tasks",
    "email_messages",
  ] as const

  for (const table of tables) {
    await serviceClient
      .from(table)
      .update({ contact_id: masterId } as never)
      .eq("contact_id", duplicateId)
  }

  await serviceClient
    .from("contacts")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", duplicateId)

  updateTag("contacts")
  return { error: null }
}

export async function addTagToContact(
  id: string,
  tag: string
): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { data: contact } = await supabase
    .from("contacts")
    .select("tags")
    .eq("id", id)
    .single()

  if (!contact) return { error: "Contact not found" }

  const tags = contact.tags ?? []
  if (tags.includes(tag)) return { error: null }

  const { error } = await supabase
    .from("contacts")
    .update({ tags: [...tags, tag] })
    .eq("id", id)

  updateTag("contacts")
  return { error: error?.message ?? null }
}

export async function removeTagFromContact(
  id: string,
  tag: string
): Promise<{ error: string | null }> {
  await requireAdmin()
  const supabase = await createClient()

  const { data: contact } = await supabase
    .from("contacts")
    .select("tags")
    .eq("id", id)
    .single()

  if (!contact) return { error: "Contact not found" }

  const { error } = await supabase
    .from("contacts")
    .update({ tags: (contact.tags ?? []).filter((t) => t !== tag) })
    .eq("id", id)

  updateTag("contacts")
  return { error: error?.message ?? null }
}

export async function searchContacts(
  query: string
): Promise<Pick<Tables<"contacts">, "id" | "first_name" | "last_name" | "email" | "phone">[]> {
  await requireAdmin()
  const supabase = await createClient()
  const q = query.trim()
  if (!q) return []
  const { data } = await supabase
    .from("contacts")
    .select("id, first_name, last_name, email, phone")
    .is("archived_at", null)
    .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%`)
    .limit(8)
  return (data ?? []) as Pick<Tables<"contacts">, "id" | "first_name" | "last_name" | "email" | "phone">[]
}

export type ContactLinkOption = {
  id: string
  name: string
  email: string | null
  phone: string | null
  players: string[]
}

// Used by "Add guardian" on a player: find a contact by name, email, phone or ID
export async function searchContactsForLink(query: string): Promise<ContactLinkOption[]> {
  await requireAdmin()
  const raw = query.replace(/[%,()*]/g, " ").trim()
  if (raw.length < 2) return []
  const words = raw.toLowerCase().split(/\s+/)
  const phoneKey = isPhoneQuery(raw) ? phoneSearchKey(raw) : ""
  const idFilter = idPrefixFilter(raw)

  const orParts = phoneKey.length >= 7
    ? [`phone_digits.ilike.%${phoneKey}%`]
    : [`first_name.ilike.%${words[0]}%`, `last_name.ilike.%${words[0]}%`, `email.ilike.%${words[0]}%`]
  if (idFilter) orParts.push(idFilter)

  const { data } = await serviceClient
    .from("contacts")
    .select("id, first_name, last_name, email, phone, player_contacts(players(first_name, last_name))")
    .is("archived_at", null)
    .or(orParts.join(","))
    .order("first_name")
    .limit(30)

  return (data ?? [])
    .filter((c) => {
      if (phoneKey.length >= 7 || idMatches(c.id, raw)) return true
      const combined = [c.first_name, c.last_name, c.email].filter(Boolean).join(" ").toLowerCase()
      return words.every((w) => combined.includes(w))
    })
    .slice(0, 10)
    .map((c) => ({
      id: c.id,
      name: [c.first_name, c.last_name].filter(Boolean).join(" ") || "Unnamed contact",
      email: c.email,
      phone: c.phone,
      players: (c.player_contacts ?? [])
        .flatMap((pc) => pc.players ? [[pc.players.first_name, pc.players.last_name].filter(Boolean).join(" ")] : []),
    }))
}
