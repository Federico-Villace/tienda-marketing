/**
 * La máquina de estados de un reel, que corre DESPUÉS de responder (after()) una vez que la compuerta confirmó.
 *
 *   pendiente ─(confirmar)→ generando ─(clip guardado + generación cerrada ok)→ armando ─(ffmpeg + subida)→ listo
 *                              │                                                   │
 *                              └─(Gemini falla / sin video / no se guarda)→ fallido ←┘ (armado falló: se arma de nuevo, gratis)
 *
 * Cada cambio de estado es un UPDATE condicionado al estado anterior: si otra ejecución (o `vencer_videos`) ya movió la fila, el
 * cambio no se aplica y no se pisa nada. `ejecutarVideo` NUNCA tira: corre en segundo plano y nadie lo captura. El costo real de la
 * generación nunca queda sin registrar: un timeout (puede haberse cobrado) registra el estimado; el resto sin respuesta, 0.
 */

import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { cerrarGeneracion, type ImagenEntrada } from '../productor/ejecutar.ts'
import { ErrorGemini } from '../productor/gemini.ts'
import { actualizarFilas, ErrorSupabase, type Supabase } from '../supabase/rest.ts'
import { subirObjeto } from '../supabase/storage.ts'
import { BUCKET_VIDEOS } from './constantes.ts'
import { pedirVideo as pedirVideoReal, type PedidoVideo, type ResultadoVideo } from './gemini.ts'
import { costoDeUsoVideo, type ResolucionVideo } from './precios.ts'
import type { EstadoVideo, FilaVideo } from './tipos.ts'

type Fetch = typeof fetch

export const MENSAJE_ARMADO_FALLIDO = 'No se pudo armar el reel. El clip ya está guardado: podés armarlo de nuevo, es gratis.'
const MENSAJE_TIMEOUT = 'Gemini tardó demasiado. Se registró el costo estimado por si se cobró.'

export type EntradaEjecucion = {
  readonly video: Pick<FilaVideo, 'id' | 'duracion_s' | 'resolucion' | 'estilo'>
  readonly gen: { readonly id: string; readonly motor: string; readonly prompt: string; readonly costo_estimado_usd: number | string }
  /** La foto real de la moto, ya descargada ANTES de la compuerta. */
  readonly foto: ImagenEntrada
  /** La placa de cierre (PNG 720x1280), ya verificada ANTES de la compuerta. */
  readonly cierrePng: Uint8Array
}

export type DepsEjecutar = {
  readonly supabase: Supabase
  readonly apiKey: string
  readonly f: Fetch
  readonly pedirVideo?: (p: PedidoVideo, deps: { f: Fetch }) => Promise<ResultadoVideo>
  readonly armarReel: (clip: Uint8Array, cierrePng: Uint8Array) => Promise<Uint8Array>
  readonly ahora?: () => number
}

const rutaVideo = (videoId: string, archivo: string) => `${ORGANIZACION_PILOTO_ID}/${videoId}/${archivo}`

/** UPDATE condicionado al estado anterior. true = este proceso hizo el cambio. Nunca tira. */
export async function transicion(
  s: Supabase,
  videoId: string,
  desde: EstadoVideo,
  cambios: Record<string, unknown>,
  f: Fetch,
): Promise<boolean> {
  try {
    const filas = await actualizarFilas<{ id: string }>(
      s,
      'videos',
      { id: `eq.${videoId}`, estado: `eq.${desde}` },
      { ...cambios, actualizado_en: new Date().toISOString() },
      f,
    )
    return filas.length > 0
  } catch (e) {
    console.error('videos: no se pudo cambiar el estado', { videoId, desde, causa: e instanceof ErrorSupabase ? e.message : 'error interno' })
    return false
  }
}

/** ffmpeg + subida + paso a 'listo'. Si algo falla el reel queda 'fallido' con el clip a salvo. Devuelve si quedó listo. Nunca tira. */
export async function armarYGuardar(
  deps: Pick<DepsEjecutar, 'supabase' | 'f' | 'armarReel' | 'ahora'>,
  p: { videoId: string; clip: Uint8Array; cierrePng: Uint8Array; alListo?: Record<string, unknown> },
): Promise<boolean> {
  const { supabase, f } = deps
  const ahora = deps.ahora ?? Date.now
  try {
    const mp4 = await deps.armarReel(p.clip, p.cierrePng)
    // El bucket no pisa archivos: cada armado es un archivo nuevo.
    const ruta = rutaVideo(p.videoId, `reel-${ahora().toString(36)}.mp4`)
    await subirObjeto(supabase, BUCKET_VIDEOS, ruta, mp4, 'video/mp4', f)
    return await transicion(supabase, p.videoId, 'armando', { estado: 'listo', video_ruta: ruta, error: null, terminado_en: new Date().toISOString(), ...p.alListo }, f)
  } catch (e) {
    console.error('videos: no se pudo armar el reel', { videoId: p.videoId, causa: e instanceof ErrorSupabase ? e.message : 'error interno' })
    await transicion(supabase, p.videoId, 'armando', { estado: 'fallido', error: MENSAJE_ARMADO_FALLIDO, terminado_en: new Date().toISOString() }, f)
    return false
  }
}

export async function ejecutarVideo(deps: DepsEjecutar, e: EntradaEjecucion): Promise<void> {
  const { supabase, apiKey, f } = deps
  const pedir = deps.pedirVideo ?? pedirVideoReal
  const { video, gen } = e
  const estimado = Number(gen.costo_estimado_usd)
  const duracionS = video.duracion_s

  const fallar = async (costoRealUsd: number, mensaje: string) => {
    await cerrarGeneracion(supabase, gen.id, { estado: 'error', costoRealUsd, error: mensaje.slice(0, 500) }, f)
    await transicion(supabase, video.id, 'generando', { estado: 'fallido', error: mensaje.slice(0, 500), terminado_en: new Date().toISOString() }, f)
  }

  try {
    let r: ResultadoVideo
    try {
      r = await pedir(
        { apiKey, modelo: gen.motor, prompt: gen.prompt, foto: e.foto, duracionS, resolucion: video.resolucion as ResolucionVideo },
        { f },
      )
    } catch (err) {
      const status = err instanceof ErrorGemini ? err.status : 0
      // Un timeout puede haberse cobrado: se registra el estimado. El resto no tuvo respuesta: 0.
      if (status === 504) return await fallar(estimado, MENSAJE_TIMEOUT)
      return await fallar(0, err instanceof ErrorGemini ? err.message : 'Falló la generación del video.')
    }

    if (!('bytes' in r)) {
      const costo = costoDeUsoVideo(gen.motor, r.usage, duracionS, false)
      return await fallar(costo.usd, r.sinVideo)
    }

    const costo = costoDeUsoVideo(gen.motor, r.usage, duracionS, true)
    const rutaClip = rutaVideo(video.id, 'clip.mp4')
    try {
      await subirObjeto(supabase, BUCKET_VIDEOS, rutaClip, r.bytes, 'video/mp4', f)
    } catch (err) {
      // Gemini ya lo generó (y lo cobró): se registra el costo real aunque no haya quedado nada.
      console.error('videos: no se pudo guardar el clip', { videoId: video.id, causa: err instanceof ErrorSupabase ? err.message : 'error interno' })
      return await fallar(costo.usd, 'No se pudo guardar el clip generado.')
    }

    // El clip está guardado: la generación se cierra YA con su costo real (el armado es gratis y puede repetirse).
    await cerrarGeneracion(supabase, gen.id, { estado: 'ok', costoRealUsd: costo.usd, error: null }, f)

    const sigue = await transicion(supabase, video.id, 'generando', { estado: 'armando', clip_ruta: rutaClip, interaccion_id: r.interaccionId }, f)
    if (!sigue) {
      // Otro proceso ya movió el reel (se venció): no se arma, pero el clip queda anotado para poder armarlo de nuevo.
      await actualizarFilas(supabase, 'videos', { id: `eq.${video.id}` }, { clip_ruta: rutaClip, interaccion_id: r.interaccionId, actualizado_en: new Date().toISOString() }, f).catch(() => [])
      return
    }

    await armarYGuardar(deps, { videoId: video.id, clip: r.bytes, cierrePng: e.cierrePng })
  } catch (err) {
    // Último recurso: nada de acá sale. Si la generación sigue abierta la cierra `vencer_videos` (cobrando el estimado).
    console.error('videos: falló la ejecución', { videoId: video.id, causa: err instanceof ErrorSupabase ? err.message : 'error interno' })
    await transicion(supabase, video.id, 'generando', { estado: 'fallido', error: 'Falló la generación del video.', terminado_en: new Date().toISOString() }, f)
  }
}
