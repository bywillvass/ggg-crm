"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Copy, Check } from "lucide-react"
import { shortId } from "@/lib/id-search"

// Short ID shown on profile pages; click copies the full ID.
// Either form can be pasted into the link search.
export function RecordId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      setCopied(true)
      toast.success("ID copied")
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Couldn't copy ID")
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={`Full ID: ${id} (click to copy)`}
      className="inline-flex items-center gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-mono text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-700"
    >
      ID {shortId(id)}
      {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
    </button>
  )
}
