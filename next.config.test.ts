import { describe, it, expect } from 'vitest'
import config from './next.config'

describe('next.config: archivos que viajan en el deploy', () => {
  const incluidos = config.outputFileTracingIncludes ?? {}

  it('la placa lee fuentes, logos y texturas con fs: Next no los ve solo, hay que incluirlos', () => {
    for (const ruta of ['/api/promociones/**', '/api/placa-recursos/**']) {
      expect(incluidos[ruta], ruta).toEqual(expect.arrayContaining(['./assets/logos/**', './assets/texturas/**']))
    }
    expect(incluidos['/api/promociones/**']).toContain('./assets/fuentes/**')
    expect(incluidos['/promocionar/**']).toContain('./assets/logos/**')
  })

  it('los reels arman el video con ffmpeg: el paquete va como externo y el binario de Linux se incluye en la ruta que lo usa', () => {
    expect(config.serverExternalPackages).toContain('@ffmpeg-installer/ffmpeg')
    const archivos = incluidos['/api/videos/**'] ?? []
    expect(archivos.some((a) => a.includes('@ffmpeg-installer+linux-x64@*') && a.endsWith('/linux-x64/**'))).toBe(true)
  })

  it('no se incluye la carpeta del paquete ffmpeg entera: tiene un symlink al binario y Turbopack lo lee como archivo (build roto)', () => {
    const archivos = incluidos['/api/videos/**'] ?? []
    expect(archivos.filter((a) => a.includes('@ffmpeg-installer+ffmpeg@'))).toEqual([])
  })
})
