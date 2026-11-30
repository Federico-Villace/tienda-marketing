import { formatearUsdCorto } from '@/lib/costos/formato'
import { PRECIOS_IMAGEN } from '@/lib/productor/precios'
import type { ResumenFinal } from '@/lib/promocion/resumen-final'

const fecha = (iso: string) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso))

/**
 * Lo que se hizo en esta promoción, en una lista para leer (paso 6). Solo mira: ni un control, así que el lector la ve igual que quien edita.
 * El costo es el de ESTA promoción (textos e imágenes), no el gasto del mes; si a alguna generación le falta el costo real se dice "aprox.".
 */
export function ResumenDeLoHecho({ resumen: r }: { resumen: ResumenFinal }) {
  const motor = r.imagenes?.motor ? (PRECIOS_IMAGEN[r.imagenes.motor]?.nombre ?? r.imagenes.motor) : null
  return (
    <section aria-label="Resumen de lo que hiciste" className="space-y-2 rounded-lg border border-(--color-borde) px-4 py-3">
      <h3 className="text-sm font-semibold">Lo que armaste</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-(--color-tenue)">Marca</dt>
        <dd className="min-w-0 break-words">{r.marca}</dd>
        <dt className="text-(--color-tenue)">{r.motos.length > 1 ? 'Motos' : 'Moto'}</dt>
        <dd className="min-w-0">
          <ul className="space-y-0.5">
            {r.motos.map((m, i) => (
              <li key={i} className="break-words">
                {m.modelo} · <span className="tabular-nums">{m.precio}</span>
                {m.promo !== '' && <span className="text-(--color-tenue)"> · {m.promo}</span>}
              </li>
            ))}
          </ul>
        </dd>
        {r.texto && (
          <>
            <dt className="text-(--color-tenue)">Texto</dt>
            <dd className="min-w-0 break-words">{r.texto}</dd>
          </>
        )}
        <dt className="text-(--color-tenue)">Diseño</dt>
        <dd className="min-w-0 break-words">{r.diseno}</dd>
        {r.fondo && (
          <>
            <dt className="text-(--color-tenue)">Fondo</dt>
            <dd className="min-w-0 break-words">{r.fondo}</dd>
          </>
        )}
        {r.imagenes && (
          <>
            <dt className="text-(--color-tenue)">Imágenes generadas</dt>
            <dd>
              {r.imagenes.cantidad}
              {motor && ` · ${motor}`}
            </dd>
          </>
        )}
        {r.formatosExtra > 0 && (
          <>
            <dt className="text-(--color-tenue)">Otros formatos</dt>
            <dd>{r.formatosExtra}</dd>
          </>
        )}
        {r.aprobacion && (
          <>
            <dt className="text-(--color-tenue)">Aprobada</dt>
            <dd>
              versión {r.aprobacion.version} · {fecha(r.aprobacion.aprobadoEn)}
            </dd>
          </>
        )}
        <dt className="text-(--color-tenue)">Costo de IA</dt>
        <dd className="tabular-nums">
          {formatearUsdCorto(r.costoIa.usd)}
          {r.costoIa.aprox && ' aprox.'}
        </dd>
      </dl>
      <p className="text-xs text-(--color-tenue)">Es lo que costó esta promoción (textos e imágenes), no el gasto del mes.</p>
    </section>
  )
}
