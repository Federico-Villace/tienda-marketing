import { describe, it, expect, vi } from 'vitest'
import sharp from 'sharp'
import { armarCierre, componerCierre, necesitaPlaca916, rutaCierre, type DepsCierre } from './cierre'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import type { FilaPromocion } from '../promocion/tipos'

const s = { url: 'https://abc.supabase.co', secretKey: 'sb_secret_xyz' }
const rojo = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer().then((b) => new Uint8Array(b))

const pixel = async (png: Uint8Array, x: number, y: number) => {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  const i = (y * info.width + x) * info.channels
  return { r: data[i]!, g: data[i + 1]!, b: data[i + 2]! }
}

describe('componerCierre', () => {
  it('una placa 9:16 se ajusta a 720x1280 sin fondo extra', async () => {
    const png = await componerCierre(await rojo(1080, 1920))
    const m = await sharp(png).metadata()
    expect([m.width, m.height, m.format]).toEqual([720, 1280, 'png'])
    expect((await pixel(png, 2, 2)).r).toBeGreaterThan(240)
  })

  it('una placa cuadrada se centra y el fondo es la misma placa desenfocada y oscura', async () => {
    const png = await componerCierre(await rojo(1080, 1080))
    const m = await sharp(png).metadata()
    expect([m.width, m.height]).toEqual([720, 1280])
    expect((await pixel(png, 360, 640)).r).toBeGreaterThan(240) // centro: la placa tal cual
    expect((await pixel(png, 5, 5)).r).toBeLessThan(160) // esquina: fondo oscurecido
  })

  it('un archivo que no es imagen es un error', async () => {
    await expect(componerCierre(new Uint8Array([1, 2, 3]))).rejects.toThrow()
  })
})

const promo = (o: Partial<FilaPromocion> = {}) =>
  ({ id: 'p1', plantilla: 'oferta_abajo', aspecto: '4:5', placa_ruta: 'org/promociones/p1/aprobada.png', placa_hash: 'h', ...o }) as FilaPromocion

describe('necesitaPlaca916', () => {
  it('solo las de diseño y la grilla, y solo si la promoción no es 9:16', () => {
    expect(necesitaPlaca916({ plantilla: 'deportiva', aspecto: '4:5' })).toBe(true)
    expect(necesitaPlaca916({ plantilla: 'varias_motos', aspecto: '1:1' })).toBe(true)
    expect(necesitaPlaca916({ plantilla: 'deportiva', aspecto: '9:16' })).toBe(false)
    expect(necesitaPlaca916({ plantilla: 'oferta_abajo', aspecto: '4:5' })).toBe(false)
    expect(necesitaPlaca916({ plantilla: 'copia_fiel', aspecto: '4:5' })).toBe(false)
  })
})

describe('armarCierre', () => {
  const armar = async (p: FilaPromocion, placaOriginal: Uint8Array) => {
    const obtener = vi.fn(async (..._a: unknown[]) => ({ ruta: 'org/promociones/p1/916.png', hash: 'h916', reutilizada: false }))
    const descargar = vi.fn(async (..._a: unknown[]) => placaOriginal)
    const deps = { obtenerPlaca: obtener, descargar, componer: vi.fn() } as unknown as DepsCierre
    const r = await armarCierre(s, p, fetch, deps)
    return { r, obtener, descargar }
  }

  it('una promoción 9:16 usa la placa aprobada tal cual (no arma nada nuevo)', async () => {
    const { r, obtener, descargar } = await armar(promo({ aspecto: '9:16', plantilla: 'deportiva' }), await rojo(1080, 1920))
    expect(obtener).not.toHaveBeenCalled()
    expect(descargar.mock.calls[0]![2]).toBe('org/promociones/p1/aprobada.png')
    expect(r).toHaveProperty('hash')
  })

  it('una clásica en 4:5 usa la aprobada y la centra sobre su fondo', async () => {
    const { r, obtener } = await armar(promo(), await rojo(1080, 1350))
    expect(obtener).not.toHaveBeenCalled()
    const m = await sharp((r as { png: Uint8Array }).png).metadata()
    expect([m.width, m.height]).toEqual([720, 1280])
  })

  it('una plantilla de diseño en 4:5 pide la misma placa en 9:16 (gratis)', async () => {
    const { obtener, descargar } = await armar(promo({ plantilla: 'deportiva' }), await rojo(1080, 1920))
    expect(obtener.mock.calls[0]![4]).toEqual({ formato: '9:16' })
    expect(descargar.mock.calls[0]![2]).toBe('org/promociones/p1/916.png')
  })

  it('si no se pudo armar la 9:16 devuelve esa respuesta de error', async () => {
    const obtener = vi.fn(async () => new Response('{"error":"x"}', { status: 422 }))
    const deps = { obtenerPlaca: obtener, descargar: vi.fn(), componer: vi.fn() } as unknown as DepsCierre
    const r = await armarCierre(s, promo({ plantilla: 'deportiva' }), fetch, deps)
    expect(r).toBeInstanceOf(Response)
    expect((r as Response).status).toBe(422)
  })

  it('sin placa aprobada es 422', async () => {
    const deps = { obtenerPlaca: vi.fn(), descargar: vi.fn(), componer: vi.fn() } as unknown as DepsCierre
    const r = await armarCierre(s, promo({ placa_ruta: null }), fetch, deps)
    expect((r as Response).status).toBe(422)
  })

  it('el hash es el sha256 del PNG final: la misma placa da el mismo hash', async () => {
    const a = await armar(promo(), await rojo(1080, 1350))
    const b = await armar(promo(), await rojo(1080, 1350))
    expect((a.r as { hash: string }).hash).toMatch(/^[0-9a-f]{64}$/)
    expect((a.r as { hash: string }).hash).toBe((b.r as { hash: string }).hash)
  })
})

describe('rutaCierre', () => {
  it('vive en el bucket videos, en la carpeta del reel', () => {
    expect(rutaCierre('v1')).toBe(`${ORGANIZACION_PILOTO_ID}/v1/cierre.png`)
  })
  it('un cierre rearmado lleva su hash en el nombre (no se pisa el anterior)', () => {
    expect(rutaCierre('v1', 'abcdef0123456789ffff')).toBe(`${ORGANIZACION_PILOTO_ID}/v1/cierre-abcdef012345.png`)
  })
})
