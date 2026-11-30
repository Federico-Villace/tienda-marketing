import Link from 'next/link'
import { botonPrincipal } from '@/components/promocion/ui'
import { ESTILOS_VIDEO } from '@/lib/videos/estilos'
import type { PromoReelVista, ReelVista } from '@/lib/videos/lista'

const ESTADO: Record<ReelVista['estado'], string> = {
  pendiente: 'Sin confirmar',
  generando: 'Generando…',
  armando: 'Armando…',
  listo: 'Listo',
  fallido: 'Falló',
}

const CUANTOS = 3

/** Las promociones aprobadas, cada una con un botón grande para hacer un reel y el estado de los que ya tiene. */
export function ListaReels({ promociones }: { promociones: readonly PromoReelVista[] }) {
  if (promociones.length === 0) {
    return (
      <div className="rounded-lg border border-(--color-borde) px-4 py-8 text-center">
        <p className="text-base">Todavía no hay promociones aprobadas.</p>
        <p className="mt-1 text-sm text-(--color-tenue)">Aprobá una promoción y volvé acá para hacer su reel.</p>
        <Link href="/promocionar" className={`${botonPrincipal} mt-4`}>
          Ir a Promociones
        </Link>
      </div>
    )
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {promociones.map((p) => (
        <li key={p.id} className="flex gap-4 rounded-lg border border-(--color-borde) p-4">
          <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md border border-(--color-borde) bg-black">
            {p.miniaturaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.miniaturaUrl} alt={`Placa de ${p.modelo}`} className="size-full object-contain" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="truncate font-semibold">{p.modelo}</p>
              <p className="truncate text-sm text-(--color-tenue)">
                {p.marca} · {p.precio}
              </p>
            </div>
            {p.disponible ? (
              <Link href={`/reels/${p.id}`} className={botonPrincipal}>
                {p.reels.length > 0 ? 'Ver y hacer otro reel' : 'Hacer un reel'}
              </Link>
            ) : (
              <p className="text-xs text-(--color-tenue)">{p.motivo}</p>
            )}
            {p.reels.length > 0 && (
              <ul className="space-y-0.5 text-xs text-(--color-tenue)">
                {p.reels.slice(0, CUANTOS).map((r) => (
                  <li key={r.id}>
                    {ESTILOS_VIDEO[r.estilo]?.etiqueta ?? r.estilo} · {r.duracionS} s · <span className={r.estado === 'fallido' ? 'text-(--color-falta)' : ''}>{ESTADO[r.estado]}</span>
                    {r.aprobado && ' · aprobado'}
                  </li>
                ))}
                {p.reels.length > CUANTOS && <li>y {p.reels.length - CUANTOS} más</li>}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
