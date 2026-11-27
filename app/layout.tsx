import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import { EnfocarCampos } from '@/components/ui/enfocar-campos'

// La letra de 999motos.com.ar. Queda en --font-jakarta y globals.css la usa como sans.
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' })

// Aplica el tema guardado (components/boton-tema.tsx) antes de pintar, para que no parpadee.
const TEMA_GUARDADO = `try{var t=localStorage.getItem('tema');if(t==='claro'||t==='oscuro')document.documentElement.dataset.tema=t}catch(e){}`

export const metadata: Metadata = {
  title: 'Agencia de marketing con agentes',
  description: 'Lectura, análisis y generación de contenido para redes sociales',
}

// viewportFit 'cover' deja usar el área segura del iPhone (la barra fija la respeta con env(safe-area-inset-bottom)) y
// 'resizes-content' hace que el teclado achique la página en vez de taparla. El zoom con pellizco sigue permitido.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // suppressHydrationWarning: el script de abajo pone data-tema antes de que React hidrate.
    <html lang="es" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_GUARDADO }} />
      </head>
      <body className="min-h-dvh antialiased">
        <EnfocarCampos />
        {children}
      </body>
    </html>
  )
}
