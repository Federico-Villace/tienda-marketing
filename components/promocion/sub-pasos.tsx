'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { Parte } from '@/lib/promocion/partes-placa'
import { anteriorParte, siguienteParte } from '@/lib/promocion/partes-placa'
import { BarraAccion } from '@/components/ui/barra-accion'
import { boton, botonPrincipal, MotivoFalta } from './ui'

export type ParteVista = { id: Parte; nombre: string; faltas: readonly string[] }

/**
 * Cambia de parte SIN perder lo escrito: primero espera a `antes` (guardar lo pendiente; si devuelve false, no cambia) y deja pasar un
 * solo cambio a la vez, así que un doble click no salta dos partes. Navegar entre partes no gasta ni escribe nada por sí mismo.
 */
export function usarCambioDeParte(antes: (() => Promise<boolean>) | undefined, alCambiar: (p: Parte) => void) {
  const [ocupado, setOcupado] = useState(false)
  const enCurso = useRef(false)
  async function ir(p: Parte) {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    try {
      if (antes && !(await antes())) return
      alCambiar(p)
    } finally {
      enCurso.current = false
      setOcupado(false)
    }
  }
  return { ir, ocupado }
}

/**
 * Deja la parte en la URL (`?parte=`) para poder recargar o compartir el link, y para que el stepper del celu diga en cuál estás.
 * replaceState no navega ni vuelve a pedir la página: Next lo integra con useSearchParams. También corrige el link viejo que no traía parte.
 */
export function usarParteEnLaUrl(parte: Parte) {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('parte') === parte) return
    q.set('parte', parte)
    window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`)
  }, [parte])
}

/** El mini stepper de las partes: todas se pueden tocar, porque mirar otra parte es gratis. */
export function IndicePartes({ partes, actual, ir, ocupado }: { partes: readonly ParteVista[]; actual: Parte; ir: (p: Parte) => void; ocupado: boolean }) {
  return (
    <nav aria-label="Partes de este paso">
      <ol className="flex flex-wrap gap-x-1 gap-y-2">
        {partes.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              aria-current={p.id === actual ? 'step' : undefined}
              disabled={ocupado}
              onClick={() => p.id !== actual && ir(p.id)}
              className={`flex min-h-11 items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm ${p.id === actual ? 'border-(--color-ok) font-semibold' : 'border-(--color-borde) hover:opacity-70'}`}
            >
              <span className="font-mono text-xs tabular-nums">{i + 1}</span> {p.nombre}
              {p.faltas.length > 0 && p.id !== actual && <span className="sr-only"> (falta algo)</span>}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * Anterior y Siguiente. Siguiente se apaga mientras falte algo en la parte actual y dice qué. En la primera parte Anterior vuelve al paso
 * anterior (`anteriorHref`); en la última no hay Siguiente y van las acciones de la pantalla (`children`).
 */
export function BarraPartes({ partes, actual, ir, ocupado, anteriorHref, children }: { partes: readonly ParteVista[]; actual: Parte; ir: (p: Parte) => void; ocupado: boolean; anteriorHref: string | null; children?: ReactNode }) {
  const ids = partes.map((p) => p.id)
  const antes = anteriorParte(ids, actual)
  const despues = siguienteParte(ids, actual)
  const faltas = partes.find((p) => p.id === actual)?.faltas ?? []
  return (
    <BarraAccion>
        {antes ? (
          <button type="button" className={boton} disabled={ocupado} onClick={() => ir(antes)}>
            ← Anterior
          </button>
        ) : anteriorHref ? (
          <Link href={anteriorHref} className={boton}>
            ← Anterior
          </Link>
        ) : null}
        {despues && (
          <button type="button" className={botonPrincipal} disabled={ocupado || faltas.length > 0} aria-describedby={faltas.length > 0 ? 'parte-faltas' : undefined} onClick={() => ir(despues)}>
            Siguiente →
          </button>
        )}
        {!despues && children}
        {despues && faltas.length > 0 && (
          <div className="basis-full">
            <MotivoFalta faltas={faltas} id="parte-faltas" />
          </div>
        )}
    </BarraAccion>
  )
}
