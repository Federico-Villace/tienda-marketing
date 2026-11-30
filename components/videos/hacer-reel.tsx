'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AvisoSoloVer } from '@/components/ui/aviso-solo-ver'
import { boton, botonPrincipal, tarjetaOpcion, Alerta, Estado } from '@/components/promocion/ui'
import { formatearUsd } from '@/lib/estratega/formato'
import { formatearUsdCorto } from '@/lib/costos/formato'
import { ESTILOS_VIDEO, ESTILOS_VIDEO_IDS, type EstiloVideo } from '@/lib/videos/estilos'
import { DURACIONES_VIDEO_S, DURACION_VIDEO_POR_DEFECTO_S } from '@/lib/videos/precios'
import { postConfirmarReel, postEstimacionReel, type EstimacionReel } from './api'

type Fase = 'libre' | 'estimando' | 'confirmando'

/** El precio como se muestra: se redondea hacia arriba (nunca menos de lo que puede costar) y sin la "~". */
const precio = (usd: number) => formatearUsdCorto(usd, { estimado: true }).replace('~', '')

/**
 * Todo en una pantalla: cómo se mueve la moto, cuánto dura, cómo termina y cuánto cuesta. NADA se gasta hasta el click en
 * "Confirmar US$ X": primero "Ver precio" (el servidor calcula), después se confirma. Cambiar una opción descarta el precio.
 */
export function HacerReel({
  promocion,
  precios,
  puedeEditar,
  apagado,
}: {
  promocion: { id: string; modelo: string; marca: string; miniaturaUrl: string | null }
  /** Lo que cuesta (estimado) cada duración: lo muestran las dos opciones grandes. */
  precios: Record<number, number>
  puedeEditar: boolean
  apagado: string | null
}) {
  const router = useRouter()
  const [estilo, setEstilo] = useState<EstiloVideo>(ESTILOS_VIDEO_IDS[0])
  const [duracionS, setDuracionS] = useState<number>(DURACION_VIDEO_POR_DEFECTO_S)
  const [fase, setFase] = useState<Fase>('libre')
  const [estimacion, setEstimacion] = useState<EstimacionReel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [arranco, setArranco] = useState(false)
  const enCurso = useRef(false)

  const soltar = () => {
    setEstimacion(null)
    setError(null)
    setArranco(false)
  }

  async function verPrecio() {
    if (enCurso.current || apagado) return
    enCurso.current = true
    setFase('estimando')
    soltar()
    const r = await postEstimacionReel({ promocionId: promocion.id, estilo, duracionS })
    enCurso.current = false
    setFase('libre')
    if (!r.ok) {
      setError(r.error)
      return
    }
    setEstimacion(r.estimacion)
  }

  async function confirmar() {
    if (enCurso.current || !estimacion || estimacion.excedeTope) return
    enCurso.current = true
    setFase('confirmando')
    setError(null)
    const r = await postConfirmarReel(estimacion.videoId)
    enCurso.current = false
    setFase('libre')
    if (r.ok) {
      setEstimacion(null)
      setArranco(true)
      router.refresh()
      return
    }
    setEstimacion(null)
    if (r.status === 402) {
      setError(r.restanteUsd !== undefined && r.topeUsd !== undefined ? `Supera el tope del mes: quedan ${formatearUsd(r.restanteUsd)} de ${formatearUsd(r.topeUsd)}.` : r.error)
      return
    }
    setError(r.status === 410 ? 'La estimación venció (pasaron más de 15 minutos). Apretá "Ver precio" de nuevo.' : r.error)
    if (r.status === 409) router.refresh()
  }

  const bloqueado = fase !== 'libre'

  return (
    <section className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold">1. ¿Cómo se mueve la moto?</h2>
        <div role="radiogroup" aria-label="Cómo se mueve la moto" className="mt-3 grid gap-3 sm:grid-cols-2">
          {ESTILOS_VIDEO_IDS.map((id) => (
            <label key={id} className={`${tarjetaOpcion} min-h-20 flex-col gap-1`}>
              <span className="flex items-center gap-2">
                <input type="radio" name="estilo" value={id} checked={estilo === id} disabled={bloqueado} onChange={() => { setEstilo(id); soltar() }} />
                <span className="text-base font-semibold">{ESTILOS_VIDEO[id].etiqueta}</span>
              </span>
              <span className="text-xs text-(--color-tenue)">{ESTILOS_VIDEO[id].frase}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold">2. ¿Cuánto dura el clip?</h2>
        <div role="radiogroup" aria-label="Cuánto dura el clip" className="mt-3 grid grid-cols-2 gap-3">
          {DURACIONES_VIDEO_S.map((d) => (
            <label key={d} className={`${tarjetaOpcion} min-h-20 flex-col items-center justify-center gap-1 text-center`}>
              <span className="flex items-center gap-2">
                <input type="radio" name="duracion" value={d} checked={duracionS === d} disabled={bloqueado} onChange={() => { setDuracionS(d); soltar() }} />
                <span className="text-2xl font-semibold">{d} s</span>
              </span>
              <span className="text-xs text-(--color-tenue)">hasta {precio(precios[d] ?? 0)}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-(--color-tenue)">Después del clip se suman 2 segundos con tu placa. El reel sale sin audio.</p>
      </div>

      <div>
        <h2 className="text-lg font-semibold">3. Así termina</h2>
        <div className="mt-3 flex flex-wrap items-start gap-4">
          <div className="aspect-9/16 w-32 shrink-0 overflow-hidden rounded-md border border-(--color-borde) bg-black">
            {(estimacion?.cierreUrl ?? promocion.miniaturaUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={(estimacion?.cierreUrl ?? promocion.miniaturaUrl)!} alt={`Placa final de ${promocion.modelo}`} className="size-full object-contain" />
            ) : null}
          </div>
          <p className="max-w-sm text-sm text-(--color-tenue)">
            Tu placa aprobada, con el precio y el logo exactos. La IA solo mueve la moto: nunca escribe el precio ni ningún texto.
          </p>
        </div>
      </div>

      <div className="space-y-3 border-t border-(--color-borde) pt-6">
        <h2 className="text-lg font-semibold">4. Precio</h2>
        {apagado ? (
          <Estado>{apagado}</Estado>
        ) : !puedeEditar ? (
          <AvisoSoloVer />
        ) : (
          <>
            {!estimacion && !arranco && (
              <button type="button" className={botonPrincipal} disabled={bloqueado} onClick={() => void verPrecio()}>
                {fase === 'estimando' ? 'Calculando…' : 'Ver precio'}
              </button>
            )}
            {estimacion && (
              <div className="space-y-3 rounded-lg border border-(--color-borde) p-4">
                <p className="text-base">
                  Cuesta <strong>hasta {precio(estimacion.estimadoUsd)}</strong>. Te quedan {formatearUsd(estimacion.restanteUsd)} este mes.
                </p>
                {estimacion.excedeTope ? (
                  <Alerta>Supera el tope del mes: no alcanza para este reel. Probá con 8 s o esperá al mes que viene.</Alerta>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" className={botonPrincipal} disabled={bloqueado} onClick={() => void confirmar()}>
                      {fase === 'confirmando' ? 'Arrancando…' : `Confirmar ${precio(estimacion.estimadoUsd)}`}
                    </button>
                    <button type="button" className={boton} disabled={bloqueado} onClick={soltar}>
                      Cancelar
                    </button>
                  </div>
                )}
                <p className="text-xs text-(--color-tenue)">El costo real queda registrado. Nada se cobra hasta que confirmes.</p>
              </div>
            )}
            {arranco && <Estado>Arrancó. Lo ves abajo, en "Tus reels": podés quedarte mirando o salir de esta pantalla.</Estado>}
            {error && <Alerta>{error}</Alerta>}
          </>
        )}
      </div>
    </section>
  )
}
