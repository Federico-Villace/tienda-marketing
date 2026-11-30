import type { ReelVista } from '@/lib/videos/lista'

export type EstimacionReel = {
  videoId: string
  estimadoUsd: number
  duracionS: number
  estilo: string
  venceEn: string
  cierreUrl: string | null
  topeUsd: number
  gastadoUsd: number
  restanteUsd: number
  excedeTope: boolean
}

export type ResultadoEstimacionReel = { ok: true; estimacion: EstimacionReel } | { ok: false; status: number; error: string }
export type ResultadoConfirmacionReel = { ok: true; videoId: string } | { ok: false; status: number; error: string; restanteUsd?: number; topeUsd?: number }
export type ResultadoEstadoReel = { ok: true; reel: ReelVista } | { ok: false; status: number; error: string }
export type ResultadoSimple = { ok: true } | { ok: false; status: number; error: string }

const ERROR_RED = 'No se pudo completar la acción. Revisá tu conexión y probá de nuevo.'
const JSON_HEADERS = { 'content-type': 'application/json' }

/** POST /api/videos. El cliente NO manda precio: solo qué promoción, qué movimiento y cuánto dura. Nunca lanza. */
export async function postEstimacionReel(cuerpo: { promocionId: string; estilo: string; duracionS: number }): Promise<ResultadoEstimacionReel> {
  try {
    const r = await fetch('/api/videos', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ promocionId: cuerpo.promocionId, estilo: cuerpo.estilo, duracionS: cuerpo.duracionS }) })
    const d = (await r.json().catch(() => ({}))) as Partial<EstimacionReel> & { error?: string }
    if (r.ok && d.videoId && typeof d.estimadoUsd === 'number') return { ok: true, estimacion: d as EstimacionReel }
    return { ok: false, status: r.status, error: d.error ?? 'No se pudo calcular el precio. Probá de nuevo.' }
  } catch {
    return { ok: false, status: 0, error: ERROR_RED }
  }
}

/** POST /api/videos/[id]/confirmar: el click que gasta. Responde 202 enseguida: el reel se hace en segundo plano. Nunca lanza. */
export async function postConfirmarReel(id: string): Promise<ResultadoConfirmacionReel> {
  try {
    const r = await fetch(`/api/videos/${id}/confirmar`, { method: 'POST' })
    const d = (await r.json().catch(() => ({}))) as { videoId?: string; error?: string; restanteUsd?: number; topeUsd?: number }
    if (r.ok && d.videoId) return { ok: true, videoId: d.videoId }
    return {
      ok: false,
      status: r.status,
      error: d.error ?? 'No se pudo confirmar. Probá de nuevo.',
      ...(d.restanteUsd !== undefined ? { restanteUsd: d.restanteUsd } : {}),
      ...(d.topeUsd !== undefined ? { topeUsd: d.topeUsd } : {}),
    }
  } catch {
    return { ok: false, status: 0, error: ERROR_RED }
  }
}

/** GET /api/videos/[id]: cómo va el reel. Nunca lanza. */
export async function getEstadoReel(id: string): Promise<ResultadoEstadoReel> {
  try {
    const r = await fetch(`/api/videos/${id}`, { cache: 'no-store' })
    const d = (await r.json().catch(() => ({}))) as Partial<ReelVista> & { error?: string }
    if (r.ok && d.id) return { ok: true, reel: d as ReelVista }
    return { ok: false, status: r.status, error: d.error ?? 'No se pudo ver cómo va el reel.' }
  } catch {
    return { ok: false, status: 0, error: ERROR_RED }
  }
}

async function accionSimple(ruta: string, porDefecto: string): Promise<ResultadoSimple> {
  try {
    const r = await fetch(ruta, { method: 'POST' })
    if (r.ok) return { ok: true }
    const d = (await r.json().catch(() => ({}))) as { error?: string }
    return { ok: false, status: r.status, error: d.error ?? porDefecto }
  } catch {
    return { ok: false, status: 0, error: ERROR_RED }
  }
}

/** POST /api/videos/[id]/armar: arma de nuevo con el clip ya pagado. Gratis. Nunca lanza. */
export const postArmarReel = (id: string) => accionSimple(`/api/videos/${id}/armar`, 'No se pudo armar el reel. Probá de nuevo.')

/** POST /api/videos/[id]/aprobar. Nunca lanza. */
export const postAprobarReel = (id: string) => accionSimple(`/api/videos/${id}/aprobar`, 'No se pudo aprobar el reel. Probá de nuevo.')
