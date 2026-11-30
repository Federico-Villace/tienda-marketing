import { describe, expect, it } from 'vitest'
import { anteriorParte, faltasDePartes, parteInicial, partesDe, siguienteParte, type EntradaPartes } from './partes-placa'

const lista: EntradaPartes = { tipo: 'clasica', hayPlantilla: true, lineaConEmoji: false, hayImagen: true, imagenUsable: true }

describe('partesDe', () => {
  it('una moto: diseño, textos, imagen y revisar, en ese orden', () => {
    for (const tipo of ['clasica', 'diseno', 'copia'] as const) expect(partesDe(tipo)).toEqual(['diseno', 'textos', 'imagen', 'revisar'])
  })
  it('la grilla de varias motos no pide imagen: la arma con las fotos', () => {
    expect(partesDe('grilla')).toEqual(['diseno', 'textos', 'revisar'])
  })
})

describe('faltasDePartes', () => {
  it('no falta nada con diseño, textos sin emojis e imagen', () => {
    expect(faltasDePartes(lista)).toEqual({ diseno: [], textos: [], imagen: [], revisar: [] })
  })
  it('sin plantilla falta el diseño', () => {
    expect(faltasDePartes({ ...lista, hayPlantilla: false }).diseno).toEqual(['elegir un diseño'])
  })
  it('una línea con emojis traba los textos: no se dibujan en la imagen', () => {
    expect(faltasDePartes({ ...lista, lineaConEmoji: true }).textos).toEqual(['sacar los emojis de la línea extra'])
  })
  it('sin imagen elegida falta la imagen', () => {
    expect(faltasDePartes({ ...lista, hayImagen: false, imagenUsable: false }).imagen).toEqual(['elegir una imagen'])
  })
  it('en la copia fiel una imagen sin los textos revisados no sirve', () => {
    expect(faltasDePartes({ ...lista, tipo: 'copia', imagenUsable: false }).imagen).toEqual(['una imagen con los textos revisados'])
    expect(faltasDePartes({ ...lista, tipo: 'copia' }).imagen).toEqual([])
  })
  it('la grilla no tiene parte de imagen', () => {
    expect(faltasDePartes({ ...lista, tipo: 'grilla', hayImagen: false, imagenUsable: false }).imagen).toEqual([])
  })
})

describe('parteInicial', () => {
  const partes = partesDe('clasica')
  const sinFaltas = faltasDePartes(lista)
  it('usa la que pide la URL si es válida', () => {
    expect(parteInicial({ pedida: 'textos', partes, faltas: sinFaltas })).toBe('textos')
  })
  it('una parte que no existe en este tipo (imagen en la grilla) o inventada se ignora', () => {
    const g = partesDe('grilla')
    expect(parteInicial({ pedida: 'imagen', partes: g, faltas: faltasDePartes({ ...lista, tipo: 'grilla', hayPlantilla: false }) })).toBe('diseno')
    expect(parteInicial({ pedida: 'zzz', partes, faltas: sinFaltas })).toBe('revisar')
    expect(parteInicial({ pedida: null, partes, faltas: sinFaltas })).toBe('revisar')
  })
  it('sin parte en la URL arranca en la primera con algo faltante (los links viejos de ?paso=4)', () => {
    expect(parteInicial({ pedida: null, partes, faltas: faltasDePartes({ ...lista, hayImagen: false, imagenUsable: false }) })).toBe('imagen')
    expect(parteInicial({ pedida: null, partes, faltas: faltasDePartes({ ...lista, hayPlantilla: false, hayImagen: false }) })).toBe('diseno')
  })
})

describe('siguienteParte y anteriorParte', () => {
  const partes = partesDe('clasica')
  it('se mueven por el orden y se frenan en los bordes', () => {
    expect(siguienteParte(partes, 'diseno')).toBe('textos')
    expect(siguienteParte(partes, 'revisar')).toBeNull()
    expect(anteriorParte(partes, 'revisar')).toBe('imagen')
    expect(anteriorParte(partes, 'diseno')).toBeNull()
  })
})
