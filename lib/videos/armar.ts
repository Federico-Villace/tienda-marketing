/**
 * Arma el reel: el clip de la IA (la moto en movimiento) + la placa aprobada como cierre, con ffmpeg.
 *
 * El precio, el logo y los textos NUNCA los escribe la IA: la placa es la misma imagen que Julián aprobó y acá solo se
 * pega al final. El reel sale SIN audio (-an): el clip trae el audio de la IA y se descarta a propósito; la música
 * llega más adelante. GRATIS: no llama a ningún modelo, así que no pasa por la compuerta de costo.
 *
 * `armarReel` recibe el ejecutor de ffmpeg inyectado (los tests no corren el binario).
 */

import { execFile } from 'node:child_process'
import { access, chmod, copyFile, mkdtemp, readFile, rm, writeFile, constants } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ANCHO_REEL, ALTO_REEL } from './medidas.ts'

export const FPS_REEL = 30
/** Cuánto dura la placa al final, en segundos. */
export const SEG_CIERRE = 2
/** Un clip de 15 s + 2 s de placa en 1 vCPU tarda bastante menos; si pasa de acá algo anda mal. */
export const TIMEOUT_FFMPEG_MS = 45_000

export function argumentosFfmpeg(p: { clip: string; cierre: string; salida: string }): string[] {
  const norm = `scale=${ANCHO_REEL}:${ALTO_REEL}`
  const filtro = [
    `[0:v]${norm}:force_original_aspect_ratio=decrease,pad=${ANCHO_REEL}:${ALTO_REEL}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${FPS_REEL},format=yuv420p[v0]`,
    `[1:v]${norm},setsar=1,fps=${FPS_REEL},format=yuv420p,fade=t=in:st=0:d=0.3[v1]`,
    '[v0][v1]concat=n=2:v=1:a=0[v]',
  ].join(';')
  return [
    '-y',
    '-i', p.clip,
    '-loop', '1', '-framerate', String(FPS_REEL), '-t', String(SEG_CIERRE), '-i', p.cierre,
    '-filter_complex', filtro,
    '-map', '[v]',
    '-an',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-movflags', '+faststart',
    p.salida,
  ]
}

export type EjecutarFfmpeg = (binario: string, args: string[], opciones: { timeoutMs: number }) => Promise<void>

export type DepsArmar = { readonly ejecutar: EjecutarFfmpeg; readonly binario: string }

export async function armarReel(deps: DepsArmar, clip: Uint8Array, cierrePng: Uint8Array): Promise<Uint8Array> {
  const dir = await mkdtemp(join(tmpdir(), 'reel-'))
  try {
    const rutas = { clip: join(dir, 'clip.mp4'), cierre: join(dir, 'cierre.png'), salida: join(dir, 'reel.mp4') }
    await writeFile(rutas.clip, clip)
    await writeFile(rutas.cierre, cierrePng)
    try {
      await deps.ejecutar(deps.binario, argumentosFfmpeg(rutas), { timeoutMs: TIMEOUT_FFMPEG_MS })
    } catch (e) {
      // El mensaje de ffmpeg puede traer rutas del servidor: no se propaga.
      console.error('ffmpeg falló', (e as { code?: unknown } | null)?.code ?? '')
      throw new Error('No se pudo armar el reel con ffmpeg.')
    }
    const mp4 = await readFile(rutas.salida).catch(() => null)
    if (!mp4 || mp4.length === 0) throw new Error('El reel armado salió vacío.')
    return new Uint8Array(mp4)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

export const ejecutarFfmpegReal: EjecutarFfmpeg = (binario, args, { timeoutMs }) =>
  new Promise((resolver, rechazar) => {
    execFile(binario, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (e) => (e ? rechazar(e) : resolver()))
  })

export type DepsBinario = {
  readonly acceso: (ruta: string) => Promise<void>
  readonly copiar: (origen: string, destino: string, modo: number) => Promise<void>
  readonly dirTemporal: string
}

const depsBinarioReales: DepsBinario = {
  acceso: (r) => access(r, constants.X_OK),
  copiar: async (o, d, modo) => {
    await copyFile(o, d)
    await chmod(d, modo)
  },
  dirTemporal: tmpdir(),
}

/**
 * pnpm no corre el `postinstall` (chmod u+x) del paquete del binario: puede llegar sin permiso de ejecución, y la
 * carpeta del deploy es de solo lectura. Si pasa, se copia una vez a la carpeta temporal con permiso 755.
 */
export async function binarioEjecutable(ruta: string, deps: DepsBinario = depsBinarioReales): Promise<string> {
  try {
    await deps.acceso(ruta)
    return ruta
  } catch {}
  const copia = join(deps.dirTemporal, 'ffmpeg-bin')
  try {
    await deps.acceso(copia)
    return copia
  } catch {}
  await deps.copiar(ruta, copia, 0o755)
  return copia
}

/** El ffmpeg del paquete @ffmpeg-installer, listo para ejecutar. Se carga recién acá: solo lo necesita la ruta que arma reels. */
export async function binarioFfmpeg(): Promise<string> {
  const { default: instalador } = await import('@ffmpeg-installer/ffmpeg')
  return binarioEjecutable(instalador.path)
}

/** armarReel con el ffmpeg real del servidor. */
export async function armarReelConFfmpeg(clip: Uint8Array, cierrePng: Uint8Array): Promise<Uint8Array> {
  return armarReel({ ejecutar: ejecutarFfmpegReal, binario: await binarioFfmpeg() }, clip, cierrePng)
}
