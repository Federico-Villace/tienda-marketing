/** POST /api/videos/[id]/aprobar: deja un solo reel aprobado por promoción (la RPC desaprueba al anterior). Gratis; no la hace un lector. */

import { autorizarMiembro } from '../agentes/autorizar.ts'
import { error, responder, UUID } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { ErrorSupabase, rpc, seleccionar } from '../supabase/rest.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export async function manejarAprobarVideo(request: Request, id: string, entorno: Entorno, f: Fetch): Promise<Response> {
  const ctx = await autorizarMiembro(request, entorno, 'aprobar reels', f)
  if (ctx instanceof Response) return ctx
  const { usuarioId, supabase } = ctx

  if (!UUID.test(id)) return error('No se encontró el reel.', 404)

  try {
    // La RPC no mira la organización: se verifica acá.
    const [video] = await seleccionar<{ id: string }>(supabase, 'videos', { select: 'id', id: `eq.${id}`, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, limit: '1' }, f)
    if (!video) return error('No se encontró el reel.', 404)
    try {
      const aprobado = await rpc(supabase, 'aprobar_video', { p_id: id, p_usuario: usuarioId }, f)
      return responder(aprobado, 200)
    } catch (e) {
      if (e instanceof ErrorSupabase && e.status === 409) return error('El reel todavía no está listo: esperá a que termine.', 409)
      if (e instanceof ErrorSupabase && e.status === 404) return error('No se encontró el reel.', 404)
      throw e
    }
  } catch (e) {
    console.error('videos: no se pudo aprobar', e instanceof ErrorSupabase ? e.message : 'error interno')
    return error('No se pudo aprobar el reel. Probá de nuevo en un momento.', 500)
  }
}
