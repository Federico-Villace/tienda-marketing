/**
 * POST /api/videos/[id]/armar: arma de nuevo el reel con el clip que YA está pagado y guardado. GRATIS: no llama a ningún modelo, así
 * que no pasa por la compuerta de costo. Sirve cuando el armado falló, o cuando la promoción se volvió a aprobar y el cierre cambió
 * (el reel rearmado pierde su aprobación: hay que mirarlo y aprobarlo otra vez).
 *
 * Es idempotente por estado: el cambio a 'armando' está condicionado al estado que se leyó, así que dos pedidos a la vez no arman dos veces.
 */

import { autorizarMiembro } from '../agentes/autorizar.ts'
import { error, responder, UUID } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { leerPromocion } from '../promocion/repositorio.ts'
import { ErrorSupabase, seleccionar } from '../supabase/rest.ts'
import { descargarObjeto, subirObjeto } from '../supabase/storage.ts'
import { armarReelConFfmpeg } from './armar.ts'
import { armarCierre, rutaCierre, type Cierre } from './cierre.ts'
import { BUCKET_VIDEOS } from './constantes.ts'
import { armarYGuardar, MENSAJE_ARMADO_FALLIDO, transicion } from './ejecutar.ts'
import { COLUMNAS_VIDEO, type FilaVideo } from './tipos.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export type DepsArmarDeNuevo = {
  readonly armarCierre?: (...a: Parameters<typeof armarCierre>) => Promise<Cierre | Response>
  readonly armarReel?: (clip: Uint8Array, cierrePng: Uint8Array) => Promise<Uint8Array>
  readonly ahora?: () => number
}

export async function manejarArmarDeNuevo(request: Request, id: string, entorno: Entorno, f: Fetch, deps: DepsArmarDeNuevo = {}): Promise<Response> {
  const ctx = await autorizarMiembro(request, entorno, 'armar reels', f)
  if (ctx instanceof Response) return ctx
  const { supabase } = ctx

  if (!UUID.test(id)) return error('No se encontró el reel.', 404)

  try {
    const [video] = await seleccionar<FilaVideo>(supabase, 'videos', { select: COLUMNAS_VIDEO, id: `eq.${id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' }, f)
    if (!video) return error('No se encontró el reel.', 404)
    if (video.estado !== 'fallido' && video.estado !== 'listo') return error('Este reel todavía se está haciendo: esperá a que termine.', 409)
    if (video.clip_ruta === null) return error('Este reel no llegó a guardar el clip: hacé uno nuevo.', 422)

    const promo = await leerPromocion(supabase, video.promocion_id, f)
    if (!promo) return error('No se encontró la promoción.', 404)
    if (promo.estado !== 'aprobada') return error('La promoción ya no está aprobada: aprobala otra vez para armar el cierre.', 409)
    const [aprobacion] = await seleccionar<{ version: number }>(
      supabase,
      'aprobaciones_promocion',
      { select: 'version', promocion_id: `eq.${promo.id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, order: 'version.desc', limit: '1' },
      f,
    )
    if (!aprobacion) return error('La promoción no tiene una aprobación registrada.', 409)

    // La placa de AHORA (gratis). Si la promoción se re-aprobó, el cierre es otro.
    const cierre = await (deps.armarCierre ?? armarCierre)(supabase, promo, f)
    if (cierre instanceof Response) return cierre

    // Desde acá el reel está "armando". Un reel aprobado deja de estarlo: el archivo cambia.
    const tomado = await transicion(
      supabase,
      video.id,
      video.estado,
      { estado: 'armando', iniciado_en: new Date().toISOString(), terminado_en: null, error: null, aprobado: false, aprobado_por: null, aprobado_en: null },
      f,
    )
    if (!tomado) return error('Alguien ya lo está armando: esperá a que termine.', 409)

    const armarReel = deps.armarReel ?? armarReelConFfmpeg
    let clip: Uint8Array
    let cierreRuta = video.cierre_ruta
    try {
      clip = await descargarObjeto(supabase, BUCKET_VIDEOS, video.clip_ruta, f)
      if (clip.length === 0) throw new Error('El clip descargado está vacío')
      if (cierreRuta === null || cierre.hash !== video.cierre_hash) {
        cierreRuta = rutaCierre(video.id, cierre.hash)
        await subirObjeto(supabase, BUCKET_VIDEOS, cierreRuta, cierre.png, 'image/png', f)
      }
    } catch (e) {
      console.error('videos: no se pudo preparar el rearmado', { id, causa: e instanceof ErrorSupabase ? e.message : 'error interno' })
      await transicion(supabase, video.id, 'armando', { estado: 'fallido', error: MENSAJE_ARMADO_FALLIDO, terminado_en: new Date().toISOString() }, f)
      return error('No se pudo armar el reel. Probá de nuevo.', 500)
    }

    const listo = await armarYGuardar(
      { supabase, f, armarReel, ...(deps.ahora ? { ahora: deps.ahora } : {}) },
      { videoId: video.id, clip, cierrePng: cierre.png, alListo: { cierre_ruta: cierreRuta, cierre_hash: cierre.hash, aprobacion_version: aprobacion.version } },
    )
    return listo ? responder({ videoId: video.id, estado: 'listo' }, 200) : error('No se pudo armar el reel. Probá de nuevo: no se cobra.', 500)
  } catch (e) {
    console.error('videos: no se pudo armar de nuevo', e instanceof ErrorSupabase ? e.message : 'error interno')
    return error('No se pudo armar el reel. Probá de nuevo en un momento.', 500)
  }
}
