import type { NextConfig } from 'next'

const config: NextConfig = {
  // Next reescribe un bloque en CLAUDE.md en cada arranque. Se deja activo
  // y el bloque commiteado: apagarlo esconde avisos utiles de la version.
  turbopack: { root: import.meta.dirname },
  // La placa de una promocion lee las fuentes con fs (readFile): el trazado de archivos
  // de Next no las ve solo, hay que incluirlas. La clave se compara con picomatch contra
  // la ruta ('/api/promociones/[id]/placa'): '*' no cruza '/', por eso '**'. Lo mismo vale para los
  // logos y las texturas de las plantillas de diseño, y para la ruta que los sirve al navegador.
  // ffmpeg arma los reels (lib/videos/armar.ts): el binario es un archivo suelto que el paquete busca en runtime, así
  // que va afuera del bundle y se traza a mano. En Vercel (Linux x64) con pnpm vive bajo node_modules/.pnpm.
  serverExternalPackages: ['@ffmpeg-installer/ffmpeg'],
  outputFileTracingIncludes: {
    '/api/promociones/**': ['./assets/fuentes/**', './assets/logos/**', './assets/texturas/**'],
    '/api/placa-recursos/**': ['./assets/logos/**', './assets/texturas/**'],
    // Las pantallas de promociones leen el manifiesto de logos para mostrar los avisos (¿falta algún logo?).
    '/promocionar/**': ['./assets/logos/**'],
    // El binario de ffmpeg (Linux x64) para armar el reel: lo usan las rutas que arman o rearman un reel.
    // Solo la carpeta real del binario: la del paquete ffmpeg tiene un symlink a ella que Turbopack
    // intenta leer como archivo y rompe el build ("Is a directory"). El paquete en sí lo traza Next como externo.
    '/api/videos/**': ['./node_modules/.pnpm/@ffmpeg-installer+linux-x64@*/node_modules/@ffmpeg-installer/linux-x64/**'],
  },
}

export default config
