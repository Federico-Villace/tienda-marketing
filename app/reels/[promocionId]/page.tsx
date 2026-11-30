import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ErrorDeCarga } from '@/components/error-de-carga'
import { Encabezado, Navegacion } from '@/components/navegacion'
import { HacerReel } from '@/components/videos/hacer-reel'
import { HistorialReels } from '@/components/videos/historial-reels'
import { HEADER_USUARIO } from '@/lib/auth/acceso'
import { UUID } from '@/lib/agentes/http'
import { leerReels, type PromoReelVista } from '@/lib/videos/lista'
import { leerContextoReels, vencerCortados } from '@/lib/videos/pantalla'

export const dynamic = 'force-dynamic'

export default async function ReelsDePromocion({ params }: { params: Promise<{ promocionId: string }> }) {
  const { promocionId } = await params
  if (!UUID.test(promocionId)) notFound()
  const usuarioId = (await headers()).get(HEADER_USUARIO)
  const ctx = await leerContextoReels(process.env, usuarioId, fetch)

  let promo: PromoReelVista | null = null
  let fallo: string | null = ctx.tipo === 'error' ? ctx.mensaje : null
  if (ctx.tipo === 'ok') {
    try {
      await vencerCortados(ctx.supabase, fetch)
      const pantalla = await leerReels(ctx.supabase, fetch, { topeUsd: ctx.topeUsd })
      promo = pantalla.promociones.find((p) => p.id === promocionId) ?? null
      // Solo las promociones APROBADAS tienen reels: otra cosa es una dirección que no existe.
      if (!promo) notFound()
    } catch (e) {
      if (e && typeof e === 'object' && 'digest' in e) throw e
      console.error('[reels] no se pudo cargar:', e)
      fallo = e instanceof Error ? e.message : String(e)
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-10 sm:py-14">
      <Navegacion activa="/reels" />
      <p className="mb-2 text-sm">
        <Link href="/reels" className="text-(--color-tenue) underline hover:opacity-70">
          ← Todos los reels
        </Link>
      </p>
      {fallo || ctx.tipo !== 'ok' || !promo ? (
        <ErrorDeCarga />
      ) : (
        <>
          <Encabezado titulo={`Reel de ${promo.modelo}`} bajada={`${promo.marca} · ${promo.precio}. Elegí cómo se mueve la moto, mirá el precio y confirmá.`} />
          {promo.disponible ? (
            <HacerReel
              promocion={{ id: promo.id, modelo: promo.modelo, marca: promo.marca, miniaturaUrl: promo.miniaturaUrl }}
              precios={ctx.precios}
              puedeEditar={ctx.puedeEditar}
              apagado={ctx.apagado}
            />
          ) : (
            <p className="rounded-md border border-(--color-aviso) px-3 py-2 text-sm text-(--color-aviso)">{promo.motivo}</p>
          )}
          <section className="mt-12 border-t border-(--color-borde) pt-6">
            <h2 className="mb-4 text-lg font-semibold">Tus reels</h2>
            <HistorialReels reels={promo.reels} puedeEditar={ctx.puedeEditar} />
          </section>
        </>
      )}
    </main>
  )
}
