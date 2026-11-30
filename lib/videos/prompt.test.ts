import { describe, it, expect } from 'vitest'
import { ESTILOS_VIDEO, ESTILOS_VIDEO_IDS, estiloValido } from './estilos'
import { promptVideo } from './prompt'

describe('estilos de video', () => {
  it('son cuatro, con etiqueta y frase para la pantalla', () => {
    expect(ESTILOS_VIDEO_IDS).toEqual(['giro', 'estudio', 'ruta', 'ciudad'])
    expect(ESTILOS_VIDEO.giro.etiqueta).toBe('Giro 360°')
    expect(ESTILOS_VIDEO.estudio.etiqueta).toBe('Estudio con luces')
    expect(ESTILOS_VIDEO.ruta.etiqueta).toBe('Ruta al atardecer')
    expect(ESTILOS_VIDEO.ciudad.etiqueta).toBe('Ciudad de noche')
    for (const id of ESTILOS_VIDEO_IDS) expect(ESTILOS_VIDEO[id].frase.length).toBeGreaterThan(5)
  })
  it('estiloValido solo acepta los cuatro', () => {
    expect(estiloValido('giro')).toBe(true)
    expect(estiloValido('toString')).toBe(false)
    expect(estiloValido(undefined)).toBe(false)
  })
})

describe('promptVideo (lo que se le manda a Gemini)', () => {
  it('pide que la moto sea IDÉNTICA a la foto y que no se rediseñe', () => {
    const p = promptVideo('giro')
    expect(p).toMatch(/Animate the exact motorcycle from the reference photo/)
    expect(p).toMatch(/IDENTICAL/)
    expect(p).toMatch(/Do not redesign/)
  })

  it('prohíbe todo texto, números, precios, logos y personas', () => {
    for (const id of ESTILOS_VIDEO_IDS) {
      const p = promptVideo(id)
      expect(p).toMatch(/Absolutely no text, letters, numbers, prices, logos/)
      expect(p).toMatch(/No rider, no people, no hands/)
      expect(p).toMatch(/vertical 9:16/)
      expect(p).toMatch(/Single continuous shot, no cuts/)
    }
  })

  it('cada estilo agrega su movimiento y los cuatro prompts son distintos', () => {
    expect(promptVideo('giro')).toMatch(/360-degree orbit/)
    expect(promptVideo('estudio')).toMatch(/dark studio/)
    expect(promptVideo('ruta')).toMatch(/golden hour/)
    expect(promptVideo('ciudad')).toMatch(/neon/)
    expect(new Set(ESTILOS_VIDEO_IDS.map(promptVideo)).size).toBe(4)
  })

  it('no lleva datos de la promoción: ni dígitos (precio, cuotas, año) ni marcas', () => {
    for (const id of ESTILOS_VIDEO_IDS) {
      // El único número permitido es el de la proporción y el giro de 360 grados.
      const sinPermitidos = promptVideo(id).replace('9:16', '').replace('360-degree', '')
      expect(sinPermitidos).not.toMatch(/\d/)
    }
  })

  it('es determinista y un estilo inválido tira error', () => {
    expect(promptVideo('ruta')).toBe(promptVideo('ruta'))
    expect(() => promptVideo('otro' as never)).toThrow(/estilo/i)
  })
})
