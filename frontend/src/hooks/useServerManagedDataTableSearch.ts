import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ReadonlyURLSearchParams } from 'next/navigation'

export function useServerManagedDataTableSearch({
  searchParams,
  updateParams,
  debounceMs = 700,
}: {
  searchParams: ReadonlyURLSearchParams
  updateParams: (updates: Record<string, string | undefined>, resetPage?: boolean) => void
  debounceMs?: number
}) {
  const searchTermFromUrl = useMemo(() => {
    return searchParams.get('searchTerm') || ''
  }, [searchParams])

  const [localSearchTerm, setLocalSearchTerm] = useState(searchTermFromUrl)
  const [syncedUrlTerm, setSyncedUrlTerm] = useState(searchTermFromUrl)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Keep the input in sync when the URL changes (back/forward, "clear all").
  // Adjusting state during render avoids an extra effect pass.
  if (syncedUrlTerm !== searchTermFromUrl) {
    setSyncedUrlTerm(searchTermFromUrl)
    setLocalSearchTerm(searchTermFromUrl)
  }

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [])

  const handleDebouncedSearchChange = useCallback(
    (value: string) => {
      setLocalSearchTerm(value)

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }

      debounceTimerRef.current = setTimeout(() => {
        updateParams({
          searchTerm: value || undefined,
        })
      }, debounceMs)
    },
    [updateParams, debounceMs],
  )

  return {
    searchTermFromUrl,
    localSearchTerm,
    handleDebouncedSearchChange,
  }
}
