"use client"

import { useState, useRef, type ReactNode } from "react"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { shortId } from "@/lib/id-search"

type Option = { id: string; name: string }

// Search box for picking a contact or player to link, by name or ID.
export function LinkSearchPicker<T extends Option>({
  search,
  selected,
  onSelect,
  renderDetails,
  linkedIds = [],
  placeholder,
  noun,
}: {
  search: (q: string) => Promise<T[]>
  selected: T | null
  onSelect: (option: T | null) => void
  renderDetails: (option: T) => ReactNode
  linkedIds?: string[]
  placeholder: string
  noun: string
}) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<T[]>([])
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)

  function runSearch(value: string) {
    setQuery(value)
    if (timer.current) clearTimeout(timer.current)
    const q = value.trim()
    if (q.length < 2) {
      seq.current++
      setResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    const mySeq = ++seq.current
    timer.current = setTimeout(async () => {
      const res = await search(q)
      if (mySeq !== seq.current) return
      setResults(res)
      setSearching(false)
    }, 250)
  }

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-[#C9A227] bg-[#C9A227]/5 px-3 py-2">
        <div className="min-w-0">
          <div className="text-sm font-medium text-gray-900 truncate">
            {selected.name} <span className="font-mono text-xs text-gray-400">#{shortId(selected.id)}</span>
          </div>
          <div className="text-xs text-gray-500 truncate">{renderDetails(selected)}</div>
        </div>
        <button type="button" onClick={() => onSelect(null)} className="text-gray-400 hover:text-gray-700" aria-label="Clear selection">
          <X className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => runSearch(e.target.value)}
          placeholder={placeholder}
          className="pl-8"
        />
      </div>
      {query.trim().length >= 2 && (
        <div className="rounded-md border divide-y max-h-64 overflow-y-auto">
          {searching && results.length === 0 ? (
            <div className="p-3 text-sm text-gray-400">Searching...</div>
          ) : results.length === 0 ? (
            <div className="p-3 text-sm text-gray-400">No {noun}s found</div>
          ) : (
            results.map((r) => {
              const linked = linkedIds.includes(r.id)
              return (
                <div key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">
                      {r.name} <span className="font-mono text-xs text-gray-400">#{shortId(r.id)}</span>
                    </div>
                    <div className="text-xs text-gray-500 truncate">{renderDetails(r)}</div>
                  </div>
                  {linked ? (
                    <span className="text-xs text-gray-400 shrink-0">Already linked</span>
                  ) : (
                    <Button type="button" size="sm" variant="outline" onClick={() => onSelect(r)}>Select</Button>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
