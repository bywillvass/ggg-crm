import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database, Tables, TablesUpdate } from "../database.types"

// SERVER-SIDE ONLY. Merges a duplicate contact into the one being kept: every
// record pointing at the duplicate is repointed, blank fields on the keeper are
// filled from the duplicate, and the duplicate is archived (never deleted).

type Client = SupabaseClient<Database>

const FILLABLE_FIELDS = ["first_name", "last_name", "email", "phone", "suburb", "state", "contact_type", "source"] as const

// Tables whose contact_id can simply be repointed
const REPOINT_TABLES = ["leads", "activities", "tasks", "email_messages", "event_participants", "invoices"] as const

const blank = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "")
const fullName = (c: Pick<Tables<"contacts">, "first_name" | "last_name">) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || "Unnamed contact"

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data
}

async function one<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const data = await must(p)
  if (data == null) throw new Error("Contact not found")
  return data
}

export async function mergeContactsCore(db: Client, keepId: string, dupId: string): Promise<{ moved: Record<string, number> }> {
  if (keepId === dupId) throw new Error("Can't merge a contact into itself")
  const [keep, dup] = await Promise.all([
    one(db.from("contacts").select("*").eq("id", keepId).single()),
    one(db.from("contacts").select("*").eq("id", dupId).single()),
  ])
  if (keep.archived_at) throw new Error("The contact you're keeping is archived")
  const moved: Record<string, number> = {}

  // Player links are unique per player + contact
  const [keepLinks, dupLinks] = await Promise.all([
    one(db.from("player_contacts").select("*").eq("contact_id", keepId)),
    one(db.from("player_contacts").select("*").eq("contact_id", dupId)),
  ])
  moved.player_contacts = 0
  for (const d of dupLinks) {
    const k = keepLinks.find((l) => l.player_id === d.player_id)
    if (k) {
      await must(db.from("player_contacts").update({
        is_primary: k.is_primary || d.is_primary,
        is_emergency: k.is_emergency || d.is_emergency,
      }).eq("id", k.id))
      await must(db.from("player_contacts").delete().eq("id", d.id))
    } else {
      await must(db.from("player_contacts").update({ contact_id: keepId }).eq("id", d.id))
    }
    moved.player_contacts++
  }

  for (const table of REPOINT_TABLES) {
    const rows = await one(db.from(table).update({ contact_id: keepId }).eq("contact_id", dupId).select("id"))
    moved[table] = rows.length
  }
  for (const col of ["travelling_parent_id", "extra_parent_id"] as const) {
    const rows = await one(db.from("tour_entries").update({ [col]: keepId } as TablesUpdate<"tour_entries">).eq(col, dupId).select("participant_id"))
    moved[`tour ${col.replace(/_id$/, "").replace(/_/g, " ")}`] = rows.length
  }

  // Archive the duplicate first so its email is free to move across
  const now = new Date().toISOString()
  const mergedNote = `Merged into ${fullName(keep)} (${keepId}) on ${now.slice(0, 10)}`
  await must(db.from("contacts").update({
    archived_at: now,
    email: null,
    notes: blank(dup.notes) ? `${mergedNote}${dup.email ? `. Email was ${dup.email}` : ""}` : `${dup.notes}\n\n${mergedNote}`,
  }).eq("id", dupId))

  const patch: TablesUpdate<"contacts"> = {}
  for (const f of FILLABLE_FIELDS) if (blank(keep[f]) && !blank(dup[f])) (patch as Record<string, unknown>)[f] = dup[f]
  if (dup.tags?.length) patch.tags = [...new Set([...(keep.tags ?? []), ...dup.tags])]
  if (!blank(dup.notes)) patch.notes = blank(keep.notes) ? dup.notes : `${keep.notes}\n\n${dup.notes}`
  if (Object.keys(patch).length) await must(db.from("contacts").update(patch).eq("id", keepId))

  return { moved }
}
