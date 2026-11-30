import { describe, expect, it } from 'vitest'
import { vistaDePromocion } from './vista'
import { copyDePrueba, filaPromocion } from './fixture'
import { resumenFinal, type EntradaResumen } from './resumen-final'

const promocion = vistaDePromocion(filaPromocion({ id: 'p1', plantilla: 'oferta_abajo', fondo: 'fondo_estudio', copy: copyDePrueba(), copy_opcion: 1, escena_creativo_id: 'c1' }))
const gen = (o: Record<string, unknown> = {}) => ({ estado: 'ok', motor: 'gemini-nano-banana-2.1', costoRealUsd: 0.08 as number | null, ...o })
const entrada = (o: Partial<EntradaResumen> = {}): EntradaResumen => ({
  marca: 'Benelli Store Quilmes',
  promocion,
  textosCostoUsd: 0.01,
  escenas: [{ generacion: gen(), creativos: [{ id: 'c1', url: 'https://x/c1.jpg' }, { id: 'c2', url: 'https://x/c2.jpg' }] }],
  formatosExtra: [],
  aprobaciones: [{ version: 1, aprobadoEn: '2026-10-25T15:00:00+00:00' }],
  ...o,
})

describe('resumenFinal · el costo de IA de ESTA promoción', () => {
  it('suma los textos y cada generación con su costo real', () => {
    const r = resumenFinal(entrada({ escenas: [{ generacion: gen({ costoRealUsd: 0.08 }), creativos: [] }, { generacion: gen({ costoRealUsd: 0.05 }), creativos: [] }] }))
    expect(r.costoIa.usd).toBeCloseTo(0.14, 10)
    expect(r.costoIa.aprox).toBe(false)
  })

  it('suma también los formatos extra de la copia fiel', () => {
    const r = resumenFinal(entrada({ formatosExtra: [{ generacion: gen({ costoRealUsd: 0.2 }), creativos: [{ url: 'u' }] }] }))
    expect(r.costoIa.usd).toBeCloseTo(0.29, 10)
  })

  it('si a una generación le falta el costo real (se cortó) cuenta 0 y el total es aproximado', () => {
    const r = resumenFinal(entrada({ escenas: [{ generacion: gen({ costoRealUsd: null }), creativos: [] }] }))
    expect(r.costoIa.usd).toBeCloseTo(0.01, 10)
    expect(r.costoIa.aprox).toBe(true)
  })

  it('una estimación que nunca se confirmó no costó nada ni vuelve aproximado el total', () => {
    const r = resumenFinal(entrada({ escenas: [{ generacion: gen({ estado: 'estimada', costoRealUsd: null }), creativos: [] }] }))
    expect(r.costoIa).toEqual({ usd: 0.01, aprox: false })
  })

  it('las imágenes de la tanda se pagaron en la tanda: no se suman acá', () => {
    const r = resumenFinal(entrada({ escenas: [{ generacion: gen({ deTanda: true, costoRealUsd: 1 }), creativos: [] }] }))
    expect(r.costoIa.usd).toBeCloseTo(0.01, 10)
  })

  it('sin textos escritos por IA ni imágenes es 0 (la grilla no cuesta nada)', () => {
    expect(resumenFinal(entrada({ textosCostoUsd: null, escenas: [] })).costoIa).toEqual({ usd: 0, aprox: false })
  })
})

describe('resumenFinal · lo que se armó', () => {
  it('una moto: modelo, precio y promo', () => {
    const r = resumenFinal(entrada())
    expect(r.motos).toEqual([{ modelo: 'TRK 502', precio: '$ 4.500.000', promo: '12 cuotas sin interés' }])
    expect(r.marca).toBe('Benelli Store Quilmes')
    expect(r.texto).toBe('Tu próxima aventura')
  })

  it('varias motos: la principal y las otras, cada una con su precio', () => {
    const varias = { ...promocion, motosExtra: [{ fotoId: 'f2', modelo: 'Leoncino', precio: { moneda: 'ARS' as const, monto: 5_000_000 }, promo: { tipo: 'contado' as const, detalle: '' } }] }
    const r = resumenFinal(entrada({ promocion: varias }))
    expect(r.motos.map((m) => m.modelo)).toEqual(['TRK 502', 'Leoncino'])
    expect(r.motos[1]).toMatchObject({ precio: '$ 5.000.000', promo: 'Contado' })
  })

  it('el diseño se nombra según el tipo y el fondo solo si hay uno que elegir', () => {
    expect(resumenFinal(entrada()).diseno).toMatch(/Degradado|Panel liso/)
    expect(resumenFinal(entrada()).fondo).not.toBeNull()
    const copia = { ...promocion, plantilla: 'copia_fiel' as const }
    expect(resumenFinal(entrada({ promocion: copia })).diseno).toBe('Copia fiel de tu referencia')
    expect(resumenFinal(entrada({ promocion: copia })).fondo).toBeNull()
    const grilla = { ...promocion, plantilla: 'varias_motos' as const }
    expect(resumenFinal(entrada({ promocion: grilla, escenas: [] })).diseno).toBe('Grilla de motos')
    expect(resumenFinal(entrada({ promocion: { ...promocion, plantilla: 'impactante_textura' as const } })).diseno).toBe('Impactante')
  })

  it('cuenta las imágenes generadas con su motor, los formatos extra y la aprobación', () => {
    const r = resumenFinal(entrada({ formatosExtra: [{ generacion: gen(), creativos: [{ url: 'u' }] }] }))
    expect(r.imagenes).toEqual({ cantidad: 2, motor: 'gemini-nano-banana-2.1' })
    expect(r.formatosExtra).toBe(1)
    expect(r.aprobacion).toEqual({ version: 1, aprobadoEn: '2026-10-25T15:00:00+00:00' })
  })

  it('sin imágenes generadas no hay motor que mostrar', () => {
    expect(resumenFinal(entrada({ escenas: [] })).imagenes).toBeNull()
  })

  it('con varias aprobaciones se muestra la última', () => {
    const r = resumenFinal(entrada({ aprobaciones: [{ version: 2, aprobadoEn: 'b' }, { version: 1, aprobadoEn: 'a' }] }))
    expect(r.aprobacion?.version).toBe(2)
  })
})
