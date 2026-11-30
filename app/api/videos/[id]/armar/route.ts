import { manejarArmarDeNuevo } from '@/lib/videos/armar-de-nuevo'

// Gratis: rearma la placa y corre ffmpeg (30 s como mucho) con el clip que ya está pagado. No llama a Gemini.
export const maxDuration = 60

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  return manejarArmarDeNuevo(request, id, process.env, fetch)
}
