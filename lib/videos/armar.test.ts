import { describe, it, expect, vi } from 'vitest'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { argumentosFfmpeg, armarReel, binarioEjecutable, SEG_CIERRE } from './armar'

describe('argumentosFfmpeg (el comando, sin ejecutarlo)', () => {
  const a = argumentosFfmpeg({ clip: '/t/clip.mp4', cierre: '/t/cierre.png', salida: '/t/reel.mp4' })
  const filtro = a[a.indexOf('-filter_complex') + 1]!

  it('mete el clip y la placa como dos entradas, la placa en loop durante el cierre', () => {
    expect(a.slice(0, 3)).toEqual(['-y', '-i', '/t/clip.mp4'])
    expect(a.slice(3, 10)).toEqual(['-loop', '1', '-framerate', '30', '-t', String(SEG_CIERRE), '-i'])
    expect(a[10]).toBe('/t/cierre.png')
    expect(SEG_CIERRE).toBe(2)
  })

  it('normaliza las dos entradas a 720x1280, 30 fps y yuv420p y las concatena (clip y después placa)', () => {
    expect(filtro).toContain('[0:v]scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2')
    expect(filtro).toContain('[1:v]scale=720:1280')
    expect(filtro).toContain('fps=30')
    expect(filtro).toContain('format=yuv420p')
    expect(filtro).toContain('[v0][v1]concat=n=2:v=1:a=0[v]')
  })

  it('el reel final NO tiene audio (-an) y no se mapea el audio del clip', () => {
    expect(a).toContain('-an')
    expect(a).not.toContain('-c:a')
    expect(a[a.indexOf('-map') + 1]).toBe('[v]')
    expect(filtro).not.toMatch(/\[0:a\]/)
  })

  it('codifica en h264 apto para celulares y termina en el archivo de salida', () => {
    expect(a).toEqual(expect.arrayContaining(['-c:v', 'libx264', '-movflags', '+faststart']))
    expect(a.at(-1)).toBe('/t/reel.mp4')
  })

  it('es puro: mismos datos, mismo comando', () => {
    expect(argumentosFfmpeg({ clip: 'a', cierre: 'b', salida: 'c' })).toEqual(argumentosFfmpeg({ clip: 'a', cierre: 'b', salida: 'c' }))
  })
})

describe('armarReel', () => {
  const CLIP = new Uint8Array([1, 2, 3])
  const PNG = new Uint8Array([4, 5, 6])
  const carpetasDeReel = () => readdirSync(tmpdir()).filter((x) => x.startsWith('reel-'))

  it('escribe clip y placa en una carpeta temporal, corre ffmpeg y devuelve el mp4', async () => {
    const vistos: { bin: string; args: string[]; clip: number[]; cierre: number[] }[] = []
    const ejecutar = vi.fn(async (bin: string, args: string[], _o: { timeoutMs: number }) => {
      vistos.push({ bin, args, clip: [...readFileSync(args[2]!)], cierre: [...readFileSync(args[10]!)] })
      writeFileSync(args.at(-1)!, new Uint8Array([9, 9]))
    })
    const mp4 = await armarReel({ ejecutar, binario: '/bin/ffmpeg' }, CLIP, PNG)
    expect([...mp4]).toEqual([9, 9])
    expect(vistos[0]).toMatchObject({ bin: '/bin/ffmpeg', clip: [1, 2, 3], cierre: [4, 5, 6] })
    expect(ejecutar.mock.calls[0]![2]).toMatchObject({ timeoutMs: expect.any(Number) })
  })

  it('borra la carpeta temporal siempre, también si ffmpeg falla', async () => {
    const antes = carpetasDeReel().length
    await armarReel({ ejecutar: async (_b, args) => writeFileSync(args.at(-1)!, new Uint8Array([1])), binario: 'x' }, CLIP, PNG)
    await expect(armarReel({ ejecutar: async () => { throw new Error('boom') }, binario: 'x' }, CLIP, PNG)).rejects.toThrow()
    expect(carpetasDeReel().length).toBe(antes)
  })

  it('un mp4 vacío o que no se generó es un error', async () => {
    await expect(armarReel({ ejecutar: async () => {}, binario: 'x' }, CLIP, PNG)).rejects.toThrow(/reel/i)
    await expect(armarReel({ ejecutar: async (_b, a) => writeFileSync(a.at(-1)!, new Uint8Array(0)), binario: 'x' }, CLIP, PNG)).rejects.toThrow(/reel/i)
  })

  it('el error de ffmpeg no arrastra rutas del servidor', async () => {
    const e = await armarReel({ ejecutar: async (_b, a) => { throw new Error(`falló ${a[2]}`) }, binario: 'x' }, CLIP, PNG).catch((x: Error) => x)
    expect((e as Error).message).not.toContain(tmpdir())
  })
})

describe('binarioEjecutable (pnpm no corre el chmod del paquete)', () => {
  it('si el binario ya es ejecutable lo usa tal cual', async () => {
    const copiar = vi.fn()
    const r = await binarioEjecutable('/n/ffmpeg', { acceso: async () => {}, copiar, dirTemporal: '/tmp' })
    expect(r).toBe('/n/ffmpeg')
    expect(copiar).not.toHaveBeenCalled()
  })
  it('si no lo es, lo copia a la carpeta temporal con permiso de ejecución', async () => {
    const copiar = vi.fn(async () => {})
    const r = await binarioEjecutable('/n/ffmpeg', { acceso: async () => { throw new Error('EACCES') }, copiar, dirTemporal: '/tmp' })
    expect(r).toBe('/tmp/ffmpeg-bin')
    expect(copiar).toHaveBeenCalledWith('/n/ffmpeg', '/tmp/ffmpeg-bin', 0o755)
  })
  it('si ya se copió antes en esta instancia no lo copia de nuevo', async () => {
    const copiar = vi.fn(async () => {})
    const acceso = vi.fn(async (p: string) => { if (p === '/n/ffmpeg') throw new Error('EACCES') })
    expect(await binarioEjecutable('/n/ffmpeg', { acceso, copiar, dirTemporal: '/tmp' })).toBe('/tmp/ffmpeg-bin')
    expect(copiar).not.toHaveBeenCalled()
  })
})
