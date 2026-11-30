import { manejarAprobarVideo } from '@/lib/videos/aprobar'

// Solo una RPC.
export const maxDuration = 30

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  return manejarAprobarVideo(request, id, process.env, fetch)
}
