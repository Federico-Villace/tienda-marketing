/**
 * Lo que muestra la pantalla Reels: las promociones aprobadas (la base de un reel) y los reels de cada una.
 * La hace el servidor; el cliente recibe URLs firmadas de vida corta, nunca una ruta ni base64. Los reels "pendientes"
 * (estimados sin confirmar) no se listan: todavía no existen para nadie.
 */

import { error, responder } from '../agentes/http.ts'
import { marcaPorId } from '../datos/marcas.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { formatearPrecio } from '../promocion/datos.ts'
import { COLUMNAS_PROMOCION, type FilaPromocion } from '../promocion/tipos.ts'
import { esVariasMotos } from '../promocion/varias/tipos.ts'
import { leerTope } from '../productor/autorizar.ts'
import { ErrorSupabase, rpc, seleccionar, type Supabase } from '../supabase/rest.ts'
import { firmarUrls } from '../supabase/storage.ts'
import { autorizarLector } from './autorizar.ts'
import { BUCKET_VIDEOS, VIGENCIA_URL_VIDEO_S } from './constantes.ts'
import type { EstadoVideo } from './tipos.ts'
import type { EstiloVideo } from './estilos.ts'

type Fetch = typeof fetch

const MAX_PROMOCIONES = 50
const MAX_REELS = 200
const BUCKET_CREATIVOS = 'creativos'

export type ReelVista = {
  id: string
  estado: EstadoVideo
  estilo: EstiloVideo
  duracionS: number
  error: string | null
  /** Lo real si ya se cerró; si no, lo estimado. */
  costoUsd: number
  aprobado: boolean
  creadoEn: string
  iniciadoEn: string | null
  videoUrl: string | null
  descargaUrl: string | null
  /** Falló el armado pero el clip (ya pagado) está guardado: se arma de nuevo gratis. */
  puedeArmarDeNuevo: boolean
}

export type PromoReelVista = {
  id: string
  marca: string
  modelo: string
  precio: string
  miniaturaUrl: string | null
  disponible: boolean
  motivo: string | null
  reels: ReelVista[]
}

export type PantallaReels = {
  promociones: PromoReelVista[]
  gastadoUsd: number
  topeUsd: number | null
  restanteUsd: number | null
}

export type FilaReel = {
  id: string
  promocion_id: string
  estado: EstadoVideo
  estilo: EstiloVideo
  duracion_s: number
  error: string | null
  aprobado: boolean
  creado_en: string
  iniciado_en: string | null
  clip_ruta: string | null
  video_ruta: string | null
  generaciones: { costo_real_usd: number | string | null; costo_estimado_usd: number | string; estado: string } | null
}

/** Un reel como lo ve la pantalla. `url` es la URL firmada del video (solo si está listo). */
export function vistaReel(v: FilaReel, modelo: string, url: string | null): ReelVista {
  const gen = v.generaciones
  const listaUrl = v.estado === 'listo' ? url : null
  return {
    id: v.id,
    estado: v.estado,
    estilo: v.estilo,
    duracionS: v.duracion_s,
    error: v.error,
    costoUsd: gen ? Number(gen.costo_real_usd ?? gen.costo_estimado_usd) : 0,
    aprobado: v.aprobado,
    creadoEn: v.creado_en,
    iniciadoEn: v.iniciado_en,
    videoUrl: listaUrl,
    descargaUrl: listaUrl ? `${listaUrl}&download=${encodeURIComponent(nombreDeArchivo(modelo))}` : null,
    puedeArmarDeNuevo: v.estado === 'fallido' && v.clip_ruta !== null,
  }
}

const redondear = (n: number): number => Math.round(n * 1e6) / 1e6

const nombreDeArchivo = (modelo: string): string =>
  `reel-${modelo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moto'}.mp4`

export async function firmar(s: Supabase, bucket: string, rutas: string[], f: Fetch): Promise<Map<string, string>> {
  try {
    return await firmarUrls(s, bucket, rutas, VIGENCIA_URL_VIDEO_S, f)
  } catch (e) {
    console.error(`${bucket}: no se pudo firmar`, e instanceof ErrorSupabase ? e.message : 'error interno')
    return new Map()
  }
}

export async function leerReels(s: Supabase, f: Fetch, opciones: { topeUsd?: number | null } = {}): Promise<PantallaReels> {
  const topeUsd = opciones.topeUsd ?? null
  const [promos, gasto] = await Promise.all([
    seleccionar<FilaPromocion>(
      s,
      'promociones',
      { select: COLUMNAS_PROMOCION, organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, estado: 'eq.aprobada', order: 'actualizado_en.desc', limit: String(MAX_PROMOCIONES) },
      f,
    ),
    rpc<number>(s, 'gasto_generaciones_mes', { p_org: ORGANIZACION_PILOTO_ID }, f),
  ])
  const gastadoUsd = redondear(Number(gasto) || 0)
  const mes = { gastadoUsd, topeUsd, restanteUsd: topeUsd === null ? null : redondear(Math.max(0, topeUsd - gastadoUsd)) }
  if (promos.length === 0) return { promociones: [], ...mes }

  const videos = await seleccionar<FilaReel>(
    s,
    'videos',
    {
      select: 'id,promocion_id,estado,estilo,duracion_s,error,aprobado,creado_en,iniciado_en,clip_ruta,video_ruta,generaciones!generacion_id(costo_real_usd,costo_estimado_usd,estado)',
      organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`,
      promocion_id: `in.(${promos.map((p) => p.id).join(',')})`,
      estado: 'neq.pendiente',
      order: 'creado_en.desc',
      limit: String(MAX_REELS),
    },
    f,
  )

  const [urlsPlaca, urlsVideo] = await Promise.all([
    firmar(s, BUCKET_CREATIVOS, promos.flatMap((p) => (p.placa_ruta ? [p.placa_ruta] : [])), f),
    firmar(s, BUCKET_VIDEOS, videos.flatMap((v) => (v.estado === 'listo' && v.video_ruta ? [v.video_ruta] : [])), f),
  ])

  return {
    promociones: promos.map((p) => {
      const varias = esVariasMotos(p)
      return {
        id: p.id,
        marca: marcaPorId(p.marca_id)?.nombre ?? '',
        modelo: p.modelo,
        precio: formatearPrecio(p.datos.precio),
        miniaturaUrl: p.placa_ruta ? (urlsPlaca.get(p.placa_ruta) ?? null) : null,
        disponible: !varias,
        motivo: varias ? 'Por ahora los reels son de una sola moto: esta placa lleva varias.' : null,
        reels: videos
          .filter((v) => v.promocion_id === p.id)
          .map((v) => vistaReel(v, p.modelo, urlsVideo.get(v.video_ruta ?? '') ?? null)),
      }
    }),
    ...mes,
  }
}

/** GET /api/videos: las promociones aprobadas con sus reels. Lo puede mirar cualquier miembro (también el lector). */
export async function manejarListaVideos(request: Request, entorno: Record<string, string | undefined>, f: Fetch): Promise<Response> {
  const ctx = await autorizarLector(request, entorno, f)
  if (ctx instanceof Response) return ctx
  try {
    return responder(await leerReels(ctx.supabase, f, { topeUsd: leerTope(entorno.PRESUPUESTO_MENSUAL_USD) }), 200)
  } catch (e) {
    console.error('videos: no se pudo listar', e instanceof ErrorSupabase ? e.message : 'error interno')
    return error('No se pudieron cargar los reels. Probá de nuevo en un momento.', 500)
  }
}
