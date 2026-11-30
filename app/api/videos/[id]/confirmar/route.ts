import { after } from 'next/server'
import { manejarConfirmacionVideo } from '@/lib/videos/confirmar'

// Confirma y responde 202; Gemini (hasta 230 s, todo el pedido hasta 270 s: PRESUPUESTO_VIDEO_MS) y ffmpeg corren en after(), que
// vive hasta este maxDuration. 300 s es el máximo del plan Hobby con Fluid compute. Un literal: Next lo lee sin ejecutar el módulo.
export const maxDuration = 300

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  return manejarConfirmacionVideo(request, id, process.env, fetch, { programar: (trabajo) => after(trabajo) })
}
