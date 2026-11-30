// @vitest-environment node
// Prueba de humo: corre ffmpeg de verdad (el del paquete @ffmpeg-installer) con un clip de prueba generado por el propio
// ffmpeg. Se saltea si en este equipo no hay binario. No toca la red ni ninguna API.
import { describe, it, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { armarReel, binarioFfmpeg, ejecutarFfmpegReal } from './armar'

const ejecutar = promisify(execFile)
const binario = await binarioFfmpeg().catch(() => null)

describe.skipIf(!binario)('armarReel (ffmpeg real)', () => {
  it('junta un clip con audio y la placa en un mp4 vertical SIN audio', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'humo-'))
    try {
      const clip = join(dir, 'clip.mp4')
      // 1 s de video 16:9 con audio, como el que devuelve la IA.
      await ejecutar(binario!, ['-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=24:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clip])
      const placa = new Uint8Array(await sharp({ create: { width: 720, height: 1280, channels: 3, background: { r: 200, g: 30, b: 30 } } }).png().toBuffer())

      const mp4 = await armarReel({ ejecutar: ejecutarFfmpegReal, binario: binario! }, new Uint8Array(await readFile(clip)), placa)
      expect(Buffer.from(mp4.slice(4, 8)).toString()).toBe('ftyp')

      const salida = join(dir, 'reel.mp4')
      await (await import('node:fs/promises')).writeFile(salida, mp4)
      const info = await ejecutar(binario!, ['-i', salida]).catch((e: { stderr: string }) => e.stderr)
      const texto = String(info)
      expect(texto).toMatch(/Video: h264.*720x1280/)
      expect(texto).not.toMatch(/Audio:/)
      expect(texto).toMatch(/Duration: 00:00:0[2-4]/) // ~1 s de clip + 2 s de placa
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }, 60_000)
})
