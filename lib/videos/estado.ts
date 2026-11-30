/**
 * GET /api/videos/[id]: cómo va un reel. La pantalla lo pregunta cada pocos segundos mientras está en marcha.
 *
 * Antes de leer, vence los reels de la organización que se cortaron a mitad (la función murió): sin cron, porque el plan Hobby solo
 * permite uno por día. Lo puede mirar cualquier miembro (también el lector). La ruta de Storage nunca sale del servidor.
 */

import { error, responder, UUID } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { ErrorSupabase, rpc, seleccionar } from '../supabase/rest.ts'
import { autorizarLector } from './autorizar.ts'
import { BUCKET_VIDEOS } from './constantes.ts'
import { firmar, vistaReel, type FilaReel } from './lista.ts'
import { MINUTOS_REEL_CORTADO } from './tipos.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export async function manejarEstadoVideo(request: Request, id: string, entorno: Entorno, f: Fetch): Promise<Response> {
  const ctx = await autorizarLector(request, entorno, f)
  if (ctx instanceof Response) return ctx
  const { supabase } = ctx

  if (!UUID.test(id)) return error('No se encontró el reel.', 404)

  try {
    try {
      await rpc(supabase, 'vencer_videos', { p_org: ORGANIZACION_PILOTO_ID, p_minutos: MINUTOS_REEL_CORTADO }, f)
    } catch (e) {
      // Limpiar no es lo que se pidió: si falla, igual se responde el estado.
      console.error('videos: no se pudieron vencer los cortados', e instanceof ErrorSupabase ? e.message : 'error interno')
    }
    const [fila] = await seleccionar<FilaReel & { promociones: { modelo: string } | null }>(
      supabase,
      'videos',
      {
        select: 'id,promocion_id,estado,estilo,duracion_s,error,aprobado,creado_en,iniciado_en,clip_ruta,video_ruta,generaciones!generacion_id(costo_real_usd,costo_estimado_usd,estado),promociones!promocion_id(modelo)',
        id: `eq.${id}`,
        organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`,
        limit: '1',
      },
      f,
    )
    if (!fila) return error('No se encontró el reel.', 404)
    const urls = fila.estado === 'listo' && fila.video_ruta ? await firmar(supabase, BUCKET_VIDEOS, [fila.video_ruta], f) : new Map<string, string>()
    return responder(vistaReel(fila, fila.promociones?.modelo ?? '', fila.video_ruta ? (urls.get(fila.video_ruta) ?? null) : null), 200)
  } catch (e) {
    console.error('videos: no se pudo leer el estado', e instanceof ErrorSupabase ? e.message : 'error interno')
    return error('No se pudo leer el estado del reel. Probá de nuevo en un momento.', 500)
  }
}
