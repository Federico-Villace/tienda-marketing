import { manejarEstimacionVideo } from '@/lib/videos/estimar'
import { manejarListaVideos } from '@/lib/videos/lista'

// Solo lee, arma la placa de cierre (gratis) y escribe filas: no llama a Gemini. La placa 9:16 de una plantilla de diseño se dibuja acá.
export const maxDuration = 60

export function GET(request: Request) {
  return manejarListaVideos(request, process.env, fetch)
}

export function POST(request: Request) {
  return manejarEstimacionVideo(request, process.env, fetch)
}
