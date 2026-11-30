'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { EnlaceDescarga } from '@/components/ui/enlace-descarga'
import { boton, botonPrincipal, Alerta } from '@/components/promocion/ui'
import type { ReelVista } from '@/lib/videos/lista'
import { postAprobarReel, postArmarReel } from './api'

/** Un reel listo: el video vertical con sus controles, para bajar y (si podés actuar) aprobar. */
export function ReproductorReel({ reel, puedeEditar }: { reel: ReelVista; puedeEditar: boolean }) {
  const router = useRouter()
  const [aprobado, setAprobado] = useState(reel.aprobado)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enCurso = useRef(false)

  async function correr(accion: () => Promise<{ ok: true } | { ok: false; error: string }>, alOk?: () => void) {
    if (enCurso.current) return
    enCurso.current = true
    setTrabajando(true)
    setError(null)
    const r = await accion()
    enCurso.current = false
    setTrabajando(false)
    if (!r.ok) {
      setError(r.error)
      return
    }
    alOk?.()
    router.refresh()
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,16rem)_1fr]">
      <div className="mx-auto w-full max-w-64 overflow-hidden rounded-lg border border-(--color-borde) bg-black">
        {reel.videoUrl ? (
          // Sin audio por diseño: el reel sale mudo. playsInline para que el celu no lo abra en pantalla completa solo.
          <video src={reel.videoUrl} controls playsInline preload="metadata" className="aspect-9/16 w-full" />
        ) : (
          <p className="p-4 text-sm text-white">No se pudo mostrar el video ahora. Volvé a abrir esta pantalla en un momento.</p>
        )}
      </div>
      <div className="space-y-3">
        {aprobado && <p className="text-sm font-semibold text-(--color-ok)">Reel aprobado</p>}
        <div className="flex flex-wrap items-center gap-3">
          {reel.descargaUrl && (
            <EnlaceDescarga href={reel.descargaUrl} nombre="reel.mp4" className={botonPrincipal}>
              Descargar el reel
            </EnlaceDescarga>
          )}
          {puedeEditar && !aprobado && (
            <button type="button" className={boton} disabled={trabajando} onClick={() => void correr(() => postAprobarReel(reel.id), () => setAprobado(true))}>
              Aprobar este reel
            </button>
          )}
        </div>
        {puedeEditar && (
          <div>
            <button type="button" className={`${boton} text-xs`} disabled={trabajando} onClick={() => void correr(() => postArmarReel(reel.id))}>
              Volver a armar con la placa actual (gratis)
            </button>
            <p className="mt-1 text-xs text-(--color-tenue)">Sirve si cambiaste y volviste a aprobar la promoción. No genera otro clip ni cuesta nada.</p>
          </div>
        )}
        <p className="text-xs text-(--color-tenue)">Sin audio: la música la ponés al publicarlo.</p>
        {error && <Alerta>{error}</Alerta>}
      </div>
    </div>
  )
}
