'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Mientras haya un reel en marcha, vuelve a leer la lista cada tanto. Se corta solo al salir de la pantalla. No dibuja nada. */
export const PERIODO_LISTA_MS = 8000

export function AutoRefrescar({ activo }: { activo: boolean }) {
  const router = useRouter()
  useEffect(() => {
    if (!activo) return
    const t = setInterval(() => router.refresh(), PERIODO_LISTA_MS)
    return () => clearInterval(t)
  }, [activo, router])
  return null
}
