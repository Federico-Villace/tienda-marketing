'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { motivoFalta } from '@/lib/promocion/faltantes'

/** Estilos compartidos de los pasos (los mismos que usa /creativos). */
// Todo lo que se toca mide al menos 44px (min-h-11) y los campos usan 16px en el celu: con menos, el iPhone hace zoom al escribir.
export const campo = 'mt-1 block min-h-11 w-full scroll-mb-28 rounded-md border border-(--color-borde) bg-transparent px-3 py-2 text-base disabled:opacity-60 sm:px-2 sm:py-1.5 sm:text-sm'
export const boton =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-(--color-borde) px-3 py-1.5 text-sm hover:opacity-70 disabled:cursor-not-allowed disabled:opacity-50'
export const botonPrincipal =
  'inline-flex min-h-11 items-center justify-center rounded-md border border-(--color-ok) px-4 py-2 text-sm font-semibold hover:opacity-70 disabled:cursor-not-allowed disabled:border-(--color-borde) disabled:opacity-50'
export const tarjetaOpcion =
  'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-(--color-borde) px-3 py-2.5 text-sm has-[:checked]:border-(--color-ok) has-[:focus-visible]:outline-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60'

/**
 * El título del paso: una pregunta y una leyenda de una línea. Al llegar al paso el foco
 * va al título, así quien usa lector de pantalla o teclado sabe dónde está.
 */
export function TituloPaso({ numero, pregunta, leyenda }: { numero: number; pregunta: string; leyenda: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [numero])
  return (
    <header className="mb-4">
      <h2 ref={ref} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none focus-visible:underline">
        {pregunta}
      </h2>
      <p className="mt-1 text-sm text-(--color-tenue)">{leyenda}</p>
    </header>
  )
}

/** Un error o aviso para quien lo necesita ya: role="alert" interrumpe, role="status" espera. */
export function Alerta({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-md border border-(--color-falta) px-3 py-2 text-sm">
      {children}
    </p>
  )
}

export function Estado({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-md border border-(--color-aviso) px-3 py-2 text-sm text-(--color-aviso)">
      {children}
    </p>
  )
}

type Resultado = { ok: boolean; status?: number; error?: string; errores?: string[] }

/**
 * Corre UNA acción a la vez (un doble click no manda dos pedidos) y deja a mano los errores en
 * castellano y si fue un conflicto (409: otra persona cambió la promoción).
 */
export function usarAccion() {
  const router = useRouter()
  const [cargando, setCargando] = useState(false)
  const [errores, setErrores] = useState<string[]>([])
  const [conflicto, setConflicto] = useState(false)
  const enCurso = useRef(false)

  async function correr<R extends Resultado>(accion: () => Promise<R>): Promise<(R & { ok: true }) | null> {
    if (enCurso.current) return null
    enCurso.current = true
    setCargando(true)
    setErrores([])
    setConflicto(false)
    const r = await accion()
    enCurso.current = false
    setCargando(false)
    if (!r.ok) {
      setErrores(r.errores && r.errores.length > 0 ? r.errores : [r.error ?? 'No se pudo completar la acción.'])
      setConflicto(r.status === 409)
      return null
    }
    return r as R & { ok: true }
  }

  return { cargando, errores, conflicto, correr, recargar: () => router.refresh() }
}

export function ListaErrores({ errores, conflicto, alRecargar }: { errores: readonly string[]; conflicto: boolean; alRecargar: () => void }) {
  if (errores.length === 0) return null
  return (
    <Alerta>
      {errores.map((e) => (
        <span key={e} className="block">
          {e}
        </span>
      ))}
      {conflicto && (
        <button type="button" className={`${boton} mt-2`} onClick={alRecargar}>
          Recargar
        </button>
      )}
    </Alerta>
  )
}

/** El asterisco de lo obligatorio. Es solo visual: para el lector de pantalla el campo lleva `aria-required`. Va al lado de la etiqueta, no adentro. */
export function Obligatorio() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-(--color-falta)">
      *
    </span>
  )
}

/** La leyenda de arriba del formulario: explica el asterisco una sola vez. */
export function LeyendaObligatorios() {
  return (
    <p className="mb-4 text-xs text-(--color-tenue)">
      Lo marcado con <span aria-hidden="true" className="text-(--color-falta)">*</span>
      <span className="sr-only">asterisco</span> es obligatorio.
    </p>
  )
}

/** Debajo del botón apagado: dice qué falta para seguir. `id` es para `aria-describedby` del botón. */
export function MotivoFalta({ faltas, id }: { faltas: readonly string[]; id: string }) {
  if (faltas.length === 0) return null
  return (
    <p id={id} className="text-xs text-(--color-tenue)">
      {motivoFalta(faltas)}
    </p>
  )
}
