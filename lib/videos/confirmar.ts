/**
 * POST /api/videos/[id]/confirmar: paso 2 de la compuerta para un reel (regla dura #3).
 *
 * El ÚNICO camino que gasta plata en video. Orden inviolable:
 *   1. autorizar (sesión, rol, GEMINI_API_KEY, tope válido)
 *   2. leer el reel y su generación y RECALCULAR el precio en el servidor (con la duración elegida)
 *   3. descargar la foto y el cierre: si falta algo se corta ACÁ, antes de cobrar
 *   4. RPC confirmar_generacion (atómica: vencimiento, doble click, tope mensual)
 *   5. recién ahí se programa el trabajo con after() y se responde 202
 * El body se ignora por completo: el cliente no manda precio, tope, usuario ni prompt. La ejecución (Gemini + ffmpeg) corre
 * después de responder; la pantalla pregunta el estado cada pocos segundos (GET /api/videos/[id]).
 */

import { error, responder, UUID } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { BUCKET_FOTOS, redondear, cerrarGeneracion } from '../productor/ejecutar.ts'
import { actualizar, ErrorSupabase, rpc, seleccionar } from '../supabase/rest.ts'
import { descargarObjeto } from '../supabase/storage.ts'
import { armarReelConFfmpeg } from './armar.ts'
import { autorizarVideo } from './autorizar.ts'
import { BUCKET_VIDEOS } from './constantes.ts'
import { ejecutarVideo, transicion, type DepsEjecutar, type EntradaEjecucion } from './ejecutar.ts'
import { estimarVideo, tienePrecioVideo, type ResolucionVideo } from './precios.ts'
import { COLUMNAS_VIDEO, type FilaVideo } from './tipos.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export type DepsConfirmar = {
  /** after() de Next: corre el trabajo cuando ya se respondió. */
  readonly programar: (trabajo: () => Promise<void>) => void
  readonly ejecutar?: (deps: DepsEjecutar, entrada: EntradaEjecucion) => Promise<void>
  readonly armarReel?: DepsEjecutar['armarReel']
}

type FilaGeneracionVideo = { id: string; tipo: string; motor: string; prompt: string; costo_estimado_usd: number | string }

export async function manejarConfirmacionVideo(request: Request, id: string, entorno: Entorno, f: Fetch, deps: DepsConfirmar): Promise<Response> {
  const ctx = await autorizarVideo(request, entorno, 'confirmar reels', f)
  if (ctx instanceof Response) return ctx
  const { usuarioId, supabase, apiKey, topeUsd } = ctx

  if (!UUID.test(id)) return error('No se encontró el reel.', 404)

  try {
    const [video] = await seleccionar<FilaVideo>(
      supabase,
      'videos',
      { select: COLUMNAS_VIDEO, id: `eq.${id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' },
      f,
    )
    if (!video) return error('No se encontró el reel.', 404)
    if (video.estado !== 'pendiente') return error('Ya se confirmó: no se vuelve a cobrar.', 409)

    const [gen] = await seleccionar<FilaGeneracionVideo>(
      supabase,
      'generaciones',
      { select: 'id,tipo,motor,prompt,costo_estimado_usd', id: `eq.${video.generacion_id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' },
      f,
    )
    if (!gen) return error('No se encontró la estimación del reel.', 404)
    if (gen.tipo !== 'video') return error('Esta generación no es un video.', 422)

    // El precio se recalcula en el servidor: un motor sin precio no se ejecuta, y si cambió desde la estimación hay que estimar de nuevo.
    let estimado: number
    try {
      if (!tienePrecioVideo(gen.motor)) throw new Error('motor sin precio')
      estimado = estimarVideo(gen.motor, video.duracion_s, video.resolucion as ResolucionVideo)
    } catch {
      console.error('confirmar reel: generación con motor o duración inválidos', { id })
      return error('Este reel no se puede ejecutar: motor o duración inválidos.', 500)
    }
    if (Math.abs(estimado - Number(gen.costo_estimado_usd)) > 1e-6) return error('El precio cambió desde la estimación: estimá de nuevo.', 409)

    // La foto y el cierre se descargan ANTES de la compuerta: si Storage falla no se confirma nada ni queda una fila contando en el tope.
    const [foto] = await seleccionar<{ ruta: string | null; borrada_en: string | null }>(
      supabase,
      'fotos',
      { select: 'ruta,borrada_en', id: `eq.${video.foto_id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' },
      f,
    )
    if (!foto) return error('No se encontró la foto de la moto.', 404)
    if (foto.borrada_en !== null || foto.ruta === null) return error('La foto de la moto se borró: no se puede hacer el reel.', 410)
    const fotoBytes = await descargarObjeto(supabase, BUCKET_FOTOS, foto.ruta, f)
    if (fotoBytes.length === 0) throw new Error('La foto descargada está vacía')

    if (video.cierre_ruta === null) return error('El reel no tiene la placa de cierre: estimá de nuevo.', 410)
    let cierrePng: Uint8Array
    try {
      cierrePng = await descargarObjeto(supabase, BUCKET_VIDEOS, video.cierre_ruta, f)
    } catch (e) {
      if (e instanceof ErrorSupabase && (e.status === 404 || e.status === 400)) return error('La placa de cierre ya no está: estimá de nuevo.', 410)
      throw e
    }
    if (cierrePng.length === 0) throw new Error('El cierre descargado está vacío')

    // LA COMPUERTA. Si esto no vuelve bien, Gemini no se toca.
    try {
      await rpc(supabase, 'confirmar_generacion', { p_id: gen.id, p_tope: topeUsd, p_usuario: usuarioId }, f)
    } catch (err) {
      if (!(err instanceof ErrorSupabase)) throw err
      if (err.status === 402) {
        const gastadoUsd = redondear(Number(await rpc<number>(supabase, 'gasto_generaciones_mes', { p_org: ORGANIZACION_PILOTO_ID }, f)) || 0)
        return responder({ error: 'Supera el tope mensual.', topeUsd, gastadoUsd, restanteUsd: redondear(Math.max(0, topeUsd - gastadoUsd)), estimadoUsd: estimado }, 402)
      }
      if (err.status === 409) return error('Ya se confirmó: no se vuelve a cobrar.', 409)
      if (err.status === 410) return error('La estimación venció: estimá de nuevo.', 410)
      if (err.status === 404) return error('No se encontró la estimación del reel.', 404)
      throw err
    }

    await actualizar(supabase, 'generaciones', { id: gen.id }, { estado: 'corriendo' }, f)
    const arranco = await transicion(supabase, video.id, 'pendiente', { estado: 'generando', iniciado_en: new Date().toISOString() }, f)
    if (!arranco) {
      // Quedó confirmada pero el reel no arrancó: no corrió nada, así que no se cobra.
      await cerrarGeneracion(supabase, gen.id, { estado: 'error', costoRealUsd: 0, error: 'El reel no pudo arrancar.' }, f)
      return error('No se pudo arrancar el reel. No se cobró nada: probá de nuevo.', 500)
    }

    const ejecutar = deps.ejecutar ?? ejecutarVideo
    const armarReel = deps.armarReel ?? armarReelConFfmpeg
    const entrada: EntradaEjecucion = {
      video: { id: video.id, duracion_s: video.duracion_s, resolucion: video.resolucion, estilo: video.estilo },
      gen: { id: gen.id, motor: gen.motor, prompt: gen.prompt, costo_estimado_usd: gen.costo_estimado_usd },
      foto: { bytes: fotoBytes, mimeType: 'image/jpeg' },
      cierrePng,
    }
    deps.programar(() => ejecutar({ supabase, apiKey, f, armarReel }, entrada))

    return responder({ videoId: video.id, estado: 'generando', estimadoUsd: estimado }, 202)
  } catch (err) {
    console.error('confirmar reel: falló', err instanceof ErrorSupabase ? err.message : 'error interno')
    return error('No se pudo confirmar el reel. Revisá la lista antes de reintentar.', 500)
  }
}
