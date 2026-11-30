'use client'

import { ESTILOS_VIDEO } from '@/lib/videos/estilos'
import type { ReelVista } from '@/lib/videos/lista'
import { ProgresoReel } from './progreso-reel'
import { ReproductorReel } from './reproductor-reel'

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })

/** Los reels de una promoción, del más nuevo al más viejo: el que está en marcha muestra su avance; el listo, el video. */
export function HistorialReels({ reels, puedeEditar }: { reels: readonly ReelVista[]; puedeEditar: boolean }) {
  if (reels.length === 0) {
    return <p className="rounded-md border border-(--color-borde) px-3 py-4 text-sm text-(--color-tenue)">Todavía no hiciste ningún reel de esta promoción.</p>
  }
  return (
    <ul className="space-y-6">
      {reels.map((r) => (
        <li key={r.id} className="rounded-lg border border-(--color-borde) p-4">
          <p className="mb-3 text-sm font-medium">
            {ESTILOS_VIDEO[r.estilo]?.etiqueta ?? r.estilo} · {r.duracionS} s
            <span className="ml-2 font-normal text-(--color-tenue)">{fecha.format(new Date(r.creadoEn))}</span>
          </p>
          {r.estado === 'listo' ? <ReproductorReel reel={r} puedeEditar={puedeEditar} /> : <ProgresoReel videoId={r.id} puedeEditar={puedeEditar} inicial={r} />}
        </li>
      ))}
    </ul>
  )
}
