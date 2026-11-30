'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { postEstimacionTanda } from '@/components/creativos/api'
import { CompuertaImagen } from '@/components/imagenes/compuerta-imagen'
import type { InspiracionElegible } from '@/lib/imagenes/inspiraciones'
import { ElegirInspiracion } from '@/components/imagenes/elegir-inspiracion'
import { OpcionesImagen } from '@/components/imagenes/opciones-imagen'
import { PedirCambioImagen } from '@/components/imagenes/pedir-cambio-imagen'
import { VersionesImagen } from '@/components/imagenes/versiones-imagen'
import { formatearUsdCorto } from '@/lib/costos/formato'
import { opcionesDeImagen } from '@/lib/imagenes/opciones'
import { versionesDeImagen } from '@/lib/productor/pantalla'
import { fondoAlDescribir } from '@/lib/promocion/fondos'
import { faltaPedidoDeFondo, limpiarDescripcion, MENSAJE_FALTA_DESCRIPCION } from '@/lib/promocion/escena'
import { detalleCostoLote, formatearCostoLote } from '@/lib/promocion/costos'
import type { ResultadoCompresion } from '@/lib/productor/redimensionar'
import { ESTILOS, limitesTexto, POSICIONES } from '@/lib/promocion/plantillas'
import type { TandaVista } from '@/lib/promocion/tanda/pantalla'
import { esFondo, esPlantilla, esPlantillaClasica, ESTILOS_PLACA, estiloDe, plantillaDe, POSICIONES_MOTO, POSICIONES_TEXTO, posicionTextoDe, type EstiloPlaca, type PosicionMoto, type PosicionTexto, type PromocionVista } from '@/lib/promocion/tipos'
import { patchPromocion, postAntecedentes, postReverificacion, postTextos, type Fallo } from './api'
import { CLAVES_COPIA_FIEL } from '@/lib/promocion/diseno/validar'
import type { Diseno, Ocultable } from '@/lib/promocion/diseno/tipos'
import { esCopiaFiel, MOTOR_COPIA_POR_DEFECTO } from '@/lib/promocion/copia/tipos'
import { loQueSeReemplaza, ocultosQueSePisan, type CampoDeLote, type Reemplazo } from '@/lib/promocion/tanda/reemplazos'
import { rotuloLote } from '@/lib/promocion/lote/grupos'
import { BarraAccion } from '@/components/ui/barra-accion'
import { EdicionTexto } from './edicion-texto'
import { EstadoVerificacion } from './estado-verificacion'
import { GrillaComparacion } from './grilla-comparacion'
import { ImagenesCopiaTanda } from './imagenes-copia-tanda'
import { MostrarTextos } from './mostrar-textos'
import type { FuentesPlaca } from './placa'
import { PromoDePieza } from './promo-de-pieza'
import { ImagenesLote } from './imagenes-lote'
import { enLotes } from './lote'
import { TextoDePieza } from './texto-de-pieza'
import { boton, botonPrincipal, campo, Estado, tarjetaOpcion } from './ui'

/** Cuántas llamadas van en vuelo a la vez: el modelo no se satura y un error no frena a las demás. */
const CONCURRENCIA = 3
const VARIANTES = 2
const NOMBRE_CAMPO: Record<CampoDeLote, string> = { lineaExtra: 'línea extra', fondoDescripcion: 'descripción del fondo', inspiracionFotoId: 'foto de inspiración', fondo: 'fondo', plantilla: 'diseño', posicionMoto: 'posición de la moto', diseno: 'ajustes del diseño', ocultos: 'textos sacados de la placa' }
/** Cómo se llama en pantalla lo que una pieza tenía antes de aplicar a todas (los ids internos no se muestran). */
const antesLegible = (campo: CampoDeLote, antes: string) => (campo === 'plantilla' && antes === 'copia_fiel' ? 'Copia fiel de tu referencia' : antes)
const NOMBRE_MOTO: Record<PosicionMoto, string> = { izquierda: 'Izquierda', centro: 'Centro', derecha: 'Derecha' }

type Fase = 'quieta' | 'trabajando' | 'ok' | 'error'
type Estadito = { promocion: PromocionVista; fase: Fase; mensaje: string | null }
type Resultado = { ok: true; promocion: PromocionVista } | Fallo
type Operacion = (h: PromocionVista) => Promise<Resultado>

const titulo = 'mb-2 text-xs font-semibold tracking-widest text-(--color-tenue) uppercase'
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Texto, imagen y diseño elegidos: se puede aprobar (la placa la arma el servidor al aprobar). */
const estaLista = (p: PromocionVista) => p.estado === 'borrador' && p.copy !== null && p.escenaCreativoId !== null && p.plantilla !== null

/** Qué le falta a una pieza en borrador para poder aprobarla, en castellano. */
function faltaDe(p: PromocionVista, tieneOpciones: boolean, usable: boolean): string[] {
  const falta: string[] = []
  if (p.copy === null) falta.push(tieneOpciones ? 'elegir el texto' : 'escribir el texto para publicar')
  const copia = esCopiaFiel(p.plantilla)
  if (p.plantilla === null || (p.fondo === null && !copia)) falta.push('diseño y fondo')
  if (p.escenaCreativoId === null) falta.push('imagen')
  else if (copia && !usable) falta.push('imagen con los textos revisados')
  return falta
}

/**
 * La tanda: una promoción por marca, una pantalla. Los lotes (analizar, escribir, diseño,
 * imagen, aprobar) son UN click que muestra el total y corre las llamadas de siempre por
 * promoción con concurrencia 3; cada tarjeta tiene su estado y su reintento (ADR-028).
 * La imagen sigue siendo la compuerta de costo: Ver precio → Confirmar US$ X.
 */
export function Tanda({
  tanda,
  puedeEditar,
  habilitado,
  costoAntecedentesUsd,
  costoTextosUsd,
  apagado,
  topeUsd,
  motor: motorInicial,
  periodo,
  inspiraciones = [],
  comprimirFoto,
  esperaGuardadoMs,
  fuentes,
}: {
  tanda: TandaVista
  puedeEditar: boolean
  /** Hay clave de OpenAI (el booleano, nunca el valor). */
  habilitado: boolean
  costoAntecedentesUsd: number | null
  costoTextosUsd: number | null
  /** Por qué no se puede generar la imagen (sin clave o sin tope), en castellano, o null. */
  apagado: string | null
  topeUsd: number | null
  motor: string
  /** El período de la pantalla (?desde&hasta): el análisis de cada promoción mira el mismo que la comparación. */
  periodo?: { desde: string; hasta: string }
  /** Las de inspiración ya subidas, para reusar una. */
  inspiraciones?: readonly InspiracionElegible[]
  /** Solo para probar la subida de la foto de inspiración sin un navegador real. */
  comprimirFoto?: (archivo: File) => Promise<ResultadoCompresion>
  /** Solo para probar el guardado automático del texto de cada pieza sin esperar. */
  esperaGuardadoMs?: number
  /** Las fuentes de la placa: con ellas se arma la grilla para comparar las placas. */
  fuentes?: FuentesPlaca
}) {
  const router = useRouter()
  const vivas = tanda.hijas.filter((h) => h.promocion.estado !== 'descartada')
  const [estado, setEstado] = useState<Record<string, Estadito>>(() => Object.fromEntries(vivas.map((h) => [h.promocion.id, { promocion: h.promocion, fase: 'quieta', mensaje: null }])))
  // Si el servidor trae una revisión más nueva (después de un refresh), esa manda.
  for (const h of vivas) {
    const local = estado[h.promocion.id]
    if (!local || h.promocion.revision > local.promocion.revision) setEstado((e) => ({ ...e, [h.promocion.id]: { promocion: h.promocion, fase: 'quieta', mensaje: null } }))
  }
  const [resumen, setResumen] = useState<string | null>(null)
  // Qué piezas salieron bien y cuáles no en el último lote, con lo necesario para reintentar SOLO las que fallaron.
  const [detalleLote, setDetalleLote] = useState<{ listas: string[]; falladas: string[]; fallidasIds: string[]; op: Operacion; ok: (cuantas: number) => string } | null>(null)
  // Lo que se aplica a todas parte de lo que ya tiene la primera promoción en borrador.
  const base = vivas.map((h) => h.promocion).find((p) => p.estado === 'borrador')
  const [estilo, setEstilo] = useState<EstiloPlaca>(base && esPlantillaClasica(base.plantilla) ? estiloDe(base.plantilla) : 'degradado')
  const [posicion, setPosicion] = useState<PosicionTexto>(base && esPlantillaClasica(base.plantilla) ? posicionTextoDe(base.plantilla) : 'abajo')
  const [fondo, setFondo] = useState<string>(base?.fondo ?? 'fondo_estudio')
  const [moto, setMoto] = useState<PosicionMoto>(base?.posicionMoto ?? 'centro')
  const [descripcion, setDescripcion] = useState(base?.fondoDescripcion ?? '')
  const [lineaExtra, setLineaExtra] = useState(base?.lineaExtra ?? '')
  const [extraTocada, setExtraTocada] = useState(false)
  const [modoInspiracion, setModoInspiracion] = useState<'ambiente' | 'diseno'>(base?.inspiracionModo ?? 'ambiente')
  const [inspiracion, setInspiracion] = useState<{ id: string; url: string | null } | null>(tanda.inspiracion && !tanda.inspiracion.borrada ? { id: tanda.inspiracion.id, url: tanda.inspiracion.url } : null)
  const enCurso = useRef(false)
  const [corriendo, setCorriendo] = useState(false)
  const ultima = useRef<Record<string, Operacion>>({})
  const opciones = opcionesDeImagen('promocion', motorInicial)
  // Copia fiel (ADR-040): se elige UNA vez para toda la tanda. Con ella no hay fondo que elegir.
  const [modoCopia, setModoCopia] = useState<boolean>(base !== undefined && esCopiaFiel(base.plantilla))
  const [cambiandoReferencia, setCambiandoReferencia] = useState(false)
  const [ocultos, setOcultos] = useState<Ocultable[]>(base?.diseno?.ocultos ?? [])
  const [ocultosTocados, setOcultosTocados] = useState(false)
  // La copia fiel escribe mejor con Gemini 3 Pro Image: si la persona no eligió motor, ese es el del modo.
  const [motorElegido, setMotorElegido] = useState<string | null>(null)
  const motor = motorElegido ?? (modoCopia ? MOTOR_COPIA_POR_DEFECTO : opciones.motorPorDefecto)
  const [cantidad, setCantidad] = useState(VARIANTES)
  const [confirmacion, setConfirmacion] = useState<Reemplazo[] | null>(null)

  const ps = vivas.map((h) => estado[h.promocion.id]?.promocion ?? h.promocion)
  const borradores = ps.filter((p) => p.estado === 'borrador')
  // Una pieza de copia fiel solo está lista si su imagen está revisada OK y es de sus textos de hoy (la base lo exige al aprobar).
  const copiaDe = (id: string) => tanda.hijas.find((h) => h.promocion.id === id)?.copia ?? null
  const listas = ps.filter((p) => estaLista(p) && (!esCopiaFiel(p.plantilla) || copiaDe(p.id)?.usable === true))
  const aprobadas = ps.filter((p) => p.estado === 'aprobada')
  const puede = puedeEditar && !corriendo
  const n = borradores.length
  const creativos = tanda.escenas.flatMap((e) => e.creativos)
  const esMotos = tanda.tipo === 'motos'
  const esTextos = tanda.tipo === 'textos'
  // "TRK 502 · 3 marcas", "5 motos · Benelli Store Quilmes", "TRK 502 · 3 textos".
  const rotulo = rotuloLote(tanda.tipo, ps.map((p) => ({ modelo: p.modelo, marca_id: p.marcaId, grupo: p.grupo, variante: p.variante })))

  /** Cómo se llama cada pieza en pantalla: "Texto 2" en un lote de textos, la marca en los demás. */
  const nombreDe = (p: PromocionVista) => (esTextos ? `Texto ${p.variante ?? ''}`.trim() : (tanda.hijas.find((h) => h.promocion.id === p.id)?.marca.nombre ?? p.modelo))

  function poner(id: string, parcial: Partial<Estadito>) {
    setEstado((e) => ({ ...e, [id]: { ...e[id]!, ...parcial } }))
  }

  /** Corre `op` sobre cada promoción (3 a la vez). Un doble click no lanza dos lotes. */
  /** Devuelve cuántas fallaron (o null si no corrió: otro lote en curso o nada que hacer). */
  async function lote(destino: readonly PromocionVista[], op: Operacion, ok: (cuantas: number) => string): Promise<number | null> {
    if (enCurso.current || destino.length === 0) return null
    enCurso.current = true
    setCorriendo(true)
    setResumen(null)
    setDetalleLote(null)
    for (const p of destino) {
      ultima.current[p.id] = op
      poner(p.id, { fase: 'trabajando', mensaje: null })
    }
    const resultados = await enLotes(destino, CONCURRENCIA, (p) => op(p))
    let bien = 0
    destino.forEach((p, i) => {
      const r = resultados[i]!
      if (r instanceof Error) poner(p.id, { fase: 'error', mensaje: 'No se pudo completar. Probá de nuevo.' })
      else if (!r.ok) poner(p.id, { fase: 'error', mensaje: r.errores && r.errores.length > 0 ? r.errores.join(' ') : r.error })
      else {
        bien++
        poner(p.id, { fase: 'ok', promocion: r.promocion, mensaje: null })
      }
    })
    const mal = destino.length - bien
    setResumen(`${ok(bien)}${mal > 0 ? `, ${plural(mal, 'con error', 'con error')}` : ''}`)
    if (mal > 0) {
      const fallidas = destino.filter((_, i) => {
        const r = resultados[i]!
        return r instanceof Error || !r.ok
      })
      setDetalleLote({
        listas: destino.filter((p) => !fallidas.includes(p)).map(nombreDe),
        falladas: fallidas.map(nombreDe),
        fallidasIds: fallidas.map((p) => p.id),
        op,
        ok,
      })
    }
    enCurso.current = false
    setCorriendo(false)
    router.refresh()
    return mal
  }

  const analizar = () => lote(borradores, async (p) => postAntecedentes(p.id, periodo).then((r) => (r.ok ? { ok: true as const, promocion: r.promocion } : r)), (k) => `${plural(k, 'análisis hecho', 'análisis hechos')}`)
  const escribir = () => lote(borradores, async (p) => postTextos(p.id, { revision: p.revision }).then((r) => (r.ok ? { ok: true as const, promocion: r.promocion } : r)), (k) => `${plural(k, 'texto escrito', 'textos escritos')}`)
  const limites = limitesTexto(posicion)
  const extraConEmoji = /\p{Extended_Pictographic}/u.test(lineaExtra)
  // Al costado la moto no puede quedar al centro (el texto va del lado opuesto): se resuelve acá, antes de mandar.
  const motoFinal: PosicionMoto = posicion === 'costado' && moto === 'centro' ? 'izquierda' : moto
  const descLote = descripcion.trim() === '' ? null : descripcion.trim()
  const extraLote = lineaExtra.trim() === '' ? null : lineaExtra.trim()
  // La línea extra común solo existe en marcas y motos. En 'textos' cada pieza tiene la suya (y su titular, promo y precio):
  // no se toca. Y si las placas ya tienen líneas distintas, no se pisan en silencio: solo si la persona escribió una a propósito.
  const extraIgual = borradores.every((p) => (p.lineaExtra ?? null) === (borradores[0]?.lineaExtra ?? null))
  const mandaExtra = !esTextos && (extraTocada || extraIgual)
  // Lo del formulario que todavía no está en las promociones (la estimación lee lo guardado).
  const ocultosDe = (p: PromocionVista): Ocultable[] => p.diseno?.ocultos ?? []
  const clave = (o: readonly string[]) => [...o].sort().join(',')
  // Si las piezas ya tenían textos sacados distintos no se pisan en silencio: solo si la persona tocó las casillas a propósito.
  const mandaOcultos = ocultosTocados || borradores.every((p) => clave(ocultosDe(p)) === clave(ocultosDe(borradores[0]!)))
  const sinAplicarCopia = borradores.some(
    (p) => !esCopiaFiel(p.plantilla) || (p.inspiracionFotoId ?? null) !== (inspiracion?.id ?? null) || (p.inspiracionModo ?? 'ambiente') !== 'diseno' || (mandaOcultos && clave(ocultosDe(p)) !== clave(ocultos)),
  )
  const sinAplicarClasico = borradores.some(
    (p) =>
      p.plantilla !== plantillaDe(estilo, posicion) ||
      p.fondo !== fondo ||
      p.posicionMoto !== motoFinal ||
      (p.fondoDescripcion ?? null) !== (descLote === null ? null : limpiarDescripcion(descLote)) ||
      (mandaExtra && (p.lineaExtra ?? null) !== extraLote) ||
      (p.inspiracionFotoId ?? null) !== (inspiracion?.id ?? null) ||
      (p.inspiracionModo ?? 'ambiente') !== modoInspiracion,
  )
  const sinAplicar = modoCopia ? sinAplicarCopia : sinAplicarClasico
  const faltaFondo = !modoCopia && esFondo(fondo) && faltaPedidoDeFondo(fondo, descripcion, inspiracion !== null)
  function escribirDescripcion(x: string) {
    // La primera descripción con el estudio por defecto: el fondo pasa a "solo mi descripción".
    const nuevo = fondoAlDescribir(fondo, descripcion, x)
    if (nuevo) setFondo(nuevo)
    setDescripcion(x)
  }
  /** El diseño de la copia fiel de una pieza: solo lo que la IA escribe (frase, condición, botón, precio) y los textos sacados que valen para todas. */
  const disenoCopiaDe = (p: PromocionVista): Diseno | null => {
    const resto: Record<string, unknown> = {}
    for (const k of CLAVES_COPIA_FIEL) if (k !== 'ocultos' && p.diseno?.[k] !== undefined) resto[k] = p.diseno[k]
    const sacados = mandaOcultos ? ocultos : ocultosDe(p)
    if (sacados.length > 0) resto.ocultos = sacados
    return Object.keys(resto).length > 0 ? (resto as Diseno) : null
  }
  const aplicarCopiaYa = () =>
    lote(
      borradores,
      (p) =>
        patchPromocion(p.id, {
          revision: p.revision,
          plantilla: 'copia_fiel',
          inspiracionFotoId: inspiracion?.id ?? null,
          inspiracionModo: 'diseno',
          // El diseño solo viaja si cambia: si no, el servidor conserva lo que la copia fiel admite.
          ...(mandaOcultos && JSON.stringify(disenoCopiaDe(p)) !== JSON.stringify(p.diseno ?? null) ? { diseno: disenoCopiaDe(p) } : {}),
        }),
      (k) => `Copia fiel aplicada en ${plural(k, 'promoción', 'promociones')}`,
    )
  const aplicarDisenoYa = () =>
    modoCopia
      ? aplicarCopiaYa()
      : lote(
      borradores,
      (p) =>
        patchPromocion(p.id, {
          revision: p.revision,
          plantilla: plantillaDe(estilo, posicion),
          fondo,
          posicionMoto: motoFinal,
          fondoDescripcion: descripcion.trim() === '' ? null : descripcion.trim(),
          ...(mandaExtra ? { lineaExtra: extraLote } : {}),
          inspiracionFotoId: inspiracion?.id ?? null,
          // Solo si hace falta (alguna ya está en 'diseno' o se pide): así lo de siempre viaja igual.
          ...(modoInspiracion !== 'ambiente' || borradores.some((p2) => (p2.inspiracionModo ?? 'ambiente') !== 'ambiente') ? { inspiracionModo: modoInspiracion } : {}),
        }),
      (k) => `Diseño y fondo aplicados en ${plural(k, 'promoción', 'promociones')}`,
    )
  /**
   * Aplicar a todas puede pisar lo que cada pieza tiene propio (otra línea extra, otro fondo…). Si es así no
   * aplica: muestra la lista y espera "Aplicar igual". Devuelve null cuando no corrió (hay que confirmar).
   */
  const aplicarDiseno = async (): Promise<number | null> => {
    const cualEs = (p: { id: string }) => nombreDe(ps.find((x) => x.id === p.id)!)
    const reemplazos = modoCopia
      ? [
          // Pasar a la copia fiel no pisa en silencio lo que cada pieza tenía propio; los textos sacados tampoco.
          ...loQueSeReemplaza(borradores, { plantilla: 'copia_fiel', inspiracionFotoId: inspiracion?.id ?? null }, cualEs),
          ...(mandaOcultos ? ocultosQueSePisan(borradores.map((p) => ({ id: p.id, ocultos: ocultosDe(p) })), ocultos, cualEs) : []),
        ]
      : // Pasar a otra plantilla también avisa si alguna pieza tenía la copia fiel: es lo que había elegido.
        loQueSeReemplaza(
          borradores,
          {
            plantilla: plantillaDe(estilo, posicion),
            fondo,
            posicionMoto: motoFinal,
            fondoDescripcion: descLote === null ? null : limpiarDescripcion(descLote),
            inspiracionFotoId: inspiracion?.id ?? null,
            ...(mandaExtra ? { lineaExtra: extraLote } : {}),
          },
          cualEs,
        )
    if (reemplazos.length > 0) {
      setConfirmacion(reemplazos)
      return null
    }
    return aplicarDisenoYa()
  }
  const usarImagen = (creativoId: string) => lote(borradores, (p) => patchPromocion(p.id, { revision: p.revision, escenaCreativoId: creativoId }), (k) => `Imagen elegida en ${plural(k, 'promoción', 'promociones')}`)
  /** Elegir un texto no cuesta nada: manda solo el número de opción, el texto sale de lo guardado. */
  const elegirTexto = (p: PromocionVista, opcion: number) => lote([p], (h) => patchPromocion(h.id, { revision: h.revision, copyOpcion: opcion }), () => 'Texto elegido')
  const sinTextoElegido = vivas.filter((h) => {
    const p = estado[h.promocion.id]?.promocion ?? h.promocion
    return p.estado === 'borrador' && p.copy === null && h.textos !== null && !h.textos.desactualizado
  })
  const usarOpcionUno = () => lote(sinTextoElegido.map((h) => estado[h.promocion.id]?.promocion ?? h.promocion), (h) => patchPromocion(h.id, { revision: h.revision, copyOpcion: 1 }), (k) => `Opción 1 elegida en ${plural(k, 'pieza', 'piezas')}`)
  const aprobarTodas = () => lote(listas, (p) => patchPromocion(p.id, { revision: p.revision, accion: 'aprobar' }), (k) => plural(k, 'aprobada', 'aprobadas'))

  /**
   * Usa esa imagen en las placas en borrador de UNA moto. No pasa por lote(): se llama mientras se generan
   * varias motos a la vez, y cada moto toca solo sus propias promociones (cada PATCH con su revisión).
   */
  async function usarImagenEnPiezas(ids: readonly string[], creativoId: string, sinDestino: string, hecho: (cuantas: number) => string): Promise<string | null> {
    const destino = ids.map((id) => revisiones.current[id]).filter((p): p is PromocionVista => p !== undefined && p.estado === 'borrador')
    let falla: string | null = null
    if (destino.length === 0) falla = sinDestino
    for (const p of destino) {
      const r = await patchPromocion(p.id, { revision: revisiones.current[p.id]!.revision, escenaCreativoId: creativoId })
      if (r.ok) {
        revisiones.current[p.id] = r.promocion
        poner(p.id, { fase: 'ok', promocion: r.promocion, mensaje: null })
      } else {
        const mensaje = r.errores && r.errores.length > 0 ? r.errores.join(' ') : r.error
        poner(p.id, { fase: 'error', mensaje })
        falla ??= mensaje
      }
    }
    setResumen(hecho(destino.length))
    router.refresh()
    return falla
  }
  async function usarImagenEnMoto(grupo: number, creativoId: string): Promise<string | null> {
    const g = tanda.grupos.find((x) => x.grupo === grupo)
    return usarImagenEnPiezas(g?.hijaIds ?? [], creativoId, 'No hay placas en borrador de esta moto para ponerle la imagen.', (k) => `Imagen elegida en ${plural(k, 'placa', 'placas')} de ${g?.modelo ?? 'la moto'}`)
  }
  /** La copia fiel: la imagen va a las piezas que piden ESOS textos. */
  const usarImagenDeCopia = (ids: readonly string[], creativoId: string) =>
    usarImagenEnPiezas(ids, creativoId, 'No hay piezas en borrador que pidan los textos de esta imagen.', (k) => `Imagen elegida en ${plural(k, 'pieza', 'piezas')}`)
  // La revisión más nueva de cada promoción, a mano para los guardados que corren en paralelo.
  const revisiones = useRef<Record<string, PromocionVista>>({})
  for (const p of ps) if (!revisiones.current[p.id] || p.revision >= revisiones.current[p.id]!.revision) revisiones.current[p.id] = p

  const sinAsistente = !habilitado ? 'Esta función está apagada en este momento: falta la clave de OpenAI. Avisale a quien administra el sistema.' : null
  const difieren = !tanda.comparten.ok ? tanda.comparten.difieren.join(', ') : null
  // Con la copia fiel alcanza con la referencia (no hay fondo que elegir); lo demás de la copia se aplica solo antes de estimar.
  const listoParaEstimar = n > 0 && (modoCopia ? inspiracion !== null : sinAplicar || borradores.every((p) => p.plantilla !== null && p.fondo !== null))

  /** Lo que no se aplicó se aplica ANTES de estimar: si falla en alguna, no se estima. */
  const aplicarAntes = async () => (sinAplicar ? (await aplicarDiseno()) === 0 : true)

  const sinTextos = borradores.some((p) => p.copy === null && !vivas.some((h) => h.promocion.id === p.id && h.textos !== null))
  const siguiente =
    sinTextos
      ? `escribir el texto para publicar de las que no tienen (con IA: botón "Escribir textos"; a mano: en "Ajustar esta pieza").`
      : sinTextoElegido.length > 0
        ? `elegir el texto de cada pieza (abajo, en "Piezas") o usar la opción 1 en todas.`
        : modoCopia && inspiracion === null
          ? 'elegir la foto de tu referencia (una vez, para todas).'
          : modoCopia && sinAplicar
            ? 'aplicar la copia fiel a todas.'
            : !modoCopia && (borradores.some((p) => p.plantilla === null || (p.fondo === null && !esCopiaFiel(p.plantilla))) || sinAplicar)
          ? 'elegir el diseño y el fondo y aplicarlos a todas.'
          : borradores.some((p) => p.escenaCreativoId === null)
            ? 'ver el precio de la imagen y elegirla.'
            : listas.length > 0
              ? 'aprobar las listas.'
              : 'revisar las piezas.'

  /** La URL de la imagen elegida, buscada en las escenas de todas las motos de la tanda. */
  const urlDeEscena = (id: string | null): string | null =>
    id === null ? null : [...tanda.escenas, ...tanda.grupos.flatMap((g) => g.escenas)].flatMap((e) => e.creativos).find((c) => c.id === id)?.url ?? null

  const tarjeta = (h: (typeof vivas)[number]) => {
    const e = estado[h.promocion.id] ?? { promocion: h.promocion, fase: 'quieta' as Fase, mensaje: null }
    const p = e.promocion
    const reintentar = ultima.current[p.id]
    // En un lote de textos todas son de la misma marca: la pieza se llama "Texto N".
    const nombre = esTextos ? `Texto ${p.variante ?? ''}`.trim() : h.marca.nombre
    const copiaPieza = esCopiaFiel(p.plantilla)
    return (
      <li key={p.id} className="space-y-2 rounded-lg border border-(--color-borde) p-3">
        {h.miniatura ? <img src={h.miniatura} alt={`Miniatura de ${nombre}`} loading="lazy" className="w-full rounded-md" /> : <div className="aspect-[4/5] rounded-md border border-dashed border-(--color-borde)" aria-hidden />}
        <p className="font-semibold">{nombre}</p>
        {esTextos && <EdicionTexto promocion={p} puede={puedeEditar} alGuardar={(np) => poner(p.id, { promocion: np })} {...(esperaGuardadoMs !== undefined ? { esperaGuardadoMs } : {})} />}
        {p.estado === 'borrador' && <PromoDePieza promocion={p} puede={puede} tieneTextos={h.textos !== null || p.copy !== null} alGuardar={(np) => poner(p.id, { promocion: np })} />}
        <p className="text-xs text-(--color-tenue)">
          {p.estado === 'aprobada' ? 'Aprobada' : p.estado === 'descartada' ? 'Descartada' : estaLista(p) && (!copiaPieza || h.copia?.usable === true) ? 'Lista para aprobar' : `Falta: ${faltaDe(p, h.textos !== null, h.copia?.usable === true).join(', ')}`}
        </p>
        {copiaPieza && p.estado === 'borrador' && h.copia && (
          <div className="space-y-1" data-testid="copia-de-la-pieza">
            {h.copia.verificacion && (
              <EstadoVerificacion
                verificacion={h.copia.verificacion}
                puedeEditar={puede}
                reverificar={async (aceptado) => {
                  const r = await postReverificacion(p.escenaCreativoId ?? '', aceptado)
                  if (r.ok) router.refresh()
                  return r
                }}
              />
            )}
            {h.copia.textosVigentes === false && <p className="text-xs text-(--color-aviso)">Cambiaste los textos: la imagen tiene los anteriores. Generá otra.</p>}
            {puede && (
              <Link href={`/promocionar/${p.id}?paso=4&parte=imagen`} className={boton}>
                Generar otra para esta pieza
              </Link>
            )}
          </div>
        )}
        {p.estado === 'borrador' && h.textos && (
          <TextoDePieza opciones={h.textos.opciones} elegido={p.copy} desactualizado={h.textos.desactualizado} puede={puede} alElegir={(n) => void elegirTexto(p, n)} />
        )}
        {e.fase === 'trabajando' && <p role="status" className="text-xs text-(--color-tenue)">Trabajando…</p>}
        {e.fase === 'error' && (
          <div role="alert" className="space-y-1 rounded-md border border-(--color-falta) px-2 py-1.5 text-xs">
            <p>{e.mensaje}</p>
            {reintentar && puede && (
              <button type="button" className={boton} onClick={() => void lote([p], reintentar, () => 'Reintento hecho')}>
                Reintentar
              </button>
            )}
          </div>
        )}
        <Link href={`/promocionar/${p.id}?paso=${p.pasoActual}`} className={boton}>
          {p.estado === 'borrador' ? 'Ajustar esta pieza' : 'Abrir'}
        </Link>
      </li>
    )
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-(--color-tenue)">
        {rotulo} · {aprobadas.length} de {ps.length} aprobadas
      </p>

      {puedeEditar && n > 0 && (
        <p role="status" aria-label="Lo que sigue" className="rounded-md border border-(--color-borde) px-3 py-2 text-sm">
          <span className="font-medium">Lo que sigue: </span>
          {siguiente}
        </p>
      )}

      {puedeEditar && n > 0 && (
        <section aria-label="Acciones en lote" className="space-y-6 rounded-lg border border-(--color-borde) px-4 py-4">
          <h2 className={titulo}>En lote</h2>
          {sinAsistente && <Estado>{sinAsistente}</Estado>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={boton} title={detalleCostoLote(costoAntecedentesUsd, n)} disabled={!puede || !habilitado} onClick={() => void analizar()}>
              Analizar las {n} · {formatearCostoLote(costoAntecedentesUsd, n)}
            </button>
            <button type="button" className={boton} title={detalleCostoLote(costoTextosUsd, n)} disabled={!puede || !habilitado} onClick={() => void escribir()}>
              Escribir textos de las {n} · {formatearCostoLote(costoTextosUsd, n)}
            </button>
          </div>

          <fieldset disabled={!puede} className="min-w-0 space-y-4">
            <legend className="text-sm font-medium">Diseño, fondo y texto para todas</legend>
            <div role="radiogroup" aria-label="Cómo se arma la placa" className="grid gap-2 sm:grid-cols-2">
              <label className={tarjetaOpcion}>
                <input type="radio" name="tanda-modo" checked={!modoCopia} onChange={() => setModoCopia(false)} className="mt-1" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Plantilla de diseño y fondo</span>
                  <span className="block text-xs text-(--color-tenue)">Las plantillas de siempre: elegís el estilo y el fondo, y los textos los dibuja la plantilla.</span>
                </span>
              </label>
              <label className={tarjetaOpcion}>
                <input type="radio" name="tanda-modo" checked={modoCopia} onChange={() => setModoCopia(true)} className="mt-1" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Copia fiel de tu referencia</span>
                  <span className="block text-xs text-(--color-tenue)">Subís una placa que te guste, una sola vez para todas: la IA la copia con tu moto y tus datos. Antes de aprobar, se revisan solos los textos.</span>
                </span>
              </label>
            </div>
            {modoCopia && (
              <div className="space-y-4" data-testid="copia-fiel-de-la-tanda">
                {inspiracion && !cambiandoReferencia ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="font-medium text-(--color-ok)">✓ Referencia elegida</span>
                    {puede && (
                      <button type="button" className={boton} onClick={() => setCambiandoReferencia(true)}>
                        Cambiar
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">{inspiracion ? 'Subí o elegí otra referencia' : 'Subí o elegí la placa que querés copiar'}</p>
                    <ElegirInspiracion
                      inspiraciones={inspiraciones}
                      ocupado={!puede}
                      alElegir={(f) => {
                        setInspiracion({ id: f.id, url: f.url })
                        setCambiandoReferencia(false)
                      }}
                      {...(comprimirFoto ? { comprimirFoto } : {})}
                    />
                  </div>
                )}
                <MostrarTextos
                  ocultos={ocultos}
                  onCambiar={(o) => {
                    setOcultos(o)
                    setOcultosTocados(true)
                  }}
                  deshabilitado={!puede}
                />
                <p className="text-xs text-(--color-tenue)">
                  La IA escribe el modelo, el precio, la condición, la frase, el botón y el lugar de cada pieza con sus datos. Si las marcas piden los mismos textos comparten imagen; si no, se genera una por juego de textos. Lo que saques acá vale para todas. Sin fondo que elegir: copia el de la referencia.
                </p>
              </div>
            )}
            {!modoCopia && (
            <>
            <div role="radiogroup" aria-label="Estilo" className="grid gap-2 sm:grid-cols-2">
              {ESTILOS_PLACA.map((id) => (
                <label key={id} className={tarjetaOpcion}>
                  <input type="radio" name="tanda-estilo" checked={estilo === id} onChange={() => setEstilo(id)} className="mt-1" />
                  <span className="font-medium">{ESTILOS[id].nombre}</span>
                </label>
              ))}
            </div>
            <div role="radiogroup" aria-label="Dónde va el texto" className="grid gap-2 sm:grid-cols-3">
              {POSICIONES_TEXTO.map((id) => (
                <label key={id} className={tarjetaOpcion}>
                  <input
                    type="radio"
                    name="tanda-posicion-texto"
                    checked={posicion === id}
                    onChange={() => {
                      setPosicion(id)
                      if (id === 'costado' && moto === 'centro') setMoto('izquierda')
                    }}
                    className="mt-1"
                  />
                  <span className="font-medium">{POSICIONES[id].nombre}</span>
                </label>
              ))}
            </div>
            <div role="radiogroup" aria-label="Dónde va la moto" className="grid gap-2 sm:grid-cols-3">
              {POSICIONES_MOTO.map((id) => (
                <label key={id} className={tarjetaOpcion}>
                  <input type="radio" name="tanda-posicion-moto" checked={motoFinal === id} disabled={id === 'centro' && posicion === 'costado'} onChange={() => setMoto(id)} className="mt-1" />
                  <span className="font-medium">{NOMBRE_MOTO[id]}</span>
                </label>
              ))}
            </div>
            {posicion === 'costado' && <p className="text-xs text-(--color-tenue)">Con el texto al costado, el texto va del lado opuesto a la moto: elegí izquierda o derecha.</p>}
            </>
            )}
            <OpcionesImagen
              opciones={opciones}
              fondo={fondo}
              onFondo={setFondo}
              descripcion={descripcion}
              onDescripcion={escribirDescripcion}
              inspiracion={inspiracion ? { id: inspiracion.id, url: inspiracion.url, borrada: false } : null}
              onInspiracion={(f) => setInspiracion(f === null ? null : { id: f.id, url: f.url })}
              inspiraciones={inspiraciones}
              modoInspiracion={modoInspiracion}
              onModoInspiracion={setModoInspiracion}
              {...(comprimirFoto ? { comprimirFoto } : {})}
              motor={motor}
              onMotor={setMotorElegido}
              cantidad={modoCopia ? Math.min(cantidad, 2) : cantidad}
              onCantidad={setCantidad}
              puede={puede}
              ocupado={false}
              conFondo={!modoCopia}
              calidadAbierta={modoCopia}
              {...(modoCopia
                ? {
                    // Un lote confirma de a 2 variantes por imagen, y el motor del modo es el que escribe mejor los textos.
                    maxVariantes: 2,
                    leyendaDeMotor: (m: { id: string }) => (m.id === MOTOR_COPIA_POR_DEFECTO ? 'Escribe mejor los textos' : 'Más barato, pero escribe peor: puede que tengas que generar otra'),
                  }
                : {})}
              extras={
                esTextos || modoCopia ? undefined : (
                <div className="space-y-1">
                  <label htmlFor="tanda-extra" className="text-sm font-medium">
                    Línea extra (opcional)
                  </label>
                  <input
                    id="tanda-extra"
                    className={campo}
                    value={lineaExtra}
                    maxLength={limites.extra}
                    placeholder="Ej.: Hot Sale · Solo este fin de semana"
                    onChange={(e) => {
                      setLineaExtra(e.target.value)
                      setExtraTocada(true)
                    }}
                  />
                  <p className="text-xs text-(--color-tenue) tabular-nums">
                    {lineaExtra.length}/{limites.extra} · Va en todas las placas. El único precio es el que cargaste en cada una.
                  </p>
                  {extraConEmoji && <p className="text-xs text-(--color-falta)">No puede llevar emojis: no se dibujan en la imagen.</p>}
                  {!extraIgual && !extraTocada && <p className="text-xs text-(--color-aviso)">Las placas tienen líneas extra distintas y se dejan como están. Si escribís una acá, se pone en todas.</p>}
                </div>
                )
              }
            />

            <button type="button" className={boton} disabled={extraConEmoji || (modoCopia && inspiracion === null)} onClick={() => void aplicarDiseno()}>
              Aplicar a las {n}
            </button>
            {confirmacion && (
              <div role="alertdialog" aria-label="Esto reemplaza" className="space-y-2 rounded-md border border-(--color-aviso) px-3 py-2 text-sm">
                <p className="font-medium">Esto reemplaza lo que cada pieza tiene por su cuenta:</p>
                <ul className="list-disc pl-5">
                  {confirmacion.map((r) => (
                    <li key={`${r.pieza}-${r.campo}`}>
                      {r.pieza} → {NOMBRE_CAMPO[r.campo]} (antes: «{antesLegible(r.campo, r.antes)}»)
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={boton}
                    onClick={() => {
                      setConfirmacion(null)
                      void aplicarDisenoYa()
                    }}
                  >
                    Aplicar igual
                  </button>
                  <button type="button" className={boton} onClick={() => setConfirmacion(null)}>
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            {sinAplicar && (
              <p role="status" className="rounded-md border border-(--color-aviso) px-3 py-2 text-sm text-(--color-aviso)">
                Hay cambios sin aplicar: se aplican solos a las {n} (es gratis) al tocar "Ver precio", o apretá "Aplicar a las {n}".
              </p>
            )}
          </fieldset>

          {modoCopia ? (
            <ImagenesCopiaTanda
              tanda={tanda}
              puede={puede}
              listo={listoParaEstimar}
              aviso={inspiracion === null ? 'Primero elegí la foto de tu referencia.' : null}
              apagado={apagado}
              topeUsd={topeUsd}
              motor={motor}
              variantes={Math.min(cantidad, 2)}
              nombreDe={(id) => {
                const x = ps.find((q) => q.id === id)
                return x ? nombreDe(x) : id
              }}
              prepararse={async () => (sinAplicar ? (await aplicarDiseno()) === 0 : true)}
              usarEnPiezas={usarImagenDeCopia}
            />
          ) : esMotos ? (
            <ImagenesLote
              tanda={tanda}
              puede={puede}
              listo={listoParaEstimar && !faltaFondo && !extraConEmoji && (difieren === null || sinAplicar)}
              aviso={
                difieren && !sinAplicar
                  ? `En una moto, las marcas tienen que pedir la misma imagen. Difiere: ${difieren}. Aplicá lo mismo a todas.`
                  : faltaFondo
                    ? MENSAJE_FALTA_DESCRIPCION
                    : !listoParaEstimar
                      ? 'Primero elegí el diseño y el fondo.'
                      : null
              }
              apagado={apagado}
              topeUsd={topeUsd}
              motor={motor}
              prepararse={async () => (sinAplicar ? (await aplicarDiseno()) === 0 : true)}
              usarImagen={usarImagenEnMoto}
            />
          ) : (
          <div className="space-y-3">
            <h3 className="text-sm font-medium">Imagen compartida</h3>
            <p className="text-xs text-(--color-tenue)">{esTextos ? `Se genera UNA imagen para los ${n} textos y cada placa lleva su texto: se paga una sola vez.` : `Se genera UNA imagen para las ${n} y la marca va en el texto de cada placa: se paga una sola vez.`} Ver precio no cuesta nada.</p>
            {difieren && !sinAplicar && <Estado>{`Para una sola imagen tienen que coincidir la foto, el formato, dónde va el texto, el fondo, la descripción, dónde va la moto y la foto de inspiración. Difiere: ${difieren}. Aplicá lo mismo a todas.`}</Estado>}
            <CompuertaImagen
              apagado={apagado}
              puedeEditar={puede}
              deshabilitado={(difieren !== null && !sinAplicar) || !listoParaEstimar || faltaFondo || extraConEmoji}
              antes={aplicarAntes}
              seVaAPedir={listoParaEstimar && esFondo(fondo) ? { fondo, descripcion: descLote, conInspiracion: inspiracion !== null, posicionMoto: motoFinal } : null}
              topeUsd={topeUsd}
              gastadoUsd={tanda.gastadoUsd}
              explicacion="Ver precio no cuesta nada."
              despuesDeListo="Elegí una imagen abajo."
              pedir={() => postEstimacionTanda({ tandaId: tanda.tanda.id, motor, cantidad })}
              desglose={(d) =>
                `${d.cantidad} imágenes para ${d.promociones ?? n} promociones: ${formatearUsdCorto(d.costoEstimadoUsd, { estimado: true })} en total. Una imagen por ${esTextos ? 'texto' : 'marca'} serían ${formatearUsdCorto(d.costoEstimadoUsd * (d.promociones ?? n), { estimado: true })}.`
              }
            >
              {!listoParaEstimar && !difieren && <p className="text-xs text-(--color-tenue)">Primero elegí el diseño y el fondo.</p>}
              {faltaFondo && <p className="text-xs text-(--color-falta)">{MENSAJE_FALTA_DESCRIPCION}</p>}
            </CompuertaImagen>

            <VersionesImagen
              versiones={versionesDeImagen(tanda.escenas.map((e) => e.generacion), creativos)}
              alt={(_c, i) => `Imagen compartida ${i + 1}`}
              puedeEditar={puede}
              usar={{ modo: 'accion', etiqueta: `Usar esta imagen en las ${n}`, alUsar: (id) => void usarImagen(id), bloqueado: !puede, dato: (c) => `En uso en ${(c as { usadaEn?: number }).usadaEn ?? 0} de ${ps.length}` }}
              vacio=""
              accionesDe={(c) =>
                c.url && borradores[0] ? (
                  <PedirCambioImagen creativoId={c.id} promocionId={borradores[0].id} puedeEditar={puede} apagado={apagado} topeUsd={topeUsd} gastadoUsd={tanda.gastadoUsd} />
                ) : null
              }
            />
          </div>

          )}

          <div className="space-y-2">
            <BarraAccion>
              <button type="button" className={botonPrincipal} disabled={!puede || listas.length === 0} onClick={() => void aprobarTodas()}>
                Aprobar todas las listas ({listas.length})
              </button>
            </BarraAccion>
            <p className="text-xs text-(--color-tenue)">Solo las que ya tienen texto, imagen y diseño. Aprobar es gratis.</p>
          </div>
          {corriendo && <p role="status" className="text-sm text-(--color-tenue)">Trabajando… las promociones se van completando de a {CONCURRENCIA}.</p>}
          {resumen && <p role="status" className="text-sm font-medium">{resumen}</p>}
          {detalleLote && (
            <div role="status" aria-label="Detalle del lote" className="space-y-2 text-sm">
              {detalleLote.listas.length > 0 && <p>Listas: {detalleLote.listas.join(', ')}.</p>}
              <p>Fallaron: {detalleLote.falladas.join(', ')}.</p>
              {puede && (
                <button
                  type="button"
                  className={boton}
                  onClick={() => void lote(detalleLote.fallidasIds.map((id) => estado[id]?.promocion).filter((p): p is PromocionVista => p !== undefined), detalleLote.op, detalleLote.ok)}
                >
                  Reintentar solo las {detalleLote.fallidasIds.length} que fallaron
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {fuentes && ps.length > 0 && (
        <section aria-label="Comparar placas">
          <h2 className={titulo}>Comparar placas</h2>
          <GrillaComparacion
            fuentes={fuentes}
            piezas={vivas.map((h, i) => {
              const p = ps[i]!
              const aprobada = p.estado === 'aprobada' && h.descarga !== null
              return { promocion: p, marca: h.marca.nombre, escenaUrl: urlDeEscena(p.escenaCreativoId), descarga: aprobada ? h.descarga : null, placaFinal: aprobada ? h.miniatura : null }
            })}
          />
        </section>
      )}

      <section aria-label="Piezas">
        <h2 className={titulo}>Piezas</h2>
        {puede && sinTextoElegido.length > 0 && (
          <div className="mb-3 space-y-1">
            <button type="button" className={boton} onClick={() => void usarOpcionUno()}>
              Usar la opción 1 en todas ({sinTextoElegido.length})
            </button>
            <p className="text-xs text-(--color-tenue)">Elige el primer texto de cada pieza que todavía no tiene uno. Es gratis; después podés cambiar cualquiera.</p>
          </div>
        )}
        {esMotos ? (
          <div className="space-y-6">
            {tanda.grupos.map((g) => (
              <div key={g.grupo ?? 0} role="group" aria-label={`Moto ${g.grupo} · ${g.modelo}`} className="space-y-2">
                <h3 className="text-sm font-medium">
                  Moto {g.grupo} · {g.modelo}
                </h3>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{vivas.filter((h) => g.hijaIds.includes(h.promocion.id)).map(tarjeta)}</ul>
              </div>
            ))}
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{vivas.map(tarjeta)}</ul>
        )}
      </section>
    </div>
  )
}
