/**
 * POST /api/videos {promocionId, estilo, duracionS}: paso 1 de la compuerta para un reel (regla dura #3).
 *
 * Calcula la estimación EN EL SERVIDOR y la guarda como una generación `estimada` (tipo 'video') que vence a los 15 minutos,
 * junto con el reel `pendiente`. NO llama a Gemini ni gasta nada: lo único que hace es armar el cierre (la placa en 9:16, gratis)
 * y subirlo para mostrar la vista previa. El precio jamás se lee del cliente.
 */

import { randomUUID } from 'node:crypto'
import { error, responder, UUID } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { leerPromocion } from '../promocion/repositorio.ts'
import { esVariasMotos } from '../promocion/varias/tipos.ts'
import { VIGENCIA_ESTIMACION_MS } from '../productor/estimacion.ts'
import { ErrorSupabase, insertar, rpc, seleccionar } from '../supabase/rest.ts'
import { firmarUrls, subirObjeto } from '../supabase/storage.ts'
import { autorizarVideo } from './autorizar.ts'
import { armarCierre, rutaCierre, type Cierre } from './cierre.ts'
import { estiloValido } from './estilos.ts'
import { DURACION_VIDEO_POR_DEFECTO_S, duracionValida, estimarVideo, RESOLUCION_VIDEO } from './precios.ts'
import { promptVideo } from './prompt.ts'
import { BUCKET_VIDEOS, VERSION_PROMPT_VIDEO } from './constantes.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export type DepsEstimar = {
  readonly armarCierre?: (...a: Parameters<typeof armarCierre>) => Promise<Cierre | Response>
  readonly ahora?: () => number
  readonly nuevoId?: () => string
}

const redondear = (n: number): number => Math.round(n * 1e6) / 1e6

export async function manejarEstimacionVideo(request: Request, entorno: Entorno, f: Fetch, deps: DepsEstimar = {}): Promise<Response> {
  const ctx = await autorizarVideo(request, entorno, 'hacer reels', f)
  if (ctx instanceof Response) return ctx
  const { usuarioId, supabase, topeUsd, motor } = ctx
  const ahora = deps.ahora ?? Date.now
  const cierreDe = deps.armarCierre ?? armarCierre

  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return error('El pedido no es válido.', 400)
  const { promocionId, estilo } = cuerpo
  if (typeof promocionId !== 'string' || !UUID.test(promocionId)) return error('Elegí una promoción.', 400)
  if (!estiloValido(estilo)) return error('Elegí cómo se mueve la moto.', 400)
  const duracionS = cuerpo.duracionS ?? DURACION_VIDEO_POR_DEFECTO_S
  if (!duracionValida(duracionS)) return error('Elegí la duración: 8 o 15 segundos.', 400)

  try {
    const promo = await leerPromocion(supabase, promocionId, f)
    if (!promo) return error('No se encontró la promoción.', 404)
    if (promo.estado !== 'aprobada') return error('Solo se hacen reels de promociones aprobadas: aprobala primero.', 409)
    if (esVariasMotos(promo)) return error('Por ahora los reels son de una sola moto.', 422)

    const [foto] = await seleccionar<{ ruta: string | null; borrada_en: string | null }>(
      supabase,
      'fotos',
      { select: 'ruta,borrada_en', id: `eq.${promo.foto_id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' },
      f,
    )
    if (!foto) return error('No se encontró la foto de la moto.', 404)
    if (foto.borrada_en !== null || foto.ruta === null) return error('La foto de la moto se borró: no se puede hacer el reel.', 410)

    const [aprobacion] = await seleccionar<{ version: number }>(
      supabase,
      'aprobaciones_promocion',
      { select: 'version', promocion_id: `eq.${promo.id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, order: 'version.desc', limit: '1' },
      f,
    )
    if (!aprobacion) return error('La promoción no tiene una aprobación registrada.', 409)

    // El cierre es la placa aprobada (gratis). Se arma ahora para mostrar la vista previa antes de pagar.
    const cierre = await cierreDe(supabase, promo, f)
    if (cierre instanceof Response) return cierre

    const videoId = (deps.nuevoId ?? randomUUID)()
    const rutaDelCierre = rutaCierre(videoId)
    await subirObjeto(supabase, BUCKET_VIDEOS, rutaDelCierre, cierre.png, 'image/png', f)

    const estimadoUsd = estimarVideo(motor, duracionS)
    const venceEn = new Date(ahora() + VIGENCIA_ESTIMACION_MS).toISOString()
    // La generación de video va con foto_id y promocion_id NULL (esos checks son de imágenes): la foto y la promoción viven en `videos`.
    const generacion = await insertar<{ id: string }>(
      supabase,
      'generaciones',
      {
        organizacion_id: ORGANIZACION_PILOTO_ID,
        tipo: 'video',
        motor,
        prompt: promptVideo(estilo),
        parametros: { estilo, duracionS, resolucion: RESOLUCION_VIDEO, aspecto: '9:16', promocionId: promo.id, videoId },
        cantidad: 1,
        aspecto: '9:16',
        creado_por: usuarioId,
        version_prompt: VERSION_PROMPT_VIDEO,
        costo_estimado_usd: estimadoUsd,
        vence_en: venceEn,
      },
      f,
    )
    await insertar(
      supabase,
      'videos',
      {
        id: videoId,
        organizacion_id: ORGANIZACION_PILOTO_ID,
        promocion_id: promo.id,
        aprobacion_version: aprobacion.version,
        generacion_id: generacion.id,
        foto_id: promo.foto_id,
        estilo,
        duracion_s: duracionS,
        resolucion: RESOLUCION_VIDEO,
        estado: 'pendiente',
        cierre_ruta: rutaDelCierre,
        cierre_hash: cierre.hash,
        creado_por: usuarioId,
      },
      f,
    )

    const gastadoUsd = redondear(Number(await rpc<number>(supabase, 'gasto_generaciones_mes', { p_org: ORGANIZACION_PILOTO_ID }, f)) || 0)
    const cierreUrl = (await firmarUrls(supabase, BUCKET_VIDEOS, [rutaDelCierre], 3600, f).catch(() => new Map<string, string>())).get(rutaDelCierre) ?? null

    return responder(
      {
        videoId,
        estimadoUsd,
        duracionS,
        estilo,
        venceEn,
        cierreUrl,
        topeUsd,
        gastadoUsd,
        restanteUsd: redondear(Math.max(0, topeUsd - gastadoUsd)),
        excedeTope: gastadoUsd + estimadoUsd > topeUsd,
      },
      201,
    )
  } catch (err) {
    console.error('videos: no se pudo estimar', err instanceof ErrorSupabase ? err.message : 'error interno')
    return error('No se pudo preparar la estimación. Probá de nuevo en un momento.', 500)
  }
}
