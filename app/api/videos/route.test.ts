import { describe, it, expect, vi } from 'vitest'

const manejarEstimacionVideo = vi.hoisted(() => vi.fn(async () => new Response('ok', { status: 201 })))
const manejarListaVideos = vi.hoisted(() => vi.fn(async () => new Response('lista', { status: 200 })))
vi.mock('@/lib/videos/estimar', () => ({ manejarEstimacionVideo }))
vi.mock('@/lib/videos/lista', () => ({ manejarListaVideos }))

import { GET, maxDuration, POST } from './route'

describe('/api/videos', () => {
  it('declara maxDuration 60: estimar no llama a Gemini', () => {
    expect(maxDuration).toBe(60)
  })

  it('POST delega en manejarEstimacionVideo con el request, el entorno y fetch', async () => {
    const request = new Request('https://app.ejemplo.com/api/videos', { method: 'POST' })
    expect((await POST(request)).status).toBe(201)
    const [req, entorno, f] = manejarEstimacionVideo.mock.calls[0] as unknown as [Request, unknown, unknown]
    expect(req).toBe(request)
    expect(entorno).toBe(process.env)
    expect(f).toBe(fetch)
  })

  it('GET delega en manejarListaVideos', async () => {
    const request = new Request('https://app.ejemplo.com/api/videos')
    expect((await GET(request)).status).toBe(200)
    expect((manejarListaVideos.mock.calls[0] as unknown as [Request])[0]).toBe(request)
  })
})
