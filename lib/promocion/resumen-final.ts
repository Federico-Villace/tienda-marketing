/**
 * Lo que se hizo en una promoción, para mostrar en el paso 6 (ADR-042). Funciones puras: el costo de IA es SOLO el de esta promoción
 * (textos + imágenes + formatos extra; el análisis del paso 2 se comparte entre promociones y no se suma), nunca el gasto del mes de la organización.
 */
import { formatearPrecio, lineaPromo } from './datos.ts'
import { INFO_FONDO } from './fondos.ts'
import { PLANTILLAS } from './plantillas.ts'
import { PLANTILLAS_DISENO } from './diseno/catalogo.ts'
import { esCopiaFiel } from './copia/tipos.ts'
import { esFondo, esPlantillaClasica, esPlantillaDiseno, type PromocionVista } from './tipos.ts'
import { esGrilla } from './varias/tipos.ts'

type Generacion = { estado: string; costoRealUsd: number | null; motor?: string; deTanda?: boolean }

export type EntradaResumen = {
  marca: string
  promocion: Pick<PromocionVista, 'modelo' | 'datos' | 'motosExtra' | 'titular' | 'copy' | 'plantilla' | 'fondo'>
  /** Lo que costó escribir los textos con IA, si se escribieron así. */
  textosCostoUsd: number | null
  escenas: readonly { generacion: Generacion; creativos: readonly { id: string; url: string | null }[] }[]
  formatosExtra: readonly { generacion: Generacion; creativos: readonly { url: string | null }[] }[]
  /** La más nueva primero. */
  aprobaciones: readonly { version: number; aprobadoEn: string }[]
}

export type ResumenFinal = {
  marca: string
  motos: { modelo: string; precio: string; promo: string }[]
  texto: string | null
  diseno: string
  fondo: string | null
  imagenes: { cantidad: number; motor: string | null } | null
  formatosExtra: number
  aprobacion: { version: number; aprobadoEn: string } | null
  costoIa: { usd: number; aprox: boolean }
}

function nombreDeDiseno(plantilla: PromocionVista['plantilla']): string {
  if (esCopiaFiel(plantilla)) return 'Copia fiel de tu referencia'
  if (esGrilla(plantilla)) return 'Grilla de motos'
  if (esPlantillaDiseno(plantilla)) return PLANTILLAS_DISENO[plantilla].nombre
  if (esPlantillaClasica(plantilla)) return PLANTILLAS[plantilla].nombre
  return 'Sin elegir'
}

export function resumenFinal(e: EntradaResumen): ResumenFinal {
  const p = e.promocion
  const motos = [
    { modelo: p.modelo, precio: formatearPrecio(p.datos.precio), promo: lineaPromo(p.datos.promo) },
    ...p.motosExtra.map((m) => ({ modelo: m.modelo, precio: formatearPrecio(m.precio), promo: lineaPromo(m.promo) })),
  ]

  // Costo: una estimación sin confirmar no gastó nada; una imagen de la tanda se pagó en la tanda; a una generación cortada le puede faltar el costo real.
  let usd = (e.textosCostoUsd ?? 0)
  let aprox = false
  for (const g of [...e.escenas.map((x) => x.generacion), ...e.formatosExtra.map((x) => x.generacion)]) {
    if (g.estado === 'estimada' || g.deTanda) continue
    if (g.costoRealUsd === null) aprox = true
    else usd += g.costoRealUsd
  }

  const conImagen = e.escenas.flatMap((x) => x.creativos.filter((c) => c.url !== null))
  const generada = e.escenas.find((x) => x.creativos.some((c) => c.url !== null))
  const clasicaOdiseno = !esCopiaFiel(p.plantilla) && !esGrilla(p.plantilla)
  return {
    marca: e.marca,
    motos,
    texto: p.titular ?? p.copy?.titular ?? null,
    diseno: nombreDeDiseno(p.plantilla),
    fondo: clasicaOdiseno && esFondo(p.fondo) ? INFO_FONDO[p.fondo].nombre : null,
    imagenes: conImagen.length > 0 ? { cantidad: conImagen.length, motor: generada?.generacion.motor ?? null } : null,
    formatosExtra: e.formatosExtra.reduce((n, f) => n + f.creativos.filter((c) => c.url !== null).length, 0),
    aprobacion: e.aprobaciones[0] ? { version: e.aprobaciones[0].version, aprobadoEn: e.aprobaciones[0].aprobadoEn } : null,
    costoIa: { usd, aprox },
  }
}
