import { manejarEstadoVideo } from '@/lib/videos/estado'

// Solo lee y firma una URL (y vence los reels cortados): no llama a Gemini.
export const maxDuration = 30

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  return manejarEstadoVideo(request, id, process.env, fetch)
}
