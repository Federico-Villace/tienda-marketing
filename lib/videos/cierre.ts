/**
 * La placa de cierre del reel: la placa APROBADA de la promoción, en 9:16 y 720x1280.
 *
 *   · Promoción 9:16, o plantilla que solo sirve en su formato (clásicas y copia fiel en otro aspecto): la placa aprobada.
 *     Si no es 9:16 se centra sobre un fondo hecho con la misma placa, desenfocada y oscura (no se recorta ni se deforma).
 *   · Plantillas de diseño y grilla: se arma gratis la misma placa en 9:16 (el mismo recurso que "otros formatos").
 *
 * Todo es GRATIS: no llama a ningún modelo. Lo que devuelve es un PNG listo para pegar al final del clip.
 */

import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { esPlantillaDiseno, type FilaPromocion } from '../promocion/tipos.ts'
import { esGrilla } from '../promocion/varias/tipos.ts'
import { componerPlaca } from '../promocion/componer.ts'
import { BUCKET_CREATIVOS, obtenerPlaca, type Componer, type PlacaLista } from '../promocion/placa.ts'
import { descargarObjeto } from '../supabase/storage.ts'
import type { Supabase } from '../supabase/rest.ts'
import { error } from '../agentes/http.ts'
import { ANCHO_REEL, ALTO_REEL } from './medidas.ts'

type Fetch = typeof fetch

export { ANCHO_REEL, ALTO_REEL }

const esVertical = (ancho: number, alto: number) => Math.abs(ancho / alto - ANCHO_REEL / ALTO_REEL) < 0.01

/** Cualquier imagen de la placa → PNG 720x1280. Una 9:16 se ajusta; otra se centra sobre su propio fondo desenfocado. */
export async function componerCierre(origen: Uint8Array): Promise<Uint8Array> {
  const meta = await sharp(origen).metadata()
  if (!meta.width || !meta.height) throw new Error('La placa no se pudo leer.')
  if (esVertical(meta.width, meta.height)) {
    return new Uint8Array(await sharp(origen).resize(ANCHO_REEL, ALTO_REEL, { fit: 'fill' }).png().toBuffer())
  }
  const frente = await sharp(origen).resize(ANCHO_REEL, ALTO_REEL, { fit: 'inside' }).png().toBuffer()
  const fondo = await sharp(origen)
    .resize(ANCHO_REEL, ALTO_REEL, { fit: 'cover' })
    .blur(30)
    .modulate({ brightness: 0.4 })
    .png()
    .toBuffer()
  return new Uint8Array(await sharp(fondo).composite([{ input: frente, gravity: 'center' }]).png().toBuffer())
}

export type DepsCierre = {
  readonly obtenerPlaca: typeof obtenerPlaca
  readonly descargar: typeof descargarObjeto
  readonly componer: Componer
}

export const depsCierreReales: DepsCierre = { obtenerPlaca, descargar: descargarObjeto, componer: componerPlaca }

export type Cierre = { readonly png: Uint8Array; readonly hash: string }

/** ¿Hace falta armar la placa en 9:16 aparte, o la aprobada ya sirve? */
export const necesitaPlaca916 = (p: Pick<FilaPromocion, 'plantilla' | 'aspecto'>): boolean =>
  p.aspecto !== '9:16' && (esPlantillaDiseno(p.plantilla) || esGrilla(p.plantilla))

export async function armarCierre(s: Supabase, promo: FilaPromocion, f: Fetch, deps: DepsCierre = depsCierreReales): Promise<Cierre | Response> {
  let placa: PlacaLista | Response
  if (necesitaPlaca916(promo)) {
    placa = await deps.obtenerPlaca(s, promo, f, deps.componer, { formato: '9:16' })
    if (placa instanceof Response) return placa
  } else {
    if (!promo.placa_ruta) return error('La promoción no tiene placa aprobada.', 422)
    placa = { ruta: promo.placa_ruta, hash: promo.placa_hash ?? '', reutilizada: true }
  }
  const bytes = await deps.descargar(s, BUCKET_CREATIVOS, placa.ruta, f)
  if (bytes.length === 0) return error('La placa aprobada está vacía.', 422)
  const png = await componerCierre(bytes)
  return { png, hash: createHash('sha256').update(png).digest('hex') }
}

/**
 * Dónde vive el cierre de un reel en el bucket `videos`. El primero se llama cierre.png; si la promoción se vuelve a aprobar y se rearma,
 * el nuevo lleva su hash (el bucket no pisa archivos: cada cierre es un archivo distinto).
 */
export const rutaCierre = (videoId: string, hash?: string): string =>
  `${ORGANIZACION_PILOTO_ID}/${videoId}/${hash ? `cierre-${hash.slice(0, 12)}.png` : 'cierre.png'}`
