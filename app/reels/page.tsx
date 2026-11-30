import { headers } from 'next/headers'
import { ErrorDeCarga } from '@/components/error-de-carga'
import { Aviso, Encabezado, Navegacion } from '@/components/navegacion'
import { AvisoSoloVer } from '@/components/ui/aviso-solo-ver'
import { AutoRefrescar } from '@/components/videos/auto-refrescar'
import { ListaReels } from '@/components/videos/lista-reels'
import { HEADER_USUARIO } from '@/lib/auth/acceso'
import { leerReels, type PantallaReels } from '@/lib/videos/lista'
import { leerContextoReels, vencerCortados } from '@/lib/videos/pantalla'
import { enCurso } from '@/lib/videos/tipos'

export const dynamic = 'force-dynamic'

export default async function Reels() {
  // Lo pone proxy.ts tras verificar la sesión. Solo decide qué botones se ven: los endpoints mandan.
  const usuarioId = (await headers()).get(HEADER_USUARIO)
  const ctx = await leerContextoReels(process.env, usuarioId, fetch)

  let pantalla: PantallaReels | null = null
  let fallo: string | null = ctx.tipo === 'error' ? ctx.mensaje : null
  if (ctx.tipo === 'ok') {
    try {
      await vencerCortados(ctx.supabase, fetch)
      pantalla = await leerReels(ctx.supabase, fetch, { topeUsd: ctx.topeUsd })
    } catch (e) {
      console.error('[reels] no se pudo cargar:', e)
      fallo = e instanceof Error ? e.message : String(e)
    }
  }
  const hayEnCurso = pantalla?.promociones.some((p) => p.reels.some((r) => enCurso(r.estado))) ?? false

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <Navegacion activa="/reels" />
      <Encabezado titulo="Reels" bajada="Un video vertical de tu moto en movimiento, con tu placa aprobada al final. Elegís la promoción, cómo se mueve y cuánto dura." />
      <Aviso>
        Cada reel cuesta plata real (menos de un dólar el de 8 segundos): se calcula antes, lo confirmás con un click y queda registrado lo que costó. La IA puede cambiar
        detalles de la moto: miralo antes de publicarlo.
      </Aviso>
      {ctx.tipo === 'ok' && !ctx.puedeEditar && (
        <div className="mb-6">
          <AvisoSoloVer />
        </div>
      )}
      {fallo || !pantalla ? (
        <ErrorDeCarga />
      ) : (
        <>
          <ListaReels promociones={pantalla.promociones} />
          <AutoRefrescar activo={hayEnCurso} />
        </>
      )}
    </main>
  )
}
