"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { format } from "date-fns"
import { Phone, Mail, Archive, Edit2, Check, UserPlus, Eye, Trash2, FileText, Download, Merge } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { ActivityTimeline } from "@/components/shared/ActivityTimeline"
import { AddActivityDialog } from "@/components/shared/AddActivityDialog"
import { AddTaskDialog } from "@/components/shared/AddTaskDialog"
import { TaskList } from "@/components/shared/TaskList"
import {
  updatePlayer,
  archivePlayer,
  linkPlayerContact,
  unlinkPlayerContact,
  type PlayerDetail as PlayerDetailType,
} from "@/app/(app)/players/actions"
import { completeTask, deleteTask } from "@/app/(app)/tasks/actions"
import { OneOffEmailDialog } from "@/components/email/OneOffEmailDialog"
import type { EmailTemplateRow } from "@/app/(app)/email/actions"
import {
  getPlayerDocuments,
  getDocumentSignedUrl,
  deleteDocument,
  type PlayerDocumentRow,
} from "@/app/(app)/documents/actions"
import { DocumentViewer } from "@/components/shared/DocumentViewer"
import { MergePlayerDialog } from "@/components/players/MergePlayerDialog"
import { RecordId } from "@/components/shared/RecordId"
import { LinkSearchPicker } from "@/components/shared/LinkSearchPicker"
import { searchContactsForLink, type ContactLinkOption } from "@/app/(app)/contacts/actions"
import { Select } from "@/components/ui/select"
import { cn } from "cn"
import type { Database } from "@/lib/database.types"
import {
  createAssessment,
  listEventsForSelect,
  type EventSelectItem,
} from "@/app/(app)/assessments/actions"

type AssessmentRec = Database["public"]["Enums"]["assessment_recommendation"]

const TABS = ["Profile", "Guardians", "Events", "Invoices", "Documents", "Assessments", "Timeline", "Tasks"] as const
type Tab = (typeof TABS)[number]

function recBadge(rec: AssessmentRec | null) {
  if (rec === "select") return <Badge variant="success">Select</Badge>
  if (rec === "monitor") return <Badge variant="warning">Monitor</Badge>
  if (rec === "not_yet") return <Badge variant="destructive">Not yet</Badge>
  return null
}

function statusVariant(status: string): "success" | "secondary" | "default" {
  if (status === "active") return "success"
  if (status === "prospect") return "secondary"
  return "default"
}

function participantBadge(status: string): "success" | "warning" | "destructive" | "secondary" | "default" {
  if (status === "confirmed" || status === "attended") return "success"
  if (status === "waitlisted") return "warning"
  if (status === "no_show" || status === "declined" || status === "cancelled") return "destructive"
  return "secondary"
}

export function PlayerDetail({ player: initial, templates = [] }: { player: PlayerDetailType; templates?: EmailTemplateRow[] }) {
  const router = useRouter()
  const [player] = useState(initial)
  const [activeTab, setActiveTab] = useState<Tab>("Profile")
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({
    first_name: player.first_name ?? "",
    last_name: player.last_name ?? "",
    birth_year: player.birth_year ?? null as number | null,
    dob: player.dob ?? "",
    position: player.position ?? "",
    secondary_position: player.secondary_position ?? "",
    current_club: player.current_club ?? "",
    level: player.level ?? "",
    state: player.state ?? "",
    suburb: player.suburb ?? "",
    gender: player.gender ?? "",
    preferred_foot: player.preferred_foot ?? "",
    status: player.status,
    notes: player.notes ?? "",
    medical_alerts: player.medical_alerts ?? "",
    dietary_notes: player.dietary_notes ?? "",
    eligibility_notes: player.eligibility_notes ?? "",
  })
  const [saving, setSaving] = useState(false)
  const [addActivityOpen, setAddActivityOpen] = useState(false)
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [linkGuardianOpen, setLinkGuardianOpen] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [emailContact, setEmailContact] = useState<{ id: string; name: string; email: string | null; unsubscribed_at?: string | null } | null>(null)
  const [linkForm, setLinkForm] = useState({ relationship: "parent", is_primary: false, is_emergency: false })
  const [linkContact, setLinkContact] = useState<ContactLinkOption | null>(null)
  const [playerDocs, setPlayerDocs] = useState<PlayerDocumentRow[] | null>(null)
  const fetchingDocsRef = useRef(false)
  const [viewerDoc, setViewerDoc] = useState<{ url: string; fileName: string; mimeType: string | null } | null>(null)

  // Assessment add dialog
  const [showAddAssessment, setShowAddAssessment] = useState(false)
  const [assessmentEvents, setAssessmentEvents] = useState<EventSelectItem[]>([])
  const [assessmentForm, setAssessmentForm] = useState({
    event_id: "",
    position_played: "",
    technical: "",
    tactical: "",
    physical: "",
    mental: "",
    overall: "",
    recommendation: "" as AssessmentRec | "",
    strengths: "",
    improvements: "",
    notes: "",
  })
  const [savingAssessment, setSavingAssessment] = useState(false)
  const loadingEventsRef = useRef(false)

  async function openAddAssessment() {
    if (!loadingEventsRef.current && assessmentEvents.length === 0) {
      loadingEventsRef.current = true
      const events = await listEventsForSelect()
      setAssessmentEvents(events)
    }
    setAssessmentForm({
      event_id: "",
      position_played: "",
      technical: "",
      tactical: "",
      physical: "",
      mental: "",
      overall: "",
      recommendation: "",
      strengths: "",
      improvements: "",
      notes: "",
    })
    setShowAddAssessment(true)
  }

  function parseScore(val: string): number | null {
    const n = parseInt(val)
    if (isNaN(n)) return null
    return Math.max(1, Math.min(10, n))
  }

  async function handleSaveAssessment() {
    if (!assessmentForm.event_id) return toast.error("Select an event")
    setSavingAssessment(true)
    const { error } = await createAssessment({
      player_id: player.id,
      event_id: assessmentForm.event_id,
      position_played: assessmentForm.position_played || null,
      technical: parseScore(assessmentForm.technical),
      tactical: parseScore(assessmentForm.tactical),
      physical: parseScore(assessmentForm.physical),
      mental: parseScore(assessmentForm.mental),
      overall: parseScore(assessmentForm.overall),
      recommendation: (assessmentForm.recommendation as AssessmentRec) || null,
      strengths: assessmentForm.strengths || null,
      improvements: assessmentForm.improvements || null,
      notes: assessmentForm.notes || null,
    })
    setSavingAssessment(false)
    if (error) {
      toast.error(error)
    } else {
      toast.success("Assessment saved")
      setShowAddAssessment(false)
      router.refresh()
    }
  }

  async function handleSave() {
    setSaving(true)
    const result = await updatePlayer(player.id, {
      first_name: editForm.first_name || null,
      last_name: editForm.last_name || null,
      birth_year: editForm.birth_year,
      dob: editForm.dob || null,
      position: editForm.position || null,
      secondary_position: editForm.secondary_position || null,
      current_club: editForm.current_club || null,
      level: editForm.level || null,
      state: editForm.state || null,
      suburb: editForm.suburb || null,
      gender: editForm.gender || null,
      preferred_foot: editForm.preferred_foot || null,
      status: editForm.status,
      notes: editForm.notes || null,
      medical_alerts: editForm.medical_alerts || null,
      dietary_notes: editForm.dietary_notes || null,
      eligibility_notes: editForm.eligibility_notes || null,
    })
    setSaving(false)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success("Player updated")
      setEditing(false)
      router.refresh()
    }
  }

  async function handleArchive() {
    if (!confirm("Archive this player?")) return
    const result = await archivePlayer(player.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success("Player archived")
      router.push("/players")
    }
  }

  async function handleLinkGuardian(e: React.FormEvent) {
    e.preventDefault()
    if (!linkContact) return
    const result = await linkPlayerContact(
      player.id,
      linkContact.id,
      linkForm.relationship,
      linkForm.is_primary,
      linkForm.is_emergency
    )
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success("Guardian linked")
      setLinkGuardianOpen(false)
      setLinkContact(null)
      router.refresh()
    }
  }

  async function handleUnlink(id: string) {
    if (!confirm("Remove this guardian link?")) return
    const result = await unlinkPlayerContact(id)
    if (result.error) toast.error(result.error)
    else router.refresh()
  }

  async function handleCompleteTask(id: string) {
    const result = await completeTask(id)
    if (result.error) toast.error(result.error)
    else router.refresh()
  }

  async function handleDeleteTask(id: string) {
    if (!confirm("Delete this task?")) return
    const result = await deleteTask(id)
    if (result.error) toast.error(result.error)
    else router.refresh()
  }

  useEffect(() => {
    if (activeTab === "Documents" && playerDocs === null && !fetchingDocsRef.current) {
      fetchingDocsRef.current = true
      getPlayerDocuments(player.id)
        .then((docs) => setPlayerDocs(docs))
        .catch(() => setPlayerDocs([]))
    }
  }, [activeTab, playerDocs, player.id])

  async function handleViewDoc(filePath: string, fileName: string, mimeType: string | null) {
    const { url, error } = await getDocumentSignedUrl(filePath)
    if (error || !url) { toast.error(error ?? "Failed to get URL"); return }
    setViewerDoc({ url, fileName, mimeType })
  }

  async function handleDownloadAllPlayerDocs() {
    const a = document.createElement("a")
    a.href = `/api/documents/download?playerId=${player.id}`
    a.click()
  }

  async function handleDeleteDoc(docId: string) {
    if (!confirm("Delete this document?")) return
    const { error } = await deleteDocument(docId)
    if (error) { toast.error(error); return }
    toast.success("Document deleted")
    setPlayerDocs((prev) => prev?.filter((d) => d.id !== docId) ?? null)
  }

  const initials = `${(player.first_name ?? "?")[0]}${(player.last_name ?? "?")[0]}`.toUpperCase()

  const taskItems = (player.tasks ?? []).map((t) => ({
    ...t,
    contacts: null,
    players: null,
    leads: null,
    assigned_profile: null,
  }))

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-start gap-4">
        <div className="h-14 w-14 rounded-full bg-[#0C0F4C] text-white flex items-center justify-center text-lg font-bold shrink-0">
          {initials}
        </div>

        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-[#0C0F4C]">
            {player.first_name} {player.last_name}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {player.birth_year && <span className="text-sm text-gray-500">{player.birth_year}</span>}
            {player.position && <span className="text-sm text-gray-500">{player.position}</span>}
            {player.current_club && <span className="text-sm text-gray-500">{player.current_club}</span>}
            <Badge variant={statusVariant(player.status)}>{player.status}</Badge>
            <RecordId id={player.id} />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => setEditing(!editing)}>
            <Edit2 className="h-3.5 w-3.5 mr-1.5" />
            Edit
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMergeOpen(true)}>
            <Merge className="h-3.5 w-3.5 mr-1.5" />
            Merge duplicate
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleArchive}
            className="text-red-600 hover:text-red-700"
          >
            <Archive className="h-3.5 w-3.5 mr-1.5" />
            Archive
          </Button>
        </div>
      </div>

      {player.player_contacts.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {player.player_contacts.map((pc) => {
            const c = pc.contacts
            if (!c) return null
            const waNumber = c.phone?.replace(/\D/g, "")
            return (
              <div key={pc.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium text-gray-700">{c.first_name} {c.last_name}</span>
                <span className="text-xs text-gray-400">{pc.relationship}</span>
                {c.phone && (
                  <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-blue-600 hover:underline">
                    <Phone className="h-3.5 w-3.5" />
                    {c.phone}
                  </a>
                )}
                {c.phone && waNumber && (
                  <a
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-green-600 hover:underline"
                  >
                    WhatsApp
                  </a>
                )}
                {c.email && (
                  <button
                    onClick={() => setEmailContact({ id: pc.contact_id, name: `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim(), email: c.email, unsubscribed_at: c.unsubscribed_at })}
                    className="flex items-center gap-1 text-blue-600 hover:underline text-sm"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px",
              activeTab === tab
                ? "border-[#C9A227] text-[#C9A227]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "Profile" && (
        <div className="rounded-lg border bg-white p-4 space-y-4">
          {editing ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>First name</Label>
                  <Input value={editForm.first_name} onChange={(e) => setEditForm((f) => ({ ...f, first_name: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Last name</Label>
                  <Input value={editForm.last_name} onChange={(e) => setEditForm((f) => ({ ...f, last_name: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Birth year</Label>
                  <Input
                    type="number"
                    value={editForm.birth_year ?? ""}
                    onChange={(e) => setEditForm((f) => ({ ...f, birth_year: e.target.value ? parseInt(e.target.value) : null }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Date of birth</Label>
                  <Input
                    type="date"
                    value={editForm.dob}
                    onChange={(e) => setEditForm((f) => ({ ...f, dob: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Position</Label>
                  <Input value={editForm.position} onChange={(e) => setEditForm((f) => ({ ...f, position: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Secondary position</Label>
                  <Input value={editForm.secondary_position} onChange={(e) => setEditForm((f) => ({ ...f, secondary_position: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Club</Label>
                  <Input value={editForm.current_club} onChange={(e) => setEditForm((f) => ({ ...f, current_club: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Level</Label>
                  <Input value={editForm.level} onChange={(e) => setEditForm((f) => ({ ...f, level: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>State</Label>
                  <Input value={editForm.state} onChange={(e) => setEditForm((f) => ({ ...f, state: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Gender</Label>
                  <Input value={editForm.gender} onChange={(e) => setEditForm((f) => ({ ...f, gender: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Preferred foot</Label>
                  <select
                    value={editForm.preferred_foot}
                    onChange={(e) => setEditForm((f) => ({ ...f, preferred_foot: e.target.value }))}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#C9A227]"
                  >
                    <option value="">Unknown</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                    <option value="both">Both</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#C9A227]"
                >
                  <option value="prospect">Prospect</option>
                  <option value="active">Active</option>
                  <option value="alumni">Alumni</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea value={editForm.notes} onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))} rows={2} />
              </div>
              <div className="space-y-1.5">
                <Label>Medical alerts</Label>
                <Textarea value={editForm.medical_alerts} onChange={(e) => setEditForm((f) => ({ ...f, medical_alerts: e.target.value }))} rows={2} />
              </div>
              <div className="space-y-1.5">
                <Label>Dietary notes</Label>
                <Textarea value={editForm.dietary_notes} onChange={(e) => setEditForm((f) => ({ ...f, dietary_notes: e.target.value }))} rows={2} />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSave} disabled={saving} className="bg-[#C9A227] hover:bg-[#b8911f] text-white">
                  <Check className="h-4 w-4 mr-1.5" />
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div><dt className="text-gray-500">Birth year</dt><dd className="font-medium">{player.birth_year ?? "-"}</dd></div>
              <div><dt className="text-gray-500">DOB</dt><dd className="font-medium">{player.dob ? format(new Date(player.dob), "d MMM yyyy") : "-"}</dd></div>
              <div><dt className="text-gray-500">Position</dt><dd className="font-medium">{player.position ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Secondary</dt><dd className="font-medium">{player.secondary_position ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Club</dt><dd className="font-medium">{player.current_club ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Level</dt><dd className="font-medium">{player.level ?? "-"}</dd></div>
              <div><dt className="text-gray-500">State</dt><dd className="font-medium">{player.state ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Gender</dt><dd className="font-medium">{player.gender ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Preferred foot</dt><dd className="font-medium">{player.preferred_foot ?? "-"}</dd></div>
              <div><dt className="text-gray-500">Status</dt><dd><Badge variant={statusVariant(player.status)}>{player.status}</Badge></dd></div>
              {player.notes && <div className="col-span-2"><dt className="text-gray-500">Notes</dt><dd className="whitespace-pre-wrap">{player.notes}</dd></div>}
              {player.medical_alerts && <div className="col-span-2"><dt className="text-gray-500 font-medium text-orange-600">Medical alerts</dt><dd className="text-orange-700 font-medium whitespace-pre-wrap">{player.medical_alerts}</dd></div>}
              {player.dietary_notes && <div className="col-span-2"><dt className="text-gray-500">Dietary notes</dt><dd className="whitespace-pre-wrap">{player.dietary_notes}</dd></div>}
              {player.eligibility_notes && <div className="col-span-2"><dt className="text-gray-500">Eligibility notes</dt><dd className="whitespace-pre-wrap">{player.eligibility_notes}</dd></div>}
            </dl>
          )}
        </div>
      )}

      {activeTab === "Guardians" && (
        <div className="space-y-3">
          <Button variant="outline" size="sm" onClick={() => setLinkGuardianOpen(true)}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Add guardian
          </Button>

          {player.player_contacts.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No guardians linked</p>
          ) : (
            <div className="space-y-2">
              {player.player_contacts.map((pc) => (
                <div key={pc.id} className="flex items-center justify-between rounded-lg border bg-white p-3">
                  <div>
                    <Link href={`/contacts/${pc.contact_id}`} className="font-medium text-[#0C0F4C] hover:underline">
                      {pc.contacts?.first_name} {pc.contacts?.last_name}
                    </Link>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-500">{pc.relationship}</span>
                      {pc.is_primary && <Badge variant="default" className="text-xs">Primary</Badge>}
                      {pc.is_emergency && <Badge variant="warning" className="text-xs">Emergency</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {pc.contacts?.phone && (
                      <a
                        href={`tel:${pc.contacts.phone}`}
                        className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {pc.contacts.phone}
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleUnlink(pc.id)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      x
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "Events" && (
        <div className="space-y-2">
          {player.event_participants.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No events</p>
          ) : (
            player.event_participants.map((ep) => (
              <div key={ep.id} className="flex items-center justify-between rounded-lg border bg-white p-3">
                <div>
                  {ep.events ? (
                    <Link href={`/events/${ep.event_id}`} className="font-medium text-sm text-[#0C0F4C] hover:underline">
                      {ep.events.title}
                    </Link>
                  ) : (
                    <p className="font-medium text-sm">Unknown event</p>
                  )}
                  {ep.events?.start_at && (
                    <p className="text-xs text-gray-500">{format(new Date(ep.events.start_at), "d MMM yyyy")}</p>
                  )}
                </div>
                <Badge variant={participantBadge(ep.status)}>{ep.status}</Badge>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "Documents" && (
        <div className="space-y-3">
          {viewerDoc && (
            <DocumentViewer
              url={viewerDoc.url}
              fileName={viewerDoc.fileName}
              mimeType={viewerDoc.mimeType}
              onClose={() => setViewerDoc(null)}
            />
          )}
          {playerDocs !== null && playerDocs.length > 0 && (
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={handleDownloadAllPlayerDocs}>
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Download all
              </Button>
            </div>
          )}
          {playerDocs === null ? (
            <p className="text-sm text-gray-400 py-4 text-center">Loading…</p>
          ) : playerDocs.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No documents on file</p>
          ) : (
            (() => {
              const groups = playerDocs.reduce<Record<string, { event: PlayerDocumentRow["events"]; docs: PlayerDocumentRow[] }>>(
                (acc, doc) => {
                  const key = doc.event_id ?? "_none"
                  if (!acc[key]) acc[key] = { event: doc.events, docs: [] }
                  acc[key].docs.push(doc)
                  return acc
                },
                {}
              )
              return Object.entries(groups).map(([key, group]) => (
                <div key={key} className="rounded-lg border bg-white overflow-hidden">
                  <div className="px-3 py-2 bg-gray-50 border-b text-xs font-medium text-gray-600 uppercase tracking-wider">
                    {group.event
                      ? `${group.event.title} · ${format(new Date(group.event.start_at), "d MMM yyyy")}`
                      : "No event"}
                  </div>
                  <div className="divide-y">
                    {group.docs.map((doc) => (
                      <div key={doc.id} className="flex items-center gap-3 px-3 py-2.5">
                        <FileText className="h-4 w-4 text-gray-400 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{doc.file_name}</p>
                          <p className="text-xs text-gray-500">{doc.document_types.name}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleViewDoc(doc.file_path, doc.file_name, doc.mime_type)}
                            title="View"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="text-gray-400 hover:text-red-500"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            })()
          )}
        </div>
      )}

      {activeTab === "Assessments" && (
        <div className="space-y-4">
          <Button variant="outline" size="sm" onClick={openAddAssessment}>
            Add assessment
          </Button>

          {/* Score trend (last 5 overall scores) */}
          {player.assessments.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-gray-500 font-medium">Overall trend (recent first):</span>
              {player.assessments.slice(0, 5).map((a) => {
                const color =
                  a.recommendation === "select" ? "bg-green-500 text-white" :
                  a.recommendation === "monitor" ? "bg-amber-400 text-white" :
                  a.recommendation === "not_yet" ? "bg-red-400 text-white" :
                  "bg-gray-200 text-gray-700"
                return (
                  <div
                    key={a.id}
                    className={cn("w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold", color)}
                    title={format(new Date(a.created_at), "d MMM yyyy")}
                  >
                    {a.overall ?? "?"}
                  </div>
                )
              })}
            </div>
          )}

          {player.assessments.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No assessments</p>
          ) : (
            <div className="space-y-2">
              {player.assessments.map((a) => (
                <div key={a.id} className="rounded-lg border bg-white p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-medium text-sm">{format(new Date(a.created_at), "d MMM yyyy")}</p>
                    {recBadge(a.recommendation)}
                  </div>
                  {a.overall !== null && (
                    <div className="flex gap-4 text-xs text-gray-600">
                      <span>Overall: <strong>{a.overall}</strong></span>
                      {a.technical !== null && <span>Technical: <strong>{a.technical}</strong></span>}
                      {a.tactical !== null && <span>Tactical: <strong>{a.tactical}</strong></span>}
                      {a.physical !== null && <span>Physical: <strong>{a.physical}</strong></span>}
                      {a.mental !== null && <span>Mental: <strong>{a.mental}</strong></span>}
                    </div>
                  )}
                  {a.notes && <p className="text-xs text-gray-500 mt-1">{a.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "Invoices" && (
        <div className="space-y-2">
          {(player.invoices ?? []).filter((i) => !i.voided_at).length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No invoices</p>
          ) : (
            <div className="rounded-lg border divide-y bg-white">
              {(player.invoices ?? []).filter((i) => !i.voided_at).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-gray-900">
                      {inv.number}
                      {inv.invoice_type && <span className="ml-2 text-gray-500 font-normal">{inv.invoice_type}{inv.traveller ? ` · ${inv.traveller}` : ""}</span>}
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {format(new Date(inv.issue_date), "d MMM yyyy")}
                      {inv.events && <> · <Link href={`/events/${inv.events.id}`} className="hover:underline">{inv.events.title}</Link></>}
                      {inv.xero_description && ` · ${inv.xero_description}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums">${(inv.total_cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2 })}</span>
                    <Badge variant={inv.status === "paid" ? "success" : inv.status === "check_xero" || inv.status === "part_paid" ? "warning" : "secondary"}>
                      {({ paid: "Paid", part_paid: "Part paid", sent: "Unpaid", check_xero: "Check Xero", draft: "Draft", overdue: "Overdue", void: "Void" } as const)[inv.status]}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "Timeline" && (
        <ActivityTimeline activities={player.activities ?? []} />
      )}

      {activeTab === "Tasks" && (
        <div className="space-y-3">
          <Button variant="outline" size="sm" onClick={() => setAddTaskOpen(true)}>
            Add task
          </Button>
          <TaskList
            tasks={taskItems}
            onComplete={handleCompleteTask}
            onDelete={handleDeleteTask}
          />
        </div>
      )}

      <AddActivityDialog
        open={addActivityOpen}
        onClose={() => setAddActivityOpen(false)}
        onSave={() => router.refresh()}
        playerId={player.id}
      />

      <AddTaskDialog
        open={addTaskOpen}
        onClose={() => setAddTaskOpen(false)}
        onSave={() => router.refresh()}
        playerId={player.id}
      />

      <Dialog open={linkGuardianOpen} onOpenChange={(o) => { if (!o) { setLinkGuardianOpen(false); setLinkContact(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add guardian</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleLinkGuardian} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Contact</Label>
              <LinkSearchPicker
                search={searchContactsForLink}
                selected={linkContact}
                onSelect={setLinkContact}
                linkedIds={player.player_contacts.map((pc) => pc.contact_id)}
                placeholder="Search by name, email, phone or ID..."
                noun="contact"
                renderDetails={(c) => [
                  c.email,
                  c.phone,
                  c.players.length ? `Parent of ${c.players.join(", ")}` : null,
                ].filter(Boolean).join(" · ") || "No email or phone"}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Relationship</Label>
              <select
                value={linkForm.relationship}
                onChange={(e) => setLinkForm((f) => ({ ...f, relationship: e.target.value }))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#C9A227]"
              >
                <option value="parent">Parent</option>
                <option value="guardian">Guardian</option>
                <option value="self">Self</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={linkForm.is_primary}
                  onChange={(e) => setLinkForm((f) => ({ ...f, is_primary: e.target.checked }))}
                />
                Primary
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={linkForm.is_emergency}
                  onChange={(e) => setLinkForm((f) => ({ ...f, is_emergency: e.target.checked }))}
                />
                Emergency
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkGuardianOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!linkContact} className="bg-[#C9A227] hover:bg-[#b8911f] text-white">Link guardian</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add assessment dialog */}
      <Dialog open={showAddAssessment} onOpenChange={setShowAddAssessment}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add assessment for {player.first_name} {player.last_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Event *</Label>
              <Select
                value={assessmentForm.event_id}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, event_id: e.target.value }))}
              >
                <option value="">Select event...</option>
                {assessmentEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} {ev.start_at ? `(${format(new Date(ev.start_at), "d MMM yyyy")})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Position played</Label>
              <Input
                value={assessmentForm.position_played}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, position_played: e.target.value }))}
                placeholder="e.g. Striker"
              />
            </div>
            <div>
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Scores (1–10)</div>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {(["technical", "tactical", "physical", "mental", "overall"] as const).map((field) => (
                  <div key={field} className="space-y-1">
                    <Label className="text-xs capitalize">{field}</Label>
                    <Input
                      type="number"
                      min="1"
                      max="10"
                      value={assessmentForm[field]}
                      onChange={(e) => setAssessmentForm((f) => ({ ...f, [field]: e.target.value }))}
                      placeholder="-"
                      className="text-center"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Recommendation</Label>
              <Select
                value={assessmentForm.recommendation}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, recommendation: e.target.value as AssessmentRec | "" }))}
              >
                <option value="">None</option>
                <option value="select">Select</option>
                <option value="monitor">Monitor</option>
                <option value="not_yet">Not yet</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Strengths</Label>
              <Textarea
                value={assessmentForm.strengths}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, strengths: e.target.value }))}
                rows={2}
                placeholder="Key strengths..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Areas for improvement</Label>
              <Textarea
                value={assessmentForm.improvements}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, improvements: e.target.value }))}
                rows={2}
                placeholder="Areas to work on..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                value={assessmentForm.notes}
                onChange={(e) => setAssessmentForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
                placeholder="Additional notes..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddAssessment(false)}>Cancel</Button>
            <Button
              onClick={handleSaveAssessment}
              disabled={savingAssessment}
              className="bg-[#C9A227] hover:bg-[#b8911f] text-white"
            >
              {savingAssessment ? "Saving..." : "Save assessment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MergePlayerDialog open={mergeOpen} onClose={() => setMergeOpen(false)} player={player} />

      {emailContact && (
        <OneOffEmailDialog
          open={!!emailContact}
          onClose={() => setEmailContact(null)}
          contactId={emailContact.id}
          contactName={emailContact.name}
          contactEmail={emailContact.email}
          contactUnsubscribedAt={emailContact.unsubscribed_at}
          playerId={player.id}
          templates={templates}
          onSent={() => setEmailContact(null)}
        />
      )}
    </div>
  )
}
