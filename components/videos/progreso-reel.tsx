'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { boton, Alerta } from '@/components/promocion/ui'
import { formatearUsd } from '@/lib/estratega/formato'
import type { ReelVista } from '@/lib/videos/lista'
import { getEstadoReel, postArmarReel } from './api'
import { ReproductorReel } from './reproductor-reel'

/** Cada cuántos milisegundos se pregunta cómo va un reel que está en marcha. */
export const PERIODO_SONDEO_MS = 5000

const ETAPAS = [
  { titulo: 'Generando la moto', detalle: 'La IA mueve tu moto. Tarda entre 1 y 3 minutos.' },
  { titulo: 'Armando el video', detalle: 'Se le pega tu placa aprobada al final.' },
  { titulo: 'Listo', detalle: 'Ya lo podés mirar y bajar.' },
] as const

const etapaDe = (estado: ReelVista['estado'] | undefined) => (estado === 'armando' ? 1 : estado === 'listo' ? 2 : 0)
const terminado = (r: ReelVista | null) => r !== null && (r.estado === 'listo' || r.estado === 'fallido')

/**
 * Un reel en marcha: las etapas, y cuando termina el video (o por qué falló). Pregunta el estado cada 5 s y deja de
 * preguntar al terminar o al salir de la pantalla. Se puede salir: el reel se sigue haciendo en el servidor.
 */
export function ProgresoReel({ videoId, puedeEditar, inicial = null }: { videoId: string; puedeEditar: boolean; inicial?: ReelVista | null }) {
  const router = useRouter()
  const [reel, setReel] = useState<ReelVista | null>(inicial)
  const [intento, setIntento] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [armando, setArmando] = useState(false)
  const enCurso = useRef(false)
  const seguir = inicial === null || !terminado(inicial) || intento > 0

  useEffect(() => {
    if (!seguir) return
    let activo = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const tituloAntes = document.title

    async function sondear() {
      const r = await getEstadoReel(videoId)
      if (!activo) return
      if (r.ok) {
        setReel(r.reel)
        if (terminado(r.reel)) {
          if (r.reel.estado === 'listo') document.title = '✓ Reel listo'
          router.refresh()
          return
        }
      }
      timer = setTimeout(() => void sondear(), PERIODO_SONDEO_MS)
    }
    void sondear()
    return () => {
      activo = false
      clearTimeout(timer)
      document.title = tituloAntes
    }
    // router es estable; `seguir` y `intento` deciden cuándo se vuelve a preguntar.
  }, [videoId, intento, seguir]) // eslint-disable-line react-hooks/exhaustive-deps

  async function armarDeNuevo() {
    if (enCurso.current) return
    enCurso.current = true
    setArmando(true)
    setError(null)
    const r = await postArmarReel(videoId)
    enCurso.current = false
    setArmando(false)
    if (!r.ok) {
      setError(r.error)
      return
    }
    setReel(null)
    setIntento((n) => n + 1)
  }

  if (reel?.estado === 'listo') return <ReproductorReel reel={reel} puedeEditar={puedeEditar} />

  if (reel?.estado === 'fallido') {
    return (
      <div className="space-y-3">
        <Alerta>{reel.error ?? 'No se pudo hacer el reel.'}</Alerta>
        {reel.costoUsd > 0 && <p className="text-xs text-(--color-tenue)">Se registró un costo de {formatearUsd(reel.costoUsd)} por lo que ya se había generado.</p>}
        {puedeEditar && reel.puedeArmarDeNuevo && (
          <div>
            <button type="button" className={boton} disabled={armando} onClick={() => void armarDeNuevo()}>
              Armar de nuevo (gratis)
            </button>
            <p className="mt-1 text-xs text-(--color-tenue)">El clip ya está guardado y pago: solo se vuelve a pegar la placa.</p>
          </div>
        )}
        {error && <Alerta>{error}</Alerta>}
      </div>
    )
  }

  const actual = etapaDe(reel?.estado)
  return (
    <div className="space-y-3">
      <ol className="space-y-2" aria-label="Cómo va el reel">
        {ETAPAS.map((e, i) => (
          <li key={e.titulo} aria-current={i === actual ? 'step' : undefined} className={`rounded-md border px-3 py-2 text-sm ${i === actual ? 'border-(--color-ok)' : 'border-(--color-borde) text-(--color-tenue)'}`}>
            <span className="font-medium">{i < actual ? '✓ ' : ''}{e.titulo}</span>
            {i === actual && <span className="block text-xs text-(--color-tenue)">{e.detalle}</span>}
          </li>
        ))}
      </ol>
      <p role="status" className="text-xs text-(--color-tenue)">
        Podés salir de esta pantalla: el reel se sigue haciendo y lo vas a ver listo en la lista de Reels.
      </p>
      {error && <Alerta>{error}</Alerta>}
    </div>
  )
}
