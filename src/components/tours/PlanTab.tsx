"use client"

import { useState } from "react"
import { format } from "date-fns"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { addTourTask, updateTourTask, deleteTourTask, type TourData } from "@/app/(app)/tours/actions"
import { TASK_STATUSES, PRIORITIES } from "@/lib/tours/calc"
import type { Tables } from "@/lib/database.types"
import { cn } from "cn"
import { TextCell, SelectCell, Th, Td, TableWrap, SectionTitle, useSaver } from "./cells"

type Task = Tables<"tasks">

// Tasks completed from the main Tasks page only set done_at
export function taskStatus(t: Task) {
  return t.done_at ? "Done" : (t.status ?? "Pending")
}

export function isOverdue(t: Task) {
  if (taskStatus(t) === "Done" || !t.due_at) return false
  return new Date(t.due_at) < new Date(new Date().toDateString())
}

export function openTasks(tasks: Task[]) {
  return tasks
    .filter((t) => taskStatus(t) !== "Done")
    .sort((a, b) => {
      if (a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at)
      if (a.due_at) return -1
      if (b.due_at) return 1
      return (a.ref ?? "").localeCompare(b.ref ?? "", undefined, { numeric: true })
    })
}

function dueText(t: Task) {
  return t.due_at ? format(new Date(t.due_at), "yyyy-MM-dd") : t.due_label ?? ""
}

export function PlanTab({ data }: { data: TourData }) {
  const { save } = useSaver()
  const tourId = data.event.id
  const [newPhase, setNewPhase] = useState("")
  const sorted = data.tasks.slice().sort((a, b) => (a.ref ?? "").localeCompare(b.ref ?? "", undefined, { numeric: true }))
  const phases = [...new Set(sorted.map((t) => t.phase ?? "Other"))]

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">
        Due accepts a date (2027-01-31) or a label like &quot;Mid Dec&quot;. Only real dates can go overdue. These tasks also show on the main Tasks page.
      </p>
      {phases.map((phase) => (
        <div key={phase}>
          <SectionTitle action={
            <Button size="sm" variant="outline" onClick={() => save(() => addTourTask(tourId, phase))}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Task
            </Button>
          }>
            {phase}
          </SectionTitle>
          <TableWrap>
            <table className="w-full min-w-[1100px]">
              <thead className="border-b bg-gray-50">
                <tr>
                  <Th className="w-16">Ref</Th>
                  <Th className="w-32">Due</Th>
                  <Th>Task</Th>
                  <Th className="w-44">Owner</Th>
                  <Th className="w-32">Status</Th>
                  <Th className="w-24">Priority</Th>
                  <Th className="w-72">Notes</Th>
                  <Th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {sorted.filter((t) => (t.phase ?? "Other") === phase).map((t) => {
                  const overdue = isOverdue(t)
                  const status = taskStatus(t)
                  return (
                    <tr key={t.id} className={cn(overdue && "bg-red-50", status === "Done" && "text-gray-400")}>
                      <Td><TextCell value={t.ref} onSave={(v) => save(() => updateTourTask(tourId, t.id, { ref: v }))} /></Td>
                      <Td><TextCell value={dueText(t)} className={cn(overdue && "text-red-600 font-medium")} onSave={(v) => save(() => updateTourTask(tourId, t.id, { due: v }))} /></Td>
                      <Td><TextCell value={t.title} className={cn(status === "Done" && "line-through")} onSave={(v) => save(() => updateTourTask(tourId, t.id, { title: v ?? "Untitled" }))} /></Td>
                      <Td><TextCell value={t.owner} onSave={(v) => save(() => updateTourTask(tourId, t.id, { owner: v }))} /></Td>
                      <Td><SelectCell value={status as (typeof TASK_STATUSES)[number]} options={TASK_STATUSES} onSave={(v) => v && save(() => updateTourTask(tourId, t.id, { status: v }))} /></Td>
                      <Td>
                        <SelectCell
                          value={t.priority as (typeof PRIORITIES)[number] | null}
                          options={PRIORITIES}
                          className={cn(t.priority === "HIGH" && "font-semibold text-red-700")}
                          onSave={(v) => save(() => updateTourTask(tourId, t.id, { priority: v }))}
                        />
                      </Td>
                      <Td><TextCell value={t.notes} onSave={(v) => save(() => updateTourTask(tourId, t.id, { notes: v }))} /></Td>
                      <Td>
                        <button className="p-1 text-gray-300 hover:text-red-500" title="Delete task"
                          onClick={() => { if (confirm("Delete this task?")) save(() => deleteTourTask(tourId, t.id)) }}>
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
      ))}
      <div className="flex items-center gap-2 pt-4">
        <input
          value={newPhase}
          onChange={(e) => setNewPhase(e.target.value)}
          placeholder="New phase name"
          className="h-8 w-72 rounded-lg border px-2.5 text-sm outline-none focus:border-[#C9A227]"
        />
        <Button size="sm" variant="outline" disabled={!newPhase.trim()} onClick={() => { save(() => addTourTask(tourId, newPhase.trim())); setNewPhase("") }}>
          Add phase
        </Button>
      </div>
    </div>
  )
}
