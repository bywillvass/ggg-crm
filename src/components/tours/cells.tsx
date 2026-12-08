"use client"

import { useState, useTransition, type ReactNode } from "react"
import { toast } from "sonner"
import { cn } from "cn"

type Result = Promise<{ error: string | null }>

// Runs a save action and reports errors; the action revalidates the page itself
export function useSaver() {
  const [pending, start] = useTransition()
  function save(action: () => Result) {
    start(async () => {
      const r = await action()
      if (r.error) toast.error(r.error)
    })
  }
  return { save, pending }
}

const cellBase =
  "w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 py-1 text-sm outline-none hover:border-gray-200 focus:border-[#C9A227] focus:bg-white"

// Text/number/date input that keeps a draft while focused and saves on blur or Enter
function DraftInput({
  value,
  onCommit,
  type = "text",
  placeholder,
  className,
  align,
  step,
}: {
  value: string
  onCommit: (v: string) => void
  type?: "text" | "number" | "date" | "email" | "tel"
  placeholder?: string
  className?: string
  align?: "right"
  step?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  function commit() {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }
  return (
    <input
      type={type}
      step={step}
      value={draft ?? value}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
        if (e.key === "Escape") { setDraft(null); (e.target as HTMLInputElement).blur() }
      }}
      className={cn(cellBase, align === "right" && "text-right tabular-nums", className)}
    />
  )
}

export function TextCell({ value, onSave, placeholder, className }: {
  value: string | null | undefined
  onSave: (v: string | null) => void
  placeholder?: string
  className?: string
}) {
  return <DraftInput value={value ?? ""} placeholder={placeholder} className={className} onCommit={(v) => onSave(v.trim() || null)} />
}

export function NumberCell({ value, onSave, placeholder, className, nullable = true, step }: {
  value: number | null | undefined
  onSave: (v: number | null) => void
  placeholder?: string
  className?: string
  nullable?: boolean
  step?: string
}) {
  return (
    <DraftInput
      type="number"
      step={step}
      align="right"
      value={value == null ? "" : String(value)}
      placeholder={placeholder}
      className={className}
      onCommit={(v) => {
        const t = v.trim()
        if (!t) return onSave(nullable ? null : 0)
        const n = Number(t)
        if (Number.isFinite(n)) onSave(n)
        else toast.error("Enter a number")
      }}
    />
  )
}

// Edits dollars, stores cents
export function MoneyCell({ cents, onSave, placeholder, nullable = true }: {
  cents: number | null | undefined
  onSave: (cents: number | null) => void
  placeholder?: string
  nullable?: boolean
}) {
  return (
    <NumberCell
      value={cents == null ? null : cents / 100}
      placeholder={placeholder}
      nullable={nullable}
      step="0.01"
      onSave={(v) => onSave(v == null ? null : Math.round(v * 100))}
    />
  )
}

export function DateCell({ value, onSave }: { value: string | null | undefined; onSave: (v: string | null) => void }) {
  return <DraftInput type="date" value={value ?? ""} onCommit={(v) => onSave(v || null)} />
}

export function SelectCell<T extends string>({ value, options, onSave, placeholder = "-", labels, className }: {
  value: T | null | undefined
  options: readonly T[]
  onSave: (v: T | null) => void
  placeholder?: string
  labels?: Partial<Record<T, string>>
  className?: string
}) {
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onSave((e.target.value || null) as T | null)}
      className={cn(cellBase, "cursor-pointer pr-5", !value && "text-gray-400", className)}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o} value={o}>{labels?.[o] ?? o}</option>)}
    </select>
  )
}

// ─── Layout helpers ──────────────────────────────────────────────────────────

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return (
    <th className={cn("px-2 py-2 text-xs font-medium text-gray-500 whitespace-nowrap", right ? "text-right" : "text-left", className)}>
      {children}
    </th>
  )
}

export function Td({ children, right, className, title }: { children?: ReactNode; right?: boolean; className?: string; title?: string }) {
  return (
    <td title={title} className={cn("px-1 py-0.5 align-middle text-sm", right && "text-right tabular-nums px-2", className)}>
      {children}
    </td>
  )
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto rounded-lg border bg-white">{children}</div>
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border bg-white px-3 py-2">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={cn("text-lg font-semibold tabular-nums", tone === "good" && "text-green-700", tone === "bad" && "text-red-600")}>{value}</div>
      {sub && <div className="text-xs text-gray-400">{sub}</div>}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mt-6 mb-2 first:mt-0">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-[#0C0F4C]">{children}</h3>
      {action}
    </div>
  )
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
