import { describe, it, expect, vi } from 'vitest'
import { HEADER_USUARIO } from '../auth/acceso'
import { manejarAprobarVideo } from './aprobar'

const VIDEO_ID = '99999999-9999-4999-8999-999999999999'
const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz' }

function mundo(o: { rol?: string | null; video?: boolean; rpc?: () => Response } = {}) {
  const llamadas: { ruta: string; cuerpo?: any }[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const p = new URL(String(u)).pathname
    llamadas.push({ ruta: p, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (p === '/rest/v1/miembros') return Response.json(o.rol === null ? [] : [{ rol: o.rol ?? 'operador' }])
    if (p === '/rest/v1/videos') return Response.json(o.video === false ? [] : [{ id: VIDEO_ID }])
    if (p === '/rest/v1/rpc/aprobar_video') return (o.rpc ?? (() => Response.json({ id: VIDEO_ID, aprobado: true })))()
    throw new Error(`URL inesperada: ${p}`)
  })
  return { f, llamadas }
}
const aprobar = (m: ReturnType<typeof mundo>, id = VIDEO_ID, usuario: string | null = 'u-1') =>
  manejarAprobarVideo(new Request('https://app.ejemplo.com/x', { method: 'POST', headers: usuario ? { [HEADER_USUARIO]: usuario } : {} }), id, entorno, m.f)

describe('POST /api/videos/[id]/aprobar', () => {
  it('aprueba con el usuario de la sesión', async () => {
    const m = mundo()
    const r = await aprobar(m, VIDEO_ID, 'u-7')
    expect(r.status).toBe(200)
    expect(m.llamadas.find((l) => l.ruta.endsWith('aprobar_video'))!.cuerpo).toEqual({ p_id: VIDEO_ID, p_usuario: 'u-7' })
  })
  it('un lector no aprueba (403) y sin sesión 401, sin tocar la RPC', async () => {
    const a = mundo({ rol: 'lector' })
    expect((await aprobar(a)).status).toBe(403)
    expect((await aprobar(mundo(), VIDEO_ID, null)).status).toBe(401)
    expect(a.llamadas.some((l) => l.ruta.endsWith('aprobar_video'))).toBe(false)
  })
  it('un reel de otra organización o inexistente es 404 sin RPC', async () => {
    const m = mundo({ video: false })
    expect((await aprobar(m)).status).toBe(404)
    expect((await aprobar(mundo(), 'x')).status).toBe(404)
    expect(m.llamadas.some((l) => l.ruta.endsWith('aprobar_video'))).toBe(false)
  })
  it('un reel que no está listo es 409', async () => {
    const r = await aprobar(mundo({ rpc: () => new Response('{"message":"El reel todavía no está listo"}', { status: 409 }) }))
    expect(r.status).toBe(409)
    expect((await r.json()).error).toMatch(/listo/i)
  })
})
