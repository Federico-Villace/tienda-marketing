# 06 · Bitácora de decisiones

Una entrada por decisión que costaría plata revertir. Orden cronológico inverso.

---

## ADR-043 · Reels: la IA mueve la moto y la placa aprobada cierra el video

**Fecha:** 2026-12-01 · **Estado:** Aceptada · **Extiende:** ADR-022 (la compuerta) y ADR-042

**Contexto.** Federico pidió video. Veo 3.1 se apagó el 22-oct-2026 y el reemplazo es Gemini Omni (modelo `gemini-omni-1.2-flash`, API Interactions, la misma de las imágenes). Un video
puede deformar o inventar texto: el precio, el logo y las condiciones **no pueden** salir de la IA (regla de la placa). Se pidió además una sección aparte, lo más intuitiva posible.

| Decisión | Elegido | Alternativa | Por qué |
|---|---|---|---|
| Modelo | **`gemini-omni-1.2-flash`** (variable opcional `MODELO_VIDEO`; un motor sin precio no se usa) | `gemini-omni-1.1-flash` | El 3-dic-2026 todo pedido a 1.1 se rutea a 1.2 y se cobra a tarifa 1.2. Veo 3.1 está apagado |
| Qué hace la IA | **Solo mueve la moto** (clip sin texto, desde la foto real de una promoción aprobada) | Interpolar el clip hacia la placa | Interpolar deforma los textos en los cuadros intermedios: el precio lo escribiría la IA |
| Cierre | **La placa aprobada en 9:16 pegada al final** (2 s) con ffmpeg en la función (`@ffmpeg-installer/ffmpeg`) | Unir en el navegador (WebCodecs); entregar clip y placa sueltos | En el navegador es frágil en celulares; sueltos no es "un click". Si ffmpeg no entra en el deploy, el plan B es la entrega suelta |
| Placa de cierre | La aprobada si es 9:16; plantilla de diseño o grilla: la misma placa en 9:16 (gratis); otra: centrada sobre su propio fondo desenfocado | Pedir otra imagen paga | No cuesta nada y el precio/logo salen del mismo dibujo aprobado |
| Duración | **El usuario elige 8 s o 15 s** (default 8). El estimado depende de la duración | Fija en 8 s | Lista en `DURACIONES_VIDEO_S`: abrir otra duración es agregar un número |
| Resolución | **720p** (constante `RESOLUCION_VIDEO`) | 1080p (+50%) | Alcanza para un reel; queda lista para abrirla |
| Audio | **Sin audio**: el reel sale mudo (`-an`); el audio de la IA se descarta | Dejar el de la IA | Por ahora; la música se pone al publicar y llegará como mejora aparte |
| Estilos | Giro 360°, Estudio con luces, Ruta al atardecer, Ciudad de noche. Prompt **fijo en inglés** por estilo, sin dato de la promoción | Prompt libre | Lo que se manda al modelo es testeable y no puede arrastrar un precio ni una marca |
| Una o varias motos | **Solo promociones de una moto** (las de varias motos aparecen "todavía no") | Reel de grilla | Queda para después |
| Modo | **Síncrono dentro de `after()`**: se confirma, se responde 202 y Gemini + ffmpeg corren hasta el `maxDuration` (300 s). La pantalla pregunta el estado cada 5 s | `background=true` (guarda el pedido 55 días); cron | Hobby permite un cron por día. La doc recomienda el modo síncrono. Si la latencia real pasa de ~230 s se pasa a background (R54) |
| Cobro | **Una fila de `generaciones` (tipo `video`)**: misma RPC `confirmar_generacion` (doble click, vencimiento a 15 min, tope mensual) y mismo `gasto_generaciones_mes` | Tabla de cobro aparte | El tope mensual ya cubre todo sin tocar una línea de SQL del cobro |
| Estimado | `8 s = US$ 0,70` y `15 s = US$ 1,28` (720p): video + entrada + pensamiento, **+20%** de margen, recalculado en el servidor | Mostrar el real | El real sale del `usage`; se registra siempre como número (nunca null) |
| Dónde vive | **Sección propia "Reels"** en el menú principal (`/reels`, `/reels/[promoción]`); el paso 6 solo trae un link | Un paso más del asistente | El reel parte de una promoción ya aprobada; no es parte de armarla |

**Cómo funciona.** (1) *Ver precio* (`POST /api/videos`) arma la placa de cierre gratis, guarda la generación de video `estimada` y el reel `pendiente`; **no llama a Gemini**. (2) *Confirmar US$ X*
(`POST /api/videos/[id]/confirmar`) recalcula el precio, descarga la foto y la placa **antes** de la compuerta y recién después la RPC; responde 202. (3) En `after()`: Gemini → clip a Storage
→ la generación se cierra `ok` con su costo real → ffmpeg → `listo`. Cada cambio de estado es un UPDATE condicionado al estado anterior. (4) `GET /api/videos/[id]` pasa a `fallido` los reels cortados
(`vencer_videos`, 6 min). (5) Si falla solo el armado, *Armar de nuevo* es gratis con el clip ya pagado.

**Costo real.** Timeout de Gemini (504) = se registra el estimado (pudo cobrarse); cualquier otra falla sin respuesta, 0; un bloqueo de seguridad, lo que informe el `usage`; un reel cortado a mitad
(la función murió) cobra el estimado al vencer (R53).

**Lo que no cambia.** Nada se gasta sin estimar, mostrar y el click en "Confirmar US$ X". Ningún cliente escribe en la base; el reel se guarda en un bucket privado (`videos`).

**Consecuencias.** Migración `20261201120000_videos.sql` (la aplica Federico), dependencia nueva `@ffmpeg-installer/ffmpeg` (68 MB; entra en los 250 MB de Hobby), y dos riesgos abiertos (R53, R54).

---

**Adenda (2026-12-01): el video va con `store: true`.** En producción Gemini respondió 400 *"store=true is
required when response format has video delivery set to URI"*. A diferencia de las imágenes (`store:false`), el
reel se pide con `store: true`: Google retiene la interacción (la foto de la moto y el clip, nada de la promo ni
precios) por su plazo de retención. La entrega inline no lo exige, pero la doc la deja para videos de menos de
4 MB y un reel de 15 s la pasa. La foto es de producto: se acepta.

## ADR-042 · Pasos más cortos: el paso 4 en cuatro partes, obligatorios claros y un resumen al final

**Fecha:** 2026-11-30 · **Estado:** Aceptada · **Extiende:** ADR-041 · **Solo UI:** sin base de datos, sin migraciones y sin tocar la compuerta de costo

**Contexto.** El paso 4 juntaba en una sola pantalla las plantillas, los ajustes de diseño, los textos, las opciones de imagen, la compuerta y las versiones: mucho scroll,
y no se sabía qué era obligatorio ni por qué un botón estaba apagado. Federico pidió pasos más cortos, poder ir y volver fácil, obligatorios marcados y un resumen al final.

| Decisión | Elegido | Alternativa | Por qué |
|---|---|---|---|
| Partir el paso 4 | **4 partes en el mismo componente: Diseño → Textos → Imagen → Revisar.** La parte vive en el estado; la URL la sigue con `window.history.replaceState` (`?paso=4&parte=x`) | Un paso nuevo por parte (6 → 9 pasos) | Seguir siendo "6 pasos" no rompe la lista, el stepper ni los links. Sin desmontar, lo escrito no se pierde. El orden importa: en la copia fiel la IA escribe los textos al generar |
| Cambiar de parte | Siempre `await guardarPendiente()`: si falla no cambia. Un solo cambio a la vez (doble click no salta dos partes) | Dejar al guardado automático (800 ms) | Con el debounce se perdía texto o salía un 409 |
| Navegación | Mini stepper clickeable (navegar es gratis) y **Anterior / Siguiente**; Siguiente se apaga con el motivo a la vista (`aria-describedby`) | Solo Siguiente | Ir y volver sin trabas |
| Links viejos | `?paso=4` sin `parte` abre en la primera parte con algo faltante (si no falta nada, Revisar) | Siempre Diseño | No se rompen los links ni los marcadores |
| Varias motos | Misma idea; la **grilla no tiene parte de Imagen** (la arman las fotos) | Mostrarla vacía | No hay nada que elegir ni pagar |
| Obligatorios | `*` al lado de la etiqueta (no adentro: no cambia el nombre accesible), `aria-required` y "Para seguir falta: …" debajo del botón. Lógica pura en `lib/promocion/faltantes.ts` y `partes-placa.ts` | Mensajes al enviar | Se ve antes de equivocarse |
| Volver a editar | Desde aprobar y desde el paso final lleva a **Revisar**; "Generar otra" de la tanda, a **Imagen** | Siempre a la primera parte | Quien vuelve casi siempre quiere mirar la placa |
| Resumen del paso 6 | `lib/promocion/resumen-final.ts` (puro, con tests): moto(s), texto, diseño, fondo, imágenes, aprobación y **costo de IA de ESTA promoción** = textos + imágenes + formatos extra, con "aprox." si a una generación le falta el costo real | Mostrar `gastadoUsd` | `gastadoUsd` es el gasto **mensual** de la organización (lo usa la compuerta del tope), no el de la promoción. Las imágenes de una tanda se pagan en la tanda, una estimación sin confirmar no costó, y el análisis del paso 2 se comparte entre promociones: no se suman |

**Lo que no cambia.** La compuerta de costo sigue igual (Ver precio → Confirmar US$ X). Ninguna parte gasta sola ni escribe en la base desde el cliente. Si cambiaron los textos
de una copia fiel después de generar, el aviso de "textos viejos" se ve en Imagen y en Revisar.

**Consecuencias.** En el celu la vista previa se ve solo en Revisar (en escritorio queda fija al costado). Quedó afuera (opcional, para después): plegar acento, letra e
inclinación de los ajustes de diseño en un "Más ajustes".

---

## ADR-041 · Varias motos en una sola placa: copia fiel con todas las fotos o grilla de fotos reales

**Fecha:** 2026-11-20 · **Estado:** Aceptada · **Cierra:** el punto (B) de "Placas en lote" (ADR-032, entrega 2) · **Extiende:** ADR-040

**Contexto.** Julián pide placas con 2 a 4 motos juntas, cada una con su precio. ADR-032 lo dejó para la entrega 2. La copia fiel (ADR-040) ya
copia una referencia y escribe los textos, pero con UNA moto; y sin referencia no había nada para varias motos.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Almacén | La moto principal sigue en las columnas de siempre (`foto_id`, `modelo`, `datos`) y las otras 1 a 3 van en `promociones.motos_extra` (jsonb: `fotoId`, `modelo`, `precio`, `promo`). Se fija al crear: un trigger lo hace inmutable y el PATCH rechaza cambiar modelo, foto o datos | Tabla hija; mover todo a una lista | Una columna nullable es la migración más chica y TODO lo que lee la promoción (lista, resumen, textos, redactor) sigue andando con la moto 1. La inmutabilidad evita rehacer a mano el emparejamiento foto-modelo-precio, que es lo que vigila la revisión |
| Reglas de la base | 1 a 3 extras; no puede ser de una tanda ni de un lote; solo plantilla `copia_fiel` o `varias_motos`; la grilla exige varias motos | Validar solo en la app | Defensa en profundidad (regla #5). El servidor valida cada moto (foto de moto de la organización y viva, precio entero positivo, modelo 2 a 60, sin fotos repetidas, 2 a 4 en total) |
| Entrada | `/promocionar/nueva?que=varias`, una marca para toda la placa, el mismo formulario de motos y la misma subida de fotos que el lote de motos | Un flujo paralelo | Los pasos 2, 3, 5 y 6 son los de siempre; el paso 4 es un componente propio porque el de una moto gira alrededor de UNA escena |
| Camino 1: con referencia | **Copia fiel multi** (`promocion-copia-multi-v1`): Gemini 3 Pro Image recibe las fotos de TODAS las motos y, al final, la referencia; cada moto va emparejada con SU foto, SU modelo, SU precio y SU condición, una por línea y en orden. Pide EXACTAMENTE N motos aunque la referencia tenga otra cantidad | Una llamada por moto y componer | Una imagen coherente con el diseño de la referencia; es lo que pidió Julián |
| Revisión | Misma revisión ciega de ADR-040. El servidor exige que **cada precio esperado aparezca exactamente una vez** (uno repetido sobra, uno que falta bloquea), que **cada modelo y cada condición aparezcan** y que **ningún otro monto o número** aparezca. Cada diferencia dice de qué moto habla. Tope de lectura 32 textos (20 en una moto) | Verificar posiciones | El **emparejamiento por posición** (que el precio 2 esté junto a la moto 2) **no se puede comprobar por software**: el revisor transcribe sin cajas. Lo mira la persona en el paso 5 (R47) |
| Camino 2: sin referencia | **Grilla de motos**: las FOTOS REALES, una tarjeta por moto con su modelo, su precio y su condición, armada con satori (`<PlacaGrilla>`), sin IA. Gratis, sin revisión, sin escena | (a) una escena de IA con todas las fotos; (b) recortes de cada moto | (a) cuesta, la IA puede alterar o mezclar las motos y los textos no se pueden verificar sin el circuito de ADR-040; (b) no hay recorte de fondo en el proyecto: sería una dependencia y un riesgo nuevos. La grilla es 100 % determinística: el precio de cada moto es el cargado y ninguna moto se toca. El costo es estético: se ve el fondo de cada foto (R50) |
| Costo | **Un solo estimado** (imágenes + revisión de cada variante) por la compuerta de siempre. Cada foto de entrada de más suma sus tokens (`imagenesDeEntradaCopia`: moto 1..N + referencia; el tipo de entradas pasa a 0..6) | Mostrar solo la imagen | Regla #3: el servidor recalcula en `confirmar` (409 si no coincide) y las fotos se descargan ANTES de la compuerta. Tope mensual y doble click, los de siempre |
| Pedile un cambio | No se ofrece con varias motos (422) | Hacerlo con la base + una foto | El cambio parte de la imagen y UNA foto: las otras motos se degradarían |
| Textos del redactor (paso 3) | El mensaje nombra todas las motos con su promo y pide textos para el conjunto, **sin precios** (cada precio va en la imagen); el modelo de cada moto respalda sus números en la validación | Mandar los precios | Un texto que cite el precio de una sola moto contradiría la imagen. `INSTRUCCIONES` no cambia (su versión sigue) |
| Aprobación | `aprobar_promocion` (misma firma): el snapshot suma `motos_extra`; la grilla se aprueba sin escena de IA; la copia fiel sigue exigiendo verificación ok | Dejar el snapshot sin las otras motos | Lo aprobado queda completo |

**Reglas duras:** #1 y #2 intactas (la revisión sigue sin ver lo esperado y a Gemini solo le llegan los textos que cargó la persona); #3 reforzada
(un total, una confirmación, la grilla no gasta); #4 sin tokens; #5 todo se escribe desde el servidor y la base defiende lo estructural.

**Costo mostrado por placa** (Gemini 3 Pro Image, 1 variante, tope): 2 motos ~US$ 0,24 · 3 motos ~US$ 0,24 · 4 motos ~US$ 0,25 (2 variantes: el doble). La grilla: sin costo.
Ver `docs/05`.

**Migración:** `supabase/migrations/20261120120000_varias_motos.sql` (aditiva, con bajada comentada). Aplicarla ANTES del push. Variables nuevas: ninguna.

**Se verifica en producción:** `docs/08` sección 33.

**Riesgos nuevos: R47 a R52.**

---

## ADR-040 · Copia fiel de la referencia: la IA escribe los textos y un revisor los verifica

**Fecha:** 2026-11-18 · **Estado:** Aceptada · **Revisa:** ADR-030 (solo en este modo) y ADR-039 (deja de ofrecerse)

**Contexto.** La plantilla "Como tu referencia" (ADR-039) copiaba el armado pero no la tipografía grunge, las texturas ni las
superposiciones: el resultado no se parecía a la referencia. Para copiarla de verdad, la imagen tiene que incluir los textos.

**Decisión.**
1. Plantilla `copia_fiel` (familia aparte, sin migración para el valor). Exige foto de referencia. La IA de imagen recibe la moto y la
   referencia (en ese orden) y **escribe** modelo, precio, condición, frase, botón y lugar. Prompt `promocion-copia-v1`.
2. Un revisor de visión (Gemini 4 Argon, `MODELO_VERIFICACION_TEXTOS` opcional) **transcribe a ciegas** (no recibe lo esperado) y el
   **servidor compara** de forma determinística. Precio, modelo y condición exactos; un número que no se pidió bloquea.
3. Una variante con diferencias, sin revisar o con la revisión fallida **no se puede usar ni aprobar** (también lo exige
   `aprobar_promocion` en la base). Una revisión fallida se repite con su propia compuerta; una con diferencias se regenera.
4. **Sacar textos de la placa:** `diseno.ocultos` (modelo, frase, precio, cuotas, botón, lugar, logos). En las plantillas de diseño y
   clásicas no se dibujan; en la copia fiel se le pide a la IA omitirlos y la comparación exige que estén **ausentes** (un precio
   sacado que aparece bloquea). Sin migración. Cambiar qué se saca después de generar obliga a generar otra imagen.
5. Costo: el estimado de la generación es **imágenes + revisión de cada variante** y entra por la misma compuerta (`confirmar_generacion`).
   La re-verificación tiene su compuerta (`reservar_verificacion_texto`, tope mensual, una en vuelo). Motor por defecto del modo:
   Gemini 3 Pro Image; Nano Banana se puede elegir con aviso.
6. El logo lo pega nuestro renderer (satori) en la caja que vio el revisor; si no hay logo dibujable la IA escribe el nombre.
7. Otros formatos: imagen nueva pagada aparte, cada una con su revisión. "Como tu referencia" deja de ofrecerse (las promociones que la usan siguen andando).

**Consecuencia.** Sale de la regla "el texto lo dibuja siempre la plantilla": acá lo escribe la IA, pero el precio sigue siendo el
cargado y nada se aprueba sin verificación ok.

### Adenda (19-nov-2026) · Copia fiel en las tandas

**Contexto.** La copia fiel solo se ofrecía por promoción. Una tanda de marcas, un lote de motos o un lote de textos obligaba a ir pieza por pieza.

**Decisión.**
1. **Tres tipos de tanda la ofrecen**, elegida **una vez** para todas las piezas: marcas (una moto, una pieza por concesionaria), lote de motos
   (ADR-032 A) y lote de textos (ADR-032 C). La referencia se sube una sola vez; los textos sacados de la placa (`diseno.ocultos`) valen para todas.
   Sin fondo que elegir.
2. **Una imagen por moto y por juego de textos.** Las piezas que piden EXACTAMENTE los mismos textos (mismo hash de `textos_esperados`) comparten imagen
   y el logo de cada concesionaria lo pega el renderer por pieza. Si los textos difieren (por ejemplo una marca sin logo dibujable: su nombre entra
   al texto) se genera una imagen por juego de textos. En un lote de motos cada moto y cada texto tiene su imagen y su revisión.
3. **Un solo total, una sola confirmación.** Todo entra por la compuerta de LOTE de ADR-032 (`crear_lote_generacion` → `confirmar_lote_generacion`:
   todas o ninguna, un chequeo del tope sobre el total). El estimado de cada imagen ya incluye la revisión de textos de cada variante (ADR-040 §5), así
   que "Ver precio" muestra "N imágenes + revisión de textos: ~US$ X en total" y "Confirmar" cobra eso, de una vez. El servidor recalcula el precio al
   confirmar y responde 409 si no coincide. Nada se genera ni se revisa antes del click.
4. **Migración aditiva** `20261119120000_copia_fiel_en_lotes.sql`: saca el check `generaciones_copia_sin_lote` (que prohibía una copia fiel dentro de
   un lote) y `crear_lote_generacion` (misma firma) guarda `textos_esperados`, `textos_hash` y `modelo_verificacion` de cada ítem y devuelve el hash de
   cada uno (varios ítems del mismo grupo no se distinguen por el orden de las filas). `generaciones_copia_completa` sigue vigente.
5. **Máximo 10 imágenes por lote** (el tope de la base). Si los textos obligan a más (muchas motos × marcas sin logo), responde 422 con el motivo y se
   pide el precio de algunas motos primero.
6. **"Aplicar a las N" no pisa en silencio la copia fiel.** Pasar de la copia fiel a una plantilla de siempre (o a la inversa, o cambiar la referencia o
   los textos sacados) lista lo que cada pieza tenía y espera "Aplicar igual"; si todas tenían la copia fiel también avisa, porque es lo que habían elegido.
   "Ver precio" con cambios sin aplicar que pisarían algo no estima: pide confirmar primero.
7. **Cada pieza muestra su revisión** ("Textos revisados" o las diferencias). Una pieza cuya imagen "difiere", no se pudo revisar o es de textos viejos **no
   queda lista, "Usar esta imagen" queda bloqueado y "Aprobar todas" no la incluye** (la base lo exige igual al aprobar). Volver a revisar una imagen
   cuya revisión falló y generar otra para una sola pieza van por su propia compuerta (precio → Confirmar), la misma de la promoción suelta.
   Una imagen generada sola para una pieza (desde su paso 4) también cuenta para esa pieza en la tanda.

**Se descartó:** una estimación por imagen (varios "Confirmar" sueltos: rompe "el total se confirma de una vez o no se confirma" de ADR-032) y obligar a
textos idénticos en la tanda de marcas (dejaba afuera a las concesionarias sin logo dibujable).

## ADR-039 · Plantilla "Como tu referencia": un modelo de visión lee la foto y la placa copia su layout
**16-nov-2026 · Decidido por Federico**

Un cliente probó "Diseño completo" (ADR-038) esperando que la placa copiara el **layout** de su referencia, y lo que copiaba
era solo el estilo de la imagen. Esto lo resuelve de verdad: con una foto de inspiración en "Diseño completo", un modelo de
visión **lee** dónde va cada bloque (moto, modelo, precio, condición, frase, botón de pie y logos), con qué colores y qué estilo
de letra, y la placa se arma igual, **con el texto de la persona**. **Una migración** (`20261117120000_plantilla_referencia.sql`,
aditiva) y **cero dependencias nuevas**.

**Decisiones:**

1. **El texto lo sigue dibujando SIEMPRE la plantilla** (satori + `<Placa>`); la IA nunca escribe y el único precio es el
   cargado (regla #3 de `docs/01`). El modelo de visión devuelve un JSON **sin ningún campo de texto libre**: cajas relativas
   (0 a 1), colores `#RRGGBB` y enums cerrados (categoría de letra, alineación, estilo de precio). Una instrucción escrita
   dentro de la imagen no tiene dónde ir; como mucho mueve números, y esos se acotan.
2. **La respuesta del modelo es entrada NO confiable.** `leerLectura` la reconstruye con claves cerradas y `repararPlantilla`
   (puro, con tests) la deja usable: acota las cajas al lienzo (las medidas salen de `fotos.ancho/alto`, no del modelo),
   agranda la moto si es muy chica, impide que un texto pise la moto o a otro texto (prioridad precio > modelo > condición >
   frase > CTA > logos), respeta mínimos de tamaño medidos contra todas las fuentes del rol, garantiza contraste WCAG contra
   lo que hay detrás y mapea la categoría de letra a una de la lista cerrada de fuentes. Si no hay con qué armar la placa
   (no es una placa, falta la moto, el modelo o el precio) la lectura queda **inutilizable** y se cae a la plantilla de
   siempre más parecida por el tono del fondo (impactante, deportiva o editorial, con el acento más cercano).
3. **Una tabla caché inmutable, `referencias_diseno`**, por (organización, sha256 de la foto, modelo, versión del prompt). Guarda
   la lectura ya parseada (`crudo`, ≤ 8 KB, auditoría), la plantilla reparada (≤ 4 KB), los avisos, el costo estimado y el
   real y los tokens. Dos fotos iguales comparten lectura; releer una foto ya leída es **gratis**. La promoción apunta a ella
   con `promociones.referencia_diseno_id` (check: `plantilla = 'referencia'` exige una lectura). **No va dentro de `diseno`**: el
   cliente puede escribir `diseno`, y la lectura solo la escribe el servidor (regla #5); además cachea entre promociones.
   Solo tiene política de lectura (RLS) y sus funciones son de `service_role`.
4. **La lectura tiene su PROPIA compuerta de costo** (regla #3), no se mete dentro de la de la imagen: la persona ve el layout
   (gratis) **antes** de pagar la imagen, y el prompt guardado de la estimación sigue siendo el ejecutado. Orden inviolable en
   `POST /api/promociones/[id]/referencia {revision, aceptadoUsd}`: autorizar (el lector no puede) → leer la promoción y la
   foto, descargarla y calcular su sha256 → recalcular el precio en el servidor (si no es el que se aceptó, **409** sin
   cobrar) → RPC `reservar_lectura_referencia` (caché sin cargo, **una sola en vuelo**, tope mensual) → recién ahí **una**
   llamada a Gemini → parseo y reparación → `cerrar_lectura_referencia` con el costo **real** → aplicar a la promoción.
   Los rechazos (401, 402, 403, 404, 409, 410, 422, 503) no llaman a nadie; un doble click choca con la reserva (409) y
   cobra una vez. Si aplicar falla por un cambio de revisión, la lectura **queda guardada**: reintentar es gratis.
5. **Modelo de visión: Gemini 4 Argon (`gemini-4-argon`; ver la adenda del 16-nov-2026: Carbon pasó los 60 s), una sola constante** (`MODELO_VISION_POR_DEFECTO` y una fila en
   `PRECIOS_VISION`, `lib/promocion/referencia/precios.ts`). Se cambia a `gemini-4-argon` o `gemini-4-hydrogen` con la variable
   opcional `MODELO_LECTURA_REFERENCIA`, sin tocar código; un modelo que no está en la tabla **no se usa** (error antes de
   llamar). **Precio cargado: US$ 4 de entrada y US$ 20 de salida por millón de tokens, A CONFIRMAR POR FEDERICO** (el de
   lanzamiento de Argon es 2 / 10 y sube a 4 / 20 el 1-dic-2026; se carga el conservador para que el tope
   mostrado nunca quede corto). Ver `docs/05`.
6. **El estimado se redondea hacia arriba y cubre lo peor:** 1.500 tokens de prompt + 1.120 de imagen (supuesto) a la entrada y
   **3.000 tokens de salida** (JSON + pensamiento: se le pide a Gemini como tope y se presupuesta entero) = US$ 0,0705, que se
   muestra como **US$ 0,08** (reemplaza al "US$ 0,01" supuesto en el diseño). El costo real sale de `usage` (entrada + salida +
   pensamiento, cada uno a su precio); sin `usage` o con basura cuenta el tope, un timeout también, un error de Google o de
   red cuenta 0. Una respuesta inválida **se cobra** (Google ya la cobró), no se aplica y queda como `error` para poder
   reintentar. `gasto_generaciones_mes` (misma firma) suma las lecturas: el tope mensual cubre imágenes, videos y lecturas.
7. **Layout elástico por formato** (`layoutReferencia`): tres bandas (lo que está arriba de la moto queda anclado arriba, lo de
   abajo anclado abajo y la banda de la moto absorbe la diferencia), con la variación 1 = espejo horizontal. Si un formato no
   entra con ese diseño, lo dice ("Este formato no entra con el diseño de tu referencia") y los otros siguen.
8. **La moto va en su propia caja, fundida sobre los colores de la referencia, no a sangre completa.** La escena (`marco`,
   ADR-038) se dibuja **más grande** que la caja de la moto, de modo que su franja de la moto (70 % del ancho, del 30 % al 75 %
   del alto) caiga dentro de ella (`cajaDeEscena`), y el aire de arriba y de abajo se desvanece sobre el fondo.
   `VERSION_PROMPT_ESCENA` pasa a **v6**: de la foto de inspiración toma la paleta, la luz y el tratamiento del fondo, **no su
   composición**, y pide el predominio de los colores del diseño leído (validados como `#RRGGBB`, nunca texto libre). Estimar
   la escena con la plantilla `referencia` exige una lectura lista (422 si no). `VERSION_PLACA` no cambia: solo la rama nueva
   suma la lectura al hash, así que las placas de las otras plantillas no se recomponen.
9. **Pantalla (paso 4):** *(reemplazado por la adenda del 16-nov-2026: ahora es una tarjeta dentro de "Plantillas de diseño")* con una foto de inspiración en "Diseño completo" lo primero que se ofrece es "Leer el diseño de tu
   referencia · US$ 0,08" (o "gratis" si esa foto ya se leyó). Tocarlo **solo muestra** el precio; recién "Confirmar US$ 0,08"
   gasta. Después aparece la plantilla "Como tu referencia" y la vista previa gratis, antes de generar la imagen. El botón
   "Usar plantilla Impactante" sigue como alternativa. El lector no ve nada de esto. No se ofrece en una pieza de tanda (la
   estimación de la tanda ya compara la lectura de cada hija: `compartenEscena`).
10. **Ajustes que siguen valiendo:** acento (con "Original", el leído, además de los cinco), tamaños, fuente e inclinación por
    texto (de fábrica, lo leído), frase, condición, CTA, mostrar precio, logo de marca y "Otra variación" (espejo). No aplican
    lista, número ni posición de la frase.

**Alternativas descartadas:** (a) meter la lectura dentro de la estimación de la imagen: un solo click, pero el prompt guardado
no podría depender de la lectura y la persona pagaría la imagen sin haber visto el layout. (b) Guardar el layout en `diseno`:
lo escribe el cliente, roza los 2 KB y no cachea. (c) Escena a sangre completa con velos detrás del texto: depende de que
Gemini respete zonas y no se puede medir contraste sobre píxeles (no hay decodificador JPEG). (d) Pedirle a Gemini que ponga la
moto en porcentajes de la referencia: baja adherencia; se reemplazó por un recorte determinístico de una escena centrada.
(e) Un editor de arrastrar y soltar: es de la Fase 4 (`docs/01`).

**Qué se difirió:** copiar textos de la referencia (ni OCR), fuentes nuevas (una referencia en serif cae a la más parecida y lo
avisa), decorados libres (solo fondo liso o degradé, pastilla o barra de precio y la moto), varias referencias por promoción,
medir contraste sobre la escena real y leer la referencia desde una pieza de tanda.

**Consecuencias:** hay que aplicar la migración antes del deploy. No hay variables obligatorias nuevas (`GEMINI_API_KEY` y
`PRESUPUESTO_MENSUAL_USD` ya existen; `MODELO_LECTURA_REFERENCIA` es opcional). Leer una foto cuesta hasta US$ 0,08 y una sola
vez por foto. **Riesgos nuevos: R32 a R35.**

---

**Adenda · 16-nov-2026 · Primera prueba en producción** (Decidido por Federico)

La primera lectura real con `gemini-4-carbon` **superó los 60 s** del timeout: la API respondió **504 "Gemini tardó demasiado"**, se
registró el tope (US$ 0,08, un timeout pudo haberse cobrado) y no quedó ningún layout guardado. Y la pantalla era incómoda: la
plantilla "Como tu referencia" aparecía **arriba**, en el selector, y había que subir a buscarla después de leer. Cambios:

1. **Modelo por defecto: `gemini-4-argon`** (`MODELO_VISION_POR_DEFECTO`). Carbon (el más capaz) es demasiado lento para esta
   lectura; sigue en la tabla y se vuelve a elegir con `MODELO_LECTURA_REFERENCIA=gemini-4-carbon`. **Precio:** se mantiene el
   conservador de 4 / 20 con `aConfirmar: true`: el de lanzamiento de Argon es 2 / 10 hasta el 2026-11-30 y pasa a 4 / 20 el
   2026-12-01. El estimado sigue siendo **US$ 0,08** (no cambia). Una foto leída con Carbon **no** cuenta como leída con Argon
   (la caché es por modelo): se vuelve a leer y a cobrar.
2. **La foto viaja achicada.** Antes de la reserva el servidor la reduce a **1024 px de lado largo, JPEG calidad 80, sin
   agrandar nunca** (`lib/promocion/referencia/reducir.ts`, `sharp`). Las cajas que devuelve el modelo son proporciones 0..1, así
   que no cambia nada de lo demás; las medidas de reparación siguen saliendo de `fotos.ancho/alto` (la foto guardada, no la
   achicada) y el sha256 de la caché es el de la original. Un archivo que no se puede decodificar es **422 antes de reservar**.
   `tokensImagen` queda en 1120 (el supuesto ya era el máximo de una imagen). **No se manda `media_resolution`**: no está
   verificado contra la Interactions API para esta forma de pedido. **`sharp` pasa a ser dependencia directa** (ya estaba en el
   lockfile, instalada por Next para su optimizador de imágenes: no se descarga nada nuevo).
3. **Timeout 90 s y `maxDuration` 120 s.** Política igual: un timeout se registra al **tope** y la lectura queda en `error`. Esa
   fila **no bloquea** (el índice único solo cuenta pendiente/lista/inutilizable y la reserva solo reusa lista/inutilizable), así
   que un click nuevo **reserva de nuevo** y reintenta; cobra otra reserva al tope mientras no termine bien, por eso el mensaje
   dice "Se cobraron US$ 0,08".
4. **Pantalla:** "Como tu referencia" es **una tarjeta más de "Plantillas de diseño"** y concentra todo el recorrido: si la
   promoción no tiene foto de inspiración deja subir o elegir una (mismo componente `ElegirInspiracion` y mismo guardado que
   "Foto de inspiración"); con foto ofrece "Leer el diseño · US$ 0,08" (o "gratis") por la **misma** compuerta (precio →
   "Confirmar US$ 0,08"); al terminar la tarjeta queda **elegida** y la vista previa se actualiza ahí mismo. Se pasa a "Diseño
   completo" solo (gratis) al leer si estaba en "Solo fondo y ambiente". Mientras lee dice "Leyendo tu referencia… puede tardar
   hasta un minuto" con el botón deshabilitado. Se quitó la segunda oferta de más abajo; la zona de inspiración deja una pista de
   una línea y el aviso de la plantilla clásica apunta a la tarjeta. El lector no ve controles.

## ADR-038 · Plantillas de diseño: decorado determinístico + escena "marco"
**9-nov-2026 · Decidido por Federico**

Responde a las placas de referencia de 999 Motos (impactante con textura, deportiva en azul y amarillo, editorial en
crema): no se pueden pedir enteras a la IA, porque Gemini no escribe bien ni garantiza el precio. **Una migración**
(`20261110120000_plantillas_diseno.sql`, aditiva) y **cero dependencias nuevas**.

**Decisiones:**

1. **El decorado lo dibuja la placa, la IA solo hace la moto.** Textura, pinceladas, diagonales, curvas de nivel,
   número gigante, pastillas y barra de precio salen de código (PRNG con semilla: mismo dato, mismo dibujo). Gemini
   genera una escena **"marco"**: la moto centrada de perfil 3/4, ~70 % del ancho, con el 30 % de arriba y el 25 % de
   abajo libres (`composicion('marco')`, `VERSION_PROMPT_ESCENA` v4). Alternativa descartada: pedirle a Gemini el
   diseño completo (texto roto, precios inventados, regla #2/#3).
2. **Tres plantillas nuevas** (`impactante_textura`, `deportiva`, `editorial`) junto a las seis clásicas, que no
   cambian. Una plantilla de diseño exige la moto al centro (check en la base y en la app) y su zona es `marco`.
3. **`promociones.diseno jsonb`** (≤ 2 KB, null = defaults): acento, frase, condición, CTA, tamaños (−2..+2, de a 8 %),
   posición de la frase, lista y número (editorial), logo de marca. Lo valida el servidor (`validarDiseno`): sin
   montos (salvo el precio cargado), sin emojis, sin teléfonos, CTA de una lista cerrada, acentos de la paleta de esa
   plantilla. **No va dentro de `datos`**: cambiaría el `datos_hash` y dejaría los textos "desactualizados".
   Cambiar el diseño invalida la placa pero **no** la escena ni cobra. Si se cambia de plantilla y el diseño guardado
   ya no vale, se resetea en el mismo PATCH.
4. **Logos por manifiesto** (`assets/logos/manifiesto.json`): cada logo con rol, tono, fondo y, si hace falta,
   `placaClara`. Reemplazar un archivo no toca código y el hash de la placa incluye el sha de los bytes. Los avisos
   (falta, baja resolución, fondo sólido, poco contraste, formato) no bloquean. **WebP no se dibuja**: satori falla con
   ese formato, así que el logo en WebP (Benelli) se trata como faltante, sale el nombre en texto y aparece el aviso.
   Los logos viajan en `assets/` (no en `public/`) y se sirven con sesión por `/api/placa-recursos/[id]`.
5. **Multiformato sin regenerar:** `POST /api/promociones/[id]/formatos` compone la **misma escena** en 1:1, 4:5 o 9:16
   con el layout de ese formato (no es un escalado). Gratis, no escribe la fila, idempotente por hash, sirve en borrador
   y aprobada. `VERSION_PLACA` pasa a `placa-v3` (el hash suma diseño, formato y recursos).
6. **Fuentes OFL y texturas generadas:** Kaushan Script, Barlow Condensed, Archivo Expanded y Sora (TTF estáticos con
   su licencia en `assets/fuentes`); satori no lee fuentes variables ni woff2. Las texturas (`grunge`, `raspado`) las
   genera `scripts/generar-texturas.ts` y un test comprueba que lo commiteado es lo que sale del código.
7. **Foto de inspiración con dos modos:** "Solo fondo y ambiente" (lo de siempre) o "Diseño completo" (emula también
   composición y tratamiento gráfico, **sin ningún texto, número, precio ni logo** de la referencia). El modo viaja en
   la estimación, queda en el prompt guardado y **no cambia el precio**: la compuerta (ADR-022) es la misma.
   `VERSION_PROMPT_ESCENA` v5 y `VERSION_PROMPT_FOTO` v4. Paridad con /creativos: el control vive en `OpcionesImagen`.
8. **Tres fondos de estudio** (oscuro, azul, crema) en las dos pantallas.

**Qué se difirió:** layouts propios para más formatos, más acentos, una cuarta plantilla, avisos de logo con vista
previa, el selector de logo claro/oscuro por la persona, y "aplicar el diseño a todas" en la tanda con lista previa
(el comparador de reemplazos ya soporta el campo `diseno`).

**Consecuencias:** hay que aplicar la migración. Nada gasta sin click. Cambió el hash de todas las placas
(`placa-v3`): las ya guardadas se recomponen al verlas de nuevo.

### Addendum · 11-nov-2026 · Ajustes tras revisar las tres plantillas con una promoción real

Federico probó una TRK 502 con la escena generada con "Estudio azul" y cambió de plantilla. Sin migración ni
dependencias nuevas; `VERSION_PLACA` pasa a `placa-v4` (se recomponen las placas guardadas).

1. **La escena se funde con el fondo por los cuatro bordes** (antes quedaba un rectángulo con filo). Se logra con una
   **sola** máscara SVG cuyo alfa es degradé horizontal × degradé vertical (`mascaraEscena`). Dos `mask-image`
   anidados *no sirven*: satori aplica solo el interno (se probó), mientras el navegador sí los multiplicaría.
   Alternativas descartadas: degradés opacos del color de fondo encima (tapan las diagonales, las pinceladas y el número
   que van detrás) y un `radial-gradient` (corta las ruedas). Satori tampoco tiene `mix-blend-mode`, así que la moto
   no puede "pisar" el círculo de la editorial por silueta: el número y el círculo asoman por arriba y por los costados
   de la escena y la moto los tapa más abajo con el degradé de arriba.
2. **Cada plantilla sugiere un estudio, y avisarlo no es cambiarlo.** Si la imagen se generó con otro fondo que el
   sugerido, el paso 4 muestra un aviso **no bloqueante** con el nombre del fondo y lo que saldría otra imagen
   (~US$, el tope informativo × variantes); su botón solo **elige** ese fondo y lleva a "Ver precio": el gasto sigue
   pasando por la compuerta (ADR-022). Con una imagen ya hecha, elegir plantilla **ya no pisa el fondo elegido** (el
   resumen "Se va a pedir con" mentía). **Con qué fondo se generó la imagen no se guarda como dato:** se lee del
   prompt guardado en la generación (`fondoDelPrompt`) y, en un cambio pedido (ADR-034), se sigue la cadena hasta la
   imagen original. Si no se puede saber (prompt de una versión vieja del texto) no se avisa: no se adivina.
   Alternativa descartada: una columna nueva `fondo` en `generaciones` (migración para algo que el prompt ya dice).
3. **Impactante como la referencia:** el modelo ocupa todo el ancho y cerca de un cuarto del alto, la frase manuscrita
   va en el acento **sobre el hueco de arriba de la moto** y el precio va solo, centrado y enorme, con la condición en
   una fila debajo. Regla de layout con test: ningún texto grande cae sobre la **franja de la moto** (`bandaMoto`: del
   18 % al 85 % de la caja de escena), que es lo que dejaba la frase azul sobre la rueda. Los pasos de tamaño pasan de
   ±8 % a **±12 %** (con 8 % casi no se notaba).
4. **Deportiva como la referencia:** el contorno del modelo queda **a la vista** debajo del panel blanco (antes estaba
   detrás de él), la frase va grande debajo de la moto en dos líneas parejas, el precio es una barra a lo ancho y hay
   cuñas y líneas diagonales que cruzan la placa. El acento por defecto ya era el amarillo flúor: el naranja que se vio
   venía de un acento guardado en otra plantilla, así que **al cambiar de plantilla el acento guardado se descarta**
   (cada plantilla tiene su paleta); el resto del diseño se conserva si sigue valiendo.
5. **Pantalla:** se ve **una sola** placa (la final cuando está al día; si no, la vista previa), el mensaje de la final
   que ya existía dice "Lista: la imagen final ya tenía estos cambios", la 999motos no repite su nombre al pie (el
   logo 999 ya está arriba) y guardar un cambio vuelve a leer lo que dibuja el servidor (el resumen "Tu promoción").

**Aprendido de satori (riesgo R15):** `color: transparent` hace que **no dibuje el texto ni su contorno** (se usa un
relleno al 1 %); `-webkit-text-stroke` solo anda con `WebkitTextStrokeWidth/Color` por separado.

### Addendum · 13-nov-2026 · Fuente, inclinación y "otra variación" por texto (lote 6)

Lo pidió el uso real: la misma placa con otra letra, un texto inclinado o la distribución cambiada, **gratis y sin
regenerar la escena** (todo es re-dibujar la placa). Sin migración (el `check` de `promociones.diseno` solo pide un
objeto de ≤ 2048 bytes) y sin dependencias nuevas. `VERSION_PLACA` pasa a `placa-v5`.

1. **Fuente por texto (modelo, frase, precio): una lista CERRADA por rol, no "todo Google Fonts".** `diseno.fuentes`
   guarda solo lo elegido; el default es la fuente de la plantilla, así que las placas existentes no cambian. Se
   ofrecen 11 fuentes OFL nuevas en TTF estático (Bebas Neue, Oswald, Archivo Black, Russo One, Teko, Montserrat,
   Black Ops One para el modelo y el precio; Caveat Brush, Pacifico, Lobster y Bangers para la frase). Por qué cerrada:
   (a) **la garantía de que entra**: el ajuste (`ajuste.ts`) calcula con un ancho medio por carácter, y cada fuente
   tiene el suyo **medido en el archivo** (suma de avances de "TRK 502 X", "$ 4.500.000", "Tu próxima moto" y la
   misma en mayúsculas, +3 %); `fuentes-elegibles.test.ts` lo vuelve a medir contra el TTF y prueba que cualquier
   fuente en cualquier campo, plantilla, formato y variación entra en su caja y no pisa la franja de la moto;
   (b) **calidad**: se descartan las que no tienen ñ, tildes, ¿¡ o $, y las de un solo caso (Bebas Neue no va en la
   frase); (c) **satori no lee WOFF2 ni fuentes variables**: cada fuente es un TTF estático commiteado con su licencia.
   Descartadas por licencia: Permanent Marker y Satisfy (Apache 2.0, no OFL; se reemplazaron por Lobster y Bangers).
   En la deportiva y la editorial la frase va en mayúsculas, salvo las fuentes de caligrafía (se leen en minúsculas).
   Las siete fuentes de siempre **conservan sus constantes** para no mover las placas hechas: su desvío real es de
   hasta ~4 % (Archivo Expanded), dentro del margen de 48 px del lienzo; el único cambio fue medir la bajada de la
   editorial en mayúsculas (es más ancha), lo que justifica el `placa-v5`.
2. **Inclinación por texto** (`diseno.inclinacion`: −10, −5, 0, 5 o 10°). `transform: rotate()` sobre el bloque de
   texto, alrededor de su propio centro (girar la caja entera movía el texto lejos de su lugar). El ajuste calcula el
   rectángulo **rotado** (`cajaRotada`) y achica la letra hasta que entra en su caja: como la caja nunca toca la
   franja de la moto, el texto inclinado tampoco. La frase de la impactante viene a −6° de fábrica; ese valor se
   respeta tal cual y se vuelve a él con "Inclinación original" (que quita la clave).
3. **"Otra variación"** (`diseno.variacion`, 0 a 2 por plantilla; la 0 es la de siempre). Impactante: 1 = el modelo
   pasa debajo de la moto y la frase sube junto al logo, 2 = la frase y el precio en una fila debajo de la moto.
   Deportiva: 1 = el panel del modelo (con su contorno) debajo de la moto, 2 = el precio sobre la frase y las
   diagonales espejadas. Editorial: 1 = la bajada arriba y el modelo debajo de la moto, 2 = espejada (lista, precio y
   condición cambian de lado, banda inclinada al otro lado). La moto queda al centro y protagonista; tests de layout
   las recorren × 3 formatos. Al cambiar de plantilla se descarta una variación que la nueva no tenga (hoy todas tienen 3).
4. **Pantalla:** en el paso 4, por texto, un selector de fuente (cada opción en su propia letra) y una botonera de
   inclinación, y un botón "Otra variación". Mismo camino de guardado que los demás ajustes (PATCH con revisión); no
   estima, no confirma ni regenera; el lector no los ve.

**Fuera de alcance:** un editor libre de arrastrar y soltar (mover, redimensionar, subir fuentes propias) es de la
Fase 4 (docs/01). Esto es a propósito acotado: pocas decisiones, todas garantizadas por tests.

### Addendum · 16-nov-2026 · "Diseño completo" copia el estilo, no el layout

Un cliente probó "Diseño completo" con una placa de referencia y una plantilla clásica, y esperaba que se usara el layout
de la referencia. No es lo que hace: **"Diseño completo" es solo estilo y composición de la imagen** (luz, colores,
encuadre); los textos, el precio y los logos los dibuja siempre la plantilla elegida, en su lugar (regla de
`docs/01-alcance-mvp.md`). Cambios, todos gratis y sin tocar la compuerta de costo:

1. El texto de la opción lo dice tal cual.
2. Con una plantilla clásica y "Diseño completo", el paso 4 muestra un aviso con el botón "Usar plantilla Impactante"
   (mismo guardado gratis que tocar la miniatura). **No** se cambia la plantilla sola.
3. Una descripción de fondo sin ninguna letra ni número ("-", "...") cuenta como vacía y no llega al prompt. El texto
   fijo del prompt no cambió: `VERSION_PROMPT_ESCENA` sigue en v5.

**Hecho después (ADR-039):** "derivar la plantilla de la referencia" (leer el layout de la referencia y armar la placa con él).

---

## ADR-037 · Pantallas pensadas para escritorio y para el celu
**6-nov-2026 · Decidido por Federico**

Responde al feedback de 999 Motos: en escritorio las pantallas no aprovechaban el ancho y la placa quedaba al final
de todo; en el celu había que scrollear mucho, los botones eran chicos y no se podía comparar ni bajar. **Sin
migración ni dependencias nuevas**: es solo pantalla.

**Decisiones:**

1. **Ancho:** las pantallas de edición (`/promocionar/[id]`, la tanda y `/creativos`) pasan a `max-w-7xl`;
   `/promocionar/nueva` queda angosta (es un formulario). Alternativa: ancho completo, descartada por líneas
   demasiado largas.
2. **Controles a un lado, vista previa fija al otro** (`EditorConVistaPrevia`, desde 1024 px: dos columnas, la previa
   `sticky`). En el celu es una columna y la previa se renderiza **una sola vez** (no se duplica la placa, así los
   tests y el rendimiento no dependen del tamaño). Lo usan el paso 4, "Crear imagen" y, con un resumen
   (`ResumenPromocion`), los pasos 1 a 3, 5 y 6.
3. **Ampliar con el `<dialog>` nativo** (`Lightbox`): foco atrapado, Esc y fondo gratis y sin dependencias; zoom con
   pellizco en el celu. Alternativa: una librería de lightbox (peso y mantenimiento por algo que el navegador ya trae).
4. **Comparar dos versiones** (máximo 2; marcar una tercera saca la más vieja) en un diálogo lado a lado. Es solo
   mirar: no llama a nadie.
5. **Carrusel en el celu** para las versiones: `scroll-snap` horizontal bajo 1024 px y grilla desde ahí.
6. **Tanda: "Comparar placas"** (`GrillaComparacion`): una tarjeta por pieza viva con la placa **en vivo** (la misma
   del paso 4) o la final si está aprobada, más precio, titular, promo y estado. Gratis: no genera nada.
7. **Descargar una o todas** sin zip: en escritorio un click por imagen, de a una y con pausa de 400 ms (Chrome puede
   preguntar **una vez** "¿permitir varias descargas?"); en el celu, si el navegador comparte archivos, se abre el
   menú de compartir con todas las imágenes (ahí está "Guardar imagen" en Android y en iPhone); si algo falla se abre
   la imagen con "Mantené apretada la imagen para guardarla". Alternativa descartada: un zip (suma una dependencia y
   arma el archivo en la memoria del celu). La lógica está en `lib/descargas` con sus dependencias inyectadas.
8. **Barra de acción fija** (`BarraAccion`) con la acción principal de cada paso (Seguir, Ver la versión final,
   Aprobar, Crear, Aprobar todas). **"Confirmar US$" no se mueve**: queda junto al precio, a la vista (regla #3).
9. **Toques de 44 px** (`min-h-11`) en los botones, opciones y campos compartidos, y letra de 16 px en los campos del
   celu (con menos el iPhone hace zoom al escribir).
10. **Pasos cortos en el celu:** encabezado "Paso N de 6" con barra de progreso y las opciones secundarias plegadas
    (`Plegable`, un `<details>`).
11. **Teclado:** `viewport` con `viewportFit: cover` e `interactiveWidget: resizes-content` (el teclado achica la página
    en vez de taparla), `min-h-dvh`, y un único oyente (`EnfocarCampos`) que trae al medio el campo que se toca.
12. **Subidas con progreso** (`postFotoConProgreso`, `XMLHttpRequest` porque `fetch` no da el avance de subida) y
    "Reintentar" que vuelve a mandar la foto ya achicada sin elegirla de nuevo. Sigue pasando por `/api/fotos`: el
    navegador **no** escribe en Storage (regla #5).
13. **Cámara o galería:** el `<input type="file" accept="image/*">` sin `capture` deja elegir las dos en el celu.
14. **Un solo render de la previa** y tests de comportamiento (no de textos ni de estilo): el aspecto se revisa a ojo.

**Consecuencias:** nada nuevo gasta plata sin click. Cambió el orden en el DOM del paso 4 (la previa va en su
columna): los tests se ajustaron por rol y nombre.

---

## ADR-036 · Feedback de la tanda 2: promo por placa, texto a mano, titular con números que no son plata y costos a centavos
**5-nov-2026 · Decidido por Federico**

Cierra el feedback de 999 Motos de la prueba de la tanda 2 que no era un bug. **Sin migración**: todo es
pantalla, un par de lecturas y el texto de dos prompts.

**Decisiones:**

1. **Promo por placa sin migración.** `datos.promo` ya vive por fila en `promociones.datos` y la RPC y el validador ya
   aceptaban promo por ítem. En "Varios textos para una moto" cada texto puede tener la suya (si no la cambia, hereda
   la común y no la manda). Alternativa descartada: una columna `tipo_promo`, que duplicaría la fuente de verdad.
2. **Una moto en varias marcas:** promo común al crear y override por pieza en la tarjeta de la tanda (mismo control
   para los 3 tipos, `PATCH` con `datos` completos; el servidor revalida). Los textos que ya tenía quedan
   desactualizados y se avisa. "Aplicar a las N" nunca manda `datos`.
3. **Titular de la IA:** ya no se rechaza cualquier dígito. Se rechazan los **montos de plata** (mismo criterio que la
   placa: `montosDeDineroEnTexto`) y, si lo escribe la IA, los números que no figuren en los datos cargados (cuotas,
   años, cilindrada o km inventados). Una persona puede escribir cualquier número que no sea plata. Prompts
   `promocion-textos-v2` y `promocion-texto-cambio-v2` (se re-cobra el caché una vez).
4. **Texto para publicar a mano:** se relaja SOLO el origen "edición humana" (hook, cta, altText y hashtags pueden ir
   vacíos; el texto del posteo y el titular son obligatorios). El redactor sigue exigiendo todo. Gratis, sin LLM.
   Alternativa descartada: un tipo `CopyManual` aparte (dos formas = dos caminos en aprobación y snapshot).
5. **Nombre de la foto derivado, no guardado:** el modelo de la promoción más nueva que la usó; sin uso, "Foto sin
   moto asignada". Alternativa: columna `fotos.nombre` pedida al subir (migración): más precisa para fotos de
   /creativos nunca usadas; queda como siguiente paso si el cliente lo pide.
6. **Selector de foto compartido** (`ElegirFoto`) en Promociones e Imágenes. El lote de motos sube fotos nuevas, no
   elige: no lo usa.
7. **Inspiraciones reutilizables:** las últimas 12 (`uso = inspiracion`, no borradas) se pueden elegir sin volver a
   subir, en promo, tanda y /creativos. El servidor ya validaba uso y que esté viva.
8. **Versiones numeradas:** "Original", "Versión N · Cambio: «…»", "En uso", "Volver a esta versión · Gratis", con
   el nombre del motor. Lo mismo en los textos.
9. **Costos legibles (solo display):** `lib/costos/formato.ts`. Real a 2 decimales ("menos de US$ 0,01" si es menos);
   **estimado redondeado hacia arriba** y con "~"; el exacto queda en el `title`. No cambia ningún valor guardado, el
   tope ni la cuenta de la compuerta.
10. **Confirmar antes de pisar:** si "Aplicar a las N" (o el auto-aplicado de "Ver precio") reemplazaría un valor propio
    distinto de una pieza, se lista "Esto reemplaza…" con Aplicar igual / Cancelar. Sin diferencias aplica directo.
11. **Nombres llanos:** ninguna pantalla del día a día dice compuerta, agente, Productor, Estratega ni "Fase N";
    "Texto de la placa" (va en la imagen) separado de "Texto para publicar" (va en Instagram). Quedó sin tocar el mapa
    interno `/fases`.
12. **Un envío fallido no borra lo cargado** (test de regresión en cada formulario).

**Consecuencias:** nada nuevo gasta plata sin click (regla #3). Los estimados se ven siempre iguales o por encima de
lo que puede costar.

---

## ADR-035 · Posts con pauta: los anuncios se ingieren y sus posts salen del ranking orgánico
**4-nov-2026 · Hallazgo de Federico: un post de Benelli Store Quilmes con 907.610 vistas (pauta) aparecía "más de 20× lo habitual" en la home y en /tablero**

El `post_media_view` de Facebook mezcla orgánico y pago, y v26 no los separa. Entra: ingerir los anuncios de cada
cuenta publicitaria, marcar cada post con anuncio como "con pauta", sacarlo del ranking, de la mediana y del
payload orgánico del Analista, y mostrarlo aparte. Los KPIs totales siguen incluyéndolo (son "lo que pasó").

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Tabla | `anuncios` (FK a `cuentas_meta` de tipo ad_account), `meta_campaign_id` como texto sin FK, `campania_nombre` desnormalizado del listado de campañas ya en memoria | FK a `campanias`; expandir `campaign{name}` | `campanias` solo guarda activas o con datos: un boost viejo apunta a campañas que no están. Cero llamadas extra |
| Dónde se cruza | Dentro de `resumen_publicaciones` (Postgres): `con_pauta` y `campania_pauta` | Join en TS | Un round trip y el mismo camino para tablero, home y Analista (regla #2). Cuesta drop/create de la RPC y re-grant |
| Columnas de match | `story_id` (Facebook) e `instagram_media_id` (Instagram) separadas | Un solo `objeto_id` | El match es por plataforma; evita colisiones de formatos |
| Qué es pauta | Cualquier anuncio de la organización con estado distinto de `DISAPPROVED` | Gasto > 0 por anuncio (insights) | Insights por anuncio son más llamadas al tier de 60 puntos (ADR-010). Falso positivo conservador (ver R30) |
| Filtro de la consulta | `effective_status` explícito con todos los estados; si Meta da error 100 se reintenta UNA vez sin el filtro | Sin filtro; filtro por fecha | Sin filtro Meta omite los archivados; el filtro por `created_time` no está sondeado. `limit=500`, pocas páginas |
| Falla de anuncios | Se aísla: campañas y métricas se guardan, el error se anota en la cuenta y la corrida queda `parcial` | Tumbar la cuenta | Preferible ver "parcial" a que la pauta quede invisible sin aviso |
| Exclusión | En `destacarPublicaciones` (una función, tres consumidores: tablero, home, Analista); también `rendimientoPorFormato` | Filtrar en cada pantalla | La home queda resuelta sin tocar la portada |
| Pantalla | /tablero: lista "Con pauta" bajo los destacados, con campaña y link. Home sin UI nueva | Tabla completa | Es información, no un ranking |
| Analista | `analista-v5`: `organico.*` solo con orgánicos, `organico.conPauta {publicaciones, vistas}` solo si hay, un hecho nuevo y una línea de prompt. Nunca textos ni filas de posts pagos | Mandar los pagos con una marca | Regla #2. Cuesta un re-análisis por filtro (~US$ 0,003) |

**Reglas duras:** #1 la capa de análisis no llama a Meta: la pauta llega por la ingesta; #2 al LLM solo van
conteos y vistas agregadas de lo pago; #4 el crudo del anuncio se guarda sin `paging` ni `access_token`; #5 la
tabla tiene solo política de lectura y la escribe el backend.

**Migración:** `20261106120000_posts_con_pauta.sql` (tabla `anuncios` + `resumen_publicaciones` recreada con dos
columnas al final, mismos permisos que antes: solo `service_role`; con bajada comentada). Hay que aplicarla ANTES
del push: sin ella la ingesta nueva falla al escribir `anuncios` y la lectura no trae `con_pauta`. Después de aplicarla
hay que correr "Actualizar estadísticas" para que los posts queden marcados.

**Se verifica en producción:** `docs/08` sección 28.

### Addendum ADR-035 · Posts fuera de lo normal (atípicos) y sin métricas
**4-nov-2026 · Producción: los posts de Benelli Store Quilmes con 907 mil / 813 mil / 114 mil vistas (mediana de la cuenta ~1,5 mil) NO son el objeto de ningún anuncio de nuestras cuentas publicitarias**

Los anuncios usan posts oscuros aparte; el boost se pagó desde una cuenta publicitaria que no vemos (R29) o
Meta cuenta distinto las vistas de un carrusel. Marcar "con pauta" no alcanza: esos posts seguían saliendo como
"más de 20× lo habitual".

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Qué es atípico | Más de `UMBRALES.topeAtipico` (20) × la mediana de vistas de su cuenta (marca × plataforma), en cuentas con 5+ posts y mediana sobre el piso | Pedir a Meta la cuenta publicitaria faltante; umbral por percentil | Es una regla de datos que no depende de ver la plata. 20 es el mismo tope con que ya se muestra "más de 20×" |
| Mediana | Dos pasadas: (1) con todos los posts con métricas se detectan los atípicos; (2) sin ellos se recalcula y esa mediana rankea | Una pasada; iterar hasta estabilizar | Con una pasada los boosts inflan la base y ocultan a los demás. Iterar empezaría a recortar posts legítimos |
| Destino | Salen del ranking, de la mediana y de `rendimientoPorFormato`; se listan aparte en /tablero ("Fuera de lo normal (posible pauta)"). Los KPIs totales los siguen incluyendo | Esconderlos | Es información: Julián tiene que poder verlos y revisarlos |
| Sin métricas | Posts con 0 vistas no entran al ranking, a la mediana ni a formatos; se cuentan en `sinMetricas` y se avisa en una nota. Siguen en los totales | Dejarlos como "los peores" | Un 0 de Meta es dato faltante, no mal rendimiento |
| Analista | `analista-v6`: `organico.*` sin atípicos, `organico.atipicos {publicaciones, vistas}` solo si hay (opcional: los análisis v4/v5 guardados siguen leyéndose), un hecho nuevo y una línea de prompt ("no son mérito orgánico"). Nunca textos ni filas | Mandarlos marcados | Regla #2. Cuesta un re-análisis por filtro |
| Textos | En las listas "Con pauta" y "Fuera de lo normal" el texto se corta a una línea (~90 caracteres) | Texto completo | Los captions largos estiraban la pantalla |

---

## ADR-034 · Editar con IA: pedir cambios a una imagen y a un texto, y las mismas opciones de imagen en todos lados
**29-oct-2026 · Pedido de Federico: "que pueda pedirle un cambio a la imagen y al texto, y que Promociones y /creativos hagan lo mismo"**

Entra: (1) "Pedile un cambio" sobre una imagen ya generada (promociones, tandas, lotes de motos y /creativos),
(2) "Pedile un cambio a la IA" sobre el texto de una promoción y de una pieza, y (3) un solo juego de
componentes de imagen para Promociones y /creativos. La conversación con el Analista (entrega B de ADR-033)
NO entra, pero usa las mismas tablas y RPCs.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Edición de imagen | Generación NUEVA con `base_creativo_id` + `instruccion` por la compuerta de siempre | Endpoint propio de edición; tabla de turnos para imágenes | Reusa tope, RPC, creativos, `escenaEsDe`, galería y costo real. Una sola fuente de verdad del gasto |
| Qué ve Gemini | 1ª imagen = la generada (base), 2ª = la foto real si existe ("la moto tiene que ser idéntica") | Solo la base | Sin ancla, la moto se degrada en cambios encadenados. Cuesta ~US$ 0,0017 más |
| Inspiración en un cambio | No se reenvía (ya está "horneada" en la base) | Reenviarla | Una imagen de entrada menos; el pedido manda |
| Memoria de imagen | `parametros.ajuste = {instruccion, anteriores[≤4], baseCreativoId}` | CTE recursiva sobre la cadena | O(1) de lectura y queda auditado en la fila |
| Variantes por cambio | 1 (el servidor admite 1..4) | 2 fijo | Un refinamiento es una dirección; la mitad de precio |
| Confirmación de imagen | Ver precio del cambio → Confirmar US$ X (`CompuertaImagen`) | Un click con el precio en el botón | Regla #3: es plata real; muestra el tope del mes y el 402 |
| Confirmación de texto | Un click con "~US$ 0,001" + topes en `abrir_turno` (30 turnos y US$ 0,05 por ítem; US$ 0,50 por día de la organización) | Compuerta estimar→confirmar | Son centavos y es idéntico a ADR-027; el tope en Postgres evita el gasto descontrolado |
| Memoria de texto | Texto actual + últimos 4 PEDIDOS que salieron bien (no las respuestas) | Mandar todo el diálogo | El texto actual ya contiene los cambios; prompt chico y costo constante |
| Persistencia | `conversaciones` (una por promoción o por pieza, FK nullable + `num_nonnulls = 1`) + `turnos_conversacion` | Polimórfico sin FK | Mantiene FK y cascade; el Analista suma `analisis_id` con un alter aditivo |
| Funciones | `abrir_turno` / `cerrar_turno` / `fallar_turno` genéricas por (objeto, id); `pedido` y no `pregunta` | Firma del design del Analista | Sirven a los dos |
| Versiones de texto | Promoción: turnos con `{antes, despues}` y "Usar esta" = PATCH de copy existente; pieza: `editar_pieza` (origen 'edicion') + el turno guarda `piezaId` y `version` | Tabla de versiones; valor 'ia' en `origen_pieza` | Cero escrituras nuevas; `ALTER TYPE ADD VALUE` complica la migración (ADR-032) |
| Aprobada | La pantalla usa "Volver a editar" (reabrir) explícito; el cambio de una promoción exige borrador (409). La pieza aprobada se puede cambiar: sale una versión nueva en borrador y la aprobada sigue | Reabrir solo desde el endpoint | Una transición de estado oculta sorprende y rompe la revisión optimista |
| Tanda | El cambio hereda `tanda_id`/`grupo` y se aplica SOLO a la placa desde donde se pidió; botón gratis "Usar también en las otras N placas" (solo si la imagen es de la tanda) | Aplicar a todas | No cambia otras placas sin que se vea |
| Paridad | Componentes únicos en `components/imagenes/` (`CompuertaImagen`, `OpcionesImagen`, `VersionesImagen`, `PedirCambioImagen`); Promociones, tandas, lotes y /creativos son contenedores | Igualar los textos en dos componentes | "Sin cabos sueltos": un cambio futuro se hace una vez. Lo vigila `components/imagenes/paridad.test.tsx` |
| Fondos | `lib/imagenes/fondos.ts` con `OPCIONES_FONDO` + `fondosPara('promocion' \| 'foto')`; `instruccionFondo` sale de `escena.ts` y la usan la escena v3 y el prompt de foto v2. Promoción suma "Mantener el fondo de la foto" (`solo_formato`); /creativos suma descripción, inspiración y "Usar solo mi descripción" | Dos menús | Promoción no ofrece "espacio para texto" (la placa ya reserva su zona) |
| Descargar | Link a la URL firmada con `&download=` agregado en el cliente | Segunda firma por imagen | Supabase lo acepta como parámetro; cero llamadas extra |

**Reglas duras:** #2 al modelo de texto solo le llegan los datos que cargó la persona, el texto actual, hasta 4
pedidos anteriores y el pedido, estos entre « » y sin ids, permalinks ni claves; #3 la imagen pasa por
Ver precio → Confirmar y el texto por `abrir_turno` ANTES de llamar a OpenAI (un 409/429 no gasta nada); un
resultado inválido se cobra y no se aplica; #4 sin tokens en tablas; #5 todo por endpoint y RPC con
`service_role`, las tablas nuevas solo tienen política de lectura.

**Migración:** `20261105120000_editar_con_ia.sql` (aditiva, con bajada comentada). Hay que aplicarla ANTES del
push: sin ella la estimación de un cambio de imagen falla (faltan `base_creativo_id` e `instruccion`) y los
cambios de texto no pueden abrir un turno. La reserva `20261103130000` pensada para el chat del Analista
queda **obsoleta**: ese chat hará una migración POSTERIOR a esta que solo agrega `analisis_id`, amplía el
check y suma la rama 'analisis' en `abrir_turno` (Supabase rechaza un timestamp anterior al último aplicado).

**Se verifica en producción:** `docs/08` sección 26.

---

## ADR-033 · El tablero dice qué funcionó, qué no y qué hacer (Analista v4)
**28-oct-2026 · Pedido de Julián (28-oct): "que el tablero me diga qué funcionó y qué hago con eso"**

Entrega A de 2. Entra: destacados gratis, datos crudos plegados, análisis estructurado con
recomendaciones e ideas para armar, y edición por campos. La entrega B (preguntarle al Analista, chat
con costo por pregunta) queda para después y NO está en esta decisión.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Ranking | TS puro (`lib/datos/destacados.ts`) sobre las filas que ya traen `resumen_publicaciones` y `resumen_publicidad` | RPC SQL nueva | La marca y la atribución viven en TS (ADR-028). Gratis, determinista, sin migración |
| Campañas | Métrica según el objetivo (costo por resultado, por clic o CPM) + gasto mínimo ARS 15.000 + muestra mínima (5 resultados, 30 clics, 5.000 impresiones) | Un solo costo por resultado | Comparar CPC con CPR es mezclar peras con manzanas; "resultado" es mensajes + leads (ADR-014) |
| Publicaciones | Índice = vistas / mediana de su cuenta (marca × plataforma); madurez 3 días; cuenta con 5+ posts; mejores ≥ 1,2×, peores ≤ 0,8× | Vistas absolutas | Las absolutas castigan a Facebook y a las marcas chicas; "2,4× lo habitual" lo entiende cualquiera |
| Piso de vistas y tope de 20× | Una cuenta cuya mediana de vistas es menor a 100 (`UMBRALES.medianaMinimaVistas`) no se compara: sus posts no entran al ranking y el tablero nombra la cuenta. "N× lo habitual" se muestra como "más de 20×" desde `UMBRALES.TOPE_VECES` (`formatearVeces`); al LLM el índice va topado en 20 con unidad "o más × lo habitual" | Mostrar el cociente crudo (caso real: "592,8×" en Facebook de Benelli Store Quilmes) | Con medianas de pocas vistas el cociente es correcto pero no significa nada y destruye la confianza. El valor crudo se conserva internamente. 20 ≤ 31, así que "más de 20×" pasa el verificador de cifras sin tocar `VERSION_PROMPT` |
| Anti-alucinación | El modelo CITA ids de `hechos` (cifras que arma el servidor del payload); la pantalla muestra el valor del payload; un verificador de cifras marca "⚠ Revisá esta cifra: no coincide con los datos" | Confiar en el prompt | Un número que se ve como dato de origen nunca sale del modelo |
| Confianza | La calcula el servidor por la muestra mínima de los hechos citados | Que la diga el modelo | Determinista y testeable |
| Guardado | `analisis.contenido` = JSON validado, `analisis.formato`, `analisis.entrada` (el payload exacto) | Tabla nueva | Reusa caché por hash, historial y ediciones; la entrada permite revalidar ediciones y habilita la entrega B |
| Compatibilidad | Los análisis v1..v3 (texto) se siguen viendo y editando como texto; un JSON ilegible cae a texto; el Estratega y los textos de promoción reciben texto plano | Migrar los viejos | Cero riesgo sobre lo ya guardado |
| Edición | Por campos; se puede quitar ítems, no agregar datos de origen; tope del JSON 16.000 (antes 8.000) | Editar el JSON a mano | El servidor valida forma, largos y ids contra la entrada guardada |
| Ideas → promoción | Link `/promocionar/nueva?...` que SOLO precarga el formulario; avisa que no se creó ni cobró nada | Crear el borrador desde el Analista | Regla #3: nada se crea ni gasta sin que la persona siga |
| Function calling para preguntas | NO (en B el modelo sugiere filtros y la pantalla da un link gratis) | Lista blanca de agregados | No hay RPCs de agregados puros; cada llamada extra tiene costo variable y rompe "el precio se ve antes del click" |
| Costo del botón | `lib/analista/costos.ts` (~US$ 0,003) | Importar de `lib/promocion/costos` | Corta el acoplamiento del tablero con el área de promociones |

**Reglas duras:** #1 la capa 2 sigue sin llamar a Meta; #2 al modelo solo agregados y hechos (nunca filas,
ids ni permalinks); #3 el análisis sigue siendo un click de director u operador con precio visible, y
"Armar esta promoción" no crea nada; #4 sin tokens; #5 todo por RPC/endpoint con la clave secreta.

**Migración:** `20261103120000_analista_v4.sql` (aditiva, con bajada comentada). Hay que aplicarla ANTES del
push: sin ella, el endpoint falla al guardar (`formato` y `entrada` no existen).

**Se verifica en producción:** `docs/08` sección 25.

---

## ADR-032 · Placas en lote: varias motos con el mismo diseño y varios textos sobre una imagen
**28-oct-2026 · Pedido de Julián (27-oct) y de Federico: "¿ahora puedo hacer una tanda toda de un saque?"**

Entrega 1 de 2. Entran la variante A (varias motos, mismo diseño, hasta 10) y la C (la misma
moto con 2 a 5 textos sobre una sola imagen). La B (2 a 4 motos en UNA placa, grilla) queda
para la entrega 2 y no está en esta decisión.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Modelo | La tanda de ADR-028 gana `tipo` (`marcas`, `motos`, `textos`); cada hija tiene `grupo` (moto 1..10) o `variante` (texto 1..5) | Una entidad nueva "lote" | Reusa todo: revisión, aprobar/reabrir/descartar, placa, textos, autoguardado, fila expandible. "Combinada" no es un tipo: es `motos` con más de una marca |
| Unicidad | `(tanda, grupo, variante, marca)` para las no descartadas | Mantener `(tanda, marca)` | La vieja impedía repetir marca (A con una marca, C). Las filas viejas conservan la garantía |
| Tope del lote | Motos ≤ 10, marcas ≤ 7, **placas (motos × marcas) ≤ 14** | Sin tope | 10 × 7 = 70 placas es inmanejable en pantalla y en revisión |
| Escena | Una por moto, compartida entre las marcas de esa moto | Una por hija | El prompt no usa la marca: 4 motos × 3 marcas = 4 cobros, no 12 |
| Compuerta | **Lote de generación**: N generaciones `estimada` con `lote_id`; `confirmar_lote_generacion` las confirma TODAS o NINGUNA con un solo chequeo del tope sobre el total (402 sin confirmar ninguna) | N confirmaciones sueltas desde el cliente; un endpoint que confirme y ejecute | Las sueltas no garantizan "402 sin generar nada"; ejecutar 10 × 2 imágenes en un request no entra en 300 s |
| Ejecución | Aparte de la confirmación: un request por moto (`/api/generaciones/[id]/ejecutar`), de a 2 desde el navegador; `iniciar_generacion_lote` (confirmada → corriendo, PT409) evita correr dos veces | Colas / Workflow | Cada request ≤ 2 imágenes ≈ 125 s < 300 s; Queues es plataforma externa nueva y sobra para ≤ 10 |
| Confirmado y no generado | Queda `confirmada` y cuenta en el tope por su estimado; la tanda muestra "N imágenes pagas sin generar · Generar (sin costo nuevo) · Liberar". Liberar = `error` con costo real 0 | Estado `cancelada` | `ALTER TYPE ADD VALUE` complica la migración; `error` con real 0 ya no suma |
| Falló en Gemini | No se reintenta gratis: "Volver a pedir precio de las fallidas" es un lote nuevo | Reintento automático | Regla #3: volver a llamar cuesta |
| Compuerta vieja | `confirmar_generacion` (misma firma) rechaza ítems con `lote_id` (PT409) | Dejarla | Un ítem confirmado suelto rompería la semántica de grupo |
| Fotos | Se verifican vivas ANTES de confirmar (sin RPC) y se descargan al ejecutar; si falta una, el ítem queda en `error` con costo 0 y sin llamar a Gemini | Descargar las N antes | 10 fotos de 3 MB en una request de 30 s |
| Variantes por moto | 1 o 2 (1 por defecto): con 1 la imagen se usa sola en las placas de esa moto (PATCH por hija, revisable) | Fijo 2 | 10 motos × 2 = US$ 0,90 al tope; con 1 = 0,45 |
| C | Tanda `textos`: K hijas (misma marca, moto y foto) con titular, línea extra y precio propios; la escena compartida es la de la tanda de siempre | Entidad "variantes de placa" | `compartenEscena` ya ignora textos y datos: cero backend de escena nuevo |

**Reglas duras:** #3 reforzada (el total del lote se muestra y se confirma de forma atómica en Postgres;
todo rechazo 401/403/400/404/409/410/422/402 corta antes de Gemini, con tests); #1 y #2 intactas (los
textos usan los mismos endpoints); #4 sin tokens; #5 todo por RPC con la clave secreta.

**Migración:** `20261101120000_placas_en_lote.sql` (con bajada comentada). Hay que aplicarla ANTES del push.

**Se verifica en producción:** `docs/08` sección 24.

---

## ADR-031 · Promociones como lista (historial y pendientes) y menú con nombres que dicen qué hay adentro
**28-oct-2026 · Pedido de Julián (999 Motos), vía Federico**

"Simplificá la UI para que sea más entendible. Que sea un apartado Promociones, y dentro esté
el historial de promociones y las promociones pendientes a finalizar. Que esté en forma de
lista porque cuando haya muchas va a ser un quilombo. Que se entiendan más los menús."

**Decisión (solo UI y lectura; sin SQL ni cambios en las escrituras):**
- Menú: "Promociones" (misma ruta `/promocionar`) es la entrada principal. Las herramientas
  por agente pasan a "Más herramientas" con una línea que dice qué hay: Resultados y análisis
  (`/tablero`), Planes de campaña (`/campanas`), Textos (`/contenido`), Imágenes
  (`/creativos`), Publicaciones (`/publicaciones`) y Hoja de ruta (antes "Fases", `/fases`). Se quitan las insignias F1..F4.
  Las rutas no cambian, así que los links viejos siguen andando.
- `/promocionar` es una lista con pestañas por URL (`?ver=terminar|historial|descartadas`):
  Para terminar (borradores y tandas con alguna hija en borrador), Historial (aprobadas) y
  Descartadas (solo si hay). Filas compactas, una acción por fila (Seguir / Ver / Seguir con
  la tanda); lo secundario (Descargar imagen) va en "Más". Una tanda es UNA fila que se abre
  para ver sus marcas. Orden: actualizado más reciente primero. Páginas de 20 (`?pagina=`).
  Los filtros `marca` y `modelo` se conservan.

**Alternativas descartadas:** `limit/offset` y `Prefer: count=exact` en PostgREST. El filtro
por modelo ignora tildes y espacios (`trk502` = `TRK 502`), cosa que PostgREST no expresa, y
paginar en la base cortaría una tanda entre dos páginas. Se leen hasta 200 filas (una sola
consulta barata, sin imágenes), se filtra/agrupa/pagina en `lib/promocion/lista-vista.ts` y
solo se firman miniaturas y descargas de las filas de la página visible. Si se llega al
tope de 200 la pantalla avisa. Cuando haya más de 200 promociones activas, el paso siguiente
es mover filtro y totales a una vista SQL (decisión nueva).

**Nota nav 2026-11-04:** marca "999 Motos" a la izquierda (lleva a Inicio), Promociones y Resultados como entradas principales con la activa subrayada, y "Más ▾" (menú desplegable) con Imágenes, Textos, Planes de campaña, Publicaciones, Hoja de ruta y Configuración. Reemplaza el bloque "Más herramientas".

---

## ADR-030 · Placa personalizable: fondo descrito, posiciones, texto propio y foto de inspiración
**27-oct-2026 · Pedido de Julián (999 Motos), vía Federico**

"Agregar campo de prompt para las ideas de los fondos, también posicionamiento y texto
como tal [...] poder describir el fondo que uno quiera, el texto que uno quiera ingresar,
dónde aparecerá, y la posibilidad de adjuntar una foto como inspiración." Todo en el paso 4
de /promocionar y, para varias marcas, en la sección de lote de la tanda. Ninguna regla dura
cambia; hay una migración aditiva (`20261031120000_placa_personalizable.sql`).

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Descripción del fondo | `promociones.fondo_descripcion` (≤ 300), de una línea, sin los delimitadores `«»` ni caracteres de control. Entra al prompt de escena como «preferencias de fondo», ANTES de las reglas, y el prompt termina con "las reglas de no modificar la moto prevalecen siempre" | Pegar el texto crudo; ponerlo después de las reglas | El texto de la persona es entrada no confiable: delimitado y subordinado, no puede quitar `REGLAS_EDICION_FOTO`. Prompt `promocion-escena-v2` |
| Indicaciones del paso 1 | Ya no van a la escena: eran para quien escribe los textos (y podían traer teléfonos o montos) | Mandarlas a las dos | Un campo por destino. La etiqueta pasa a "Indicaciones para el texto" |
| Dónde va el texto | Se **integra** con el diseño: `plantilla` = estilo (degradado / panel liso) × posición (arriba / abajo / costado) = 6 ids en la MISMA columna. La pantalla muestra dos controles que componen el id | Una columna nueva `posicion_texto` junto a `plantilla` | Dos controles que dicen lo mismo se contradicen. Las tres plantillas viejas siguen siendo válidas (`oferta_abajo`, `oferta_arriba`, `catalogo`) y las promociones aprobadas no se tocan |
| Dónde va la moto | `promociones.posicion_moto` (izquierda / centro / derecha, por defecto centro) que se pasa a Gemini como composición | Dejarlo a criterio de la IA | Es lo que pidió Julián y es determinístico en el prompt |
| Texto al costado | El lado lo decide la moto: el texto va del lado OPUESTO. Con la moto al centro no hay lado: se rechaza (422 en la app, `check` en la base), y la pantalla mueve la moto a la izquierda en el mismo guardado | Elegir el lado aparte | Una sola fuente de verdad; la mitad libre es la que pide el prompt de escena |
| Titular y línea extra | El titular ya existía; se suma `linea_extra` (≤ 60). Los dibuja la plantilla (Anton / Inter), nunca la IA. Límites con contador según dónde va el texto (40 / 60 arriba y abajo, 28 / 36 al costado; el ancho es 1080 en los tres formatos, así que no dependen del aspecto) | Límites por aspecto; dejar que la IA escriba | Regla del producto: lo que se lee lo escribe un humano o la plantilla |
| Montos en la línea extra | `montosNoRespaldados` contra el precio cargado y el detalle de la promo; cualquier otro monto, %, cuotas o USD se **bloquea** (400). Sin emojis (satori los baja de internet) ni teléfonos. El titular sigue sin dígitos | Solo advertir | Mismo criterio que los textos del redactor: el único precio es el que cargó la persona |
| Foto de inspiración | La misma tabla y el mismo camino de las fotos (`fotos.uso = 'inspiracion'`: compresión en el navegador, JPEG, bucket `fotos`, derechos obligatorios y registrados). Va a Gemini como SEGUNDA imagen, con la instrucción de usarla solo como referencia de estilo, luz, paleta y ambiente, sin copiar objetos, textos, logos ni personas | Bucket o tabla propios; subir directo a Storage | Cero infraestructura nueva; la regla #5 se mantiene (la sube el backend) y la subida va en un request aparte, así el body de cada pedido sigue ≤ 4,5 MB |
| Costo de la inspiración | `estimarImagenes({ conFoto, conReferencia })` suma una imagen de entrada más; el valor queda en la generación (`referencia_foto_id`) y `confirmar` lo recalcula (409 si no coincide). Se descarga ANTES de la compuerta | Ignorar la entrada | Regla #3: el tope es conservador y el "Confirmar US$ X" ya lo incluye ("Incluye la foto de inspiración") |
| Tanda | Los mismos campos en "Aplicar a las N": un PATCH por hija. `compartenEscena` compara foto, formato, **posición del texto** (no el estilo: degradado y panel comparten escena), fondo, descripción, posición de la moto e inspiración. Si una hija cambia alguno, deja de compartir (R17) | Un campo de tanda propio | Reusa todo: PATCH, revisión optimista, estimación única |
| Qué invalida qué | `linea_extra` y `posicion_moto` invalidan la placa; la descripción y la inspiración solo cambian la PRÓXIMA escena y no tocan la que ya hay (como el fondo hoy). La placa pasa a `placa-v2` y su hash incluye la zona | Descartar la escena al cambiarlos | Gastar de nuevo es decisión humana (regla #3); la pantalla avisa "conviene generar otra" |
| Aprobación | `aprobar_promocion` suma los cuatro campos al snapshot inmutable | — | Se audita qué se pidió |

**Reglas duras.** #1 y #2 no se tocan (no hay LLM de texto nuevo). #3: la escena sigue
saliendo SOLO por Ver precio → Confirmar US$ X; si falta o se borró cualquiera de las dos
fotos no se cobra ni se llama a Gemini (con tests de cero llamadas). #4: ningún token. #5: las
fotos y las columnas las escribe el backend con la clave secreta. Gemini se llama con
`store: false` y la clave en el header; los errores enmascaran el base64 de las dos fotos.

**Qué NO entra:** más de una foto de inspiración; que la IA dibuje el texto; moto en
cualquier posición libre (solo tres); logos.

**Nota 28-oct-2026 · Bug "Puerto Madero" (reporte de Federico en producción).** En una hija
de tanda escribió "foto de noche en puerto madero.", subió una inspiración y generó con
"Fondo de estudio" preseleccionado: salieron dos escenas de estudio gris. Causas confirmadas:
(1) la descripción, el titular y la línea extra tenían botones "Guardar" sueltos y "Ver
precio" estima con lo GUARDADO: lo escrito sin guardar no llegaba a la escena (en la tanda,
lo mismo sin "Aplicar"); (2) el prompt v2 mandaba primero la orden del preset ("fondo liso
gris claro") y después la descripción como "preferencia": aun guardada, ganaba el estudio y
la inspiración (solo "estilo, luz y ambiente") no podía imponerse. Descartado: la
inspiración SÍ viaja a Gemini como segunda imagen en los tres caminos (promoción suelta,
hija de tanda, escena compartida), con su costo en la estimación (test de punta a punta);
la hija usa sus propios campos, no los de la tanda. El costo real no discrimina: una imagen
de entrada son ~1.120 tokens ≈ US$ 0,0017, dentro de la variación normal.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Guardar lo escrito | Guardado automático (al dejar de escribir 0,8 s y al salir del campo) con "Sin guardar… / Guardando… / Guardado"; todos los PATCH del paso 4 van en fila con la revisión que devolvió el anterior (sin 409 propios; el 409 ajeno sigue con "Recargar"). "Ver precio" y "Ver la versión final" guardan antes lo pendiente y, si no se puede, no estiman. En la tanda, "Ver precio" aplica antes lo que no se aplicó | Bloquear con un mensaje; mantener los botones | Nada escrito se pierde sin que se vea |
| Preset vs descripción | Prompt `promocion-escena-v3`: el pedido de la persona va primero y "manda sobre el fondo base"; el preset queda como base subordinada. Fondo nuevo **"Usar solo mi descripción"** (`fondo = 'solo_descripcion'`, sin migración: la columna es texto ≤ 40): el preset no entra al prompt. Al escribir la PRIMERA descripción con el estudio por defecto, el fondo pasa solo a esa opción (y lo avisa). Sin texto ni inspiración, la estimación da 422. Las reglas de la moto siguen al final y prevalecen | Sacar el preset siempre que haya descripción | "Escenario urbano + de noche" sigue siendo útil |
| Trazabilidad | La estimación guarda `generaciones.parametros.escena` (fondo, descripción, inspiración, moto; jsonb existente, sin migración) y la devuelve; debajo de "Listo. Costo real" se ve "Se generó con: Fondo: … · Inspiración: sí/no · Moto: …", y antes de estimar "Se va a pedir con: …". El fondo elegido dice "Elegido" | Columna nueva | El prompt completo ya quedaba en `generaciones.prompt` |

---

## ADR-029 · Paridad de filtros: el mismo período, marca y plataforma en todas las pantallas
**26-oct-2026 · Pedido de Federico**

"Todo lo que está en Nueva promoción tiene que estar en el resto de las secciones, y
viceversa" (ej. el filtro de tiempo). Se unifican los controles y las reglas; no cambia
ninguna regla dura ni hay SQL nuevo.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Período | `parsearPeriodo` en `lib/datos/filtros.ts` (desde/hasta, ventana de 90 días, ordenado, en la URL) usado por /tablero, el paso 2, la comparación de la tanda y el endpoint de antecedentes | Un control propio por pantalla | Una sola regla: lo que se ve es lo que se analiza. El servidor revalida el body (entrada no confiable) |
| Período en el análisis | Entra a la entrada del LLM (`periodo`) y por lo tanto al hash del caché; las RPC `resumen_promocion*` ya recibían el rango | Fijar siempre 90 días | Otro período = otro análisis, sin cobrar dos veces el mismo |
| Mensajes en la promoción | `resumen_mensajes` (ADR-020) filtrado a las cuentas de la marca, como conteos; el prompt repite que son de la cuenta y no de una publicación (`promocion-antecedentes-v3`) | Atribuir mensajes a la promoción o al modelo | Meta no informa qué publicación originó cada mensaje (ADR-024). Regla #2: solo agregados |
| Filtros comunes | Componente `FiltrosComunes` (marcas + plataforma + período, extras como hijos) sobre `SeleccionMultiple`: chips aplican al tocar, fechas y campos con "Aplicar" | Duplicar el formulario | Mismo comportamiento y mismas etiquetas ("Marcas", "Plataforma", no "Cuentas") |
| URL de marcas | `marca` repetido / `marca=todas` en todas las pantallas; `marcasDeParams` también lee `comparar` | Romper los links de la tanda | Los links compartidos siguen andando; se escribe siempre `marca` |
| /contenido y lista de /promocionar | Marca + plataforma + estado en /contenido; marca + modelo en la lista; sin parámetros no se filtra nada | Filtrar en la base | Son pocas filas; se filtra en TS y se dice cuántas piezas se ocultan |
| Lector | Se ocultan los controles de acción (también "Analizar período", que daba 403) y la pantalla muestra UN `AvisoSoloVer` | Botones deshabilitados y avisos distintos por componente | El endpoint sigue siendo la autoridad; el lector no ve botones que fallan |
| Nombres | "Aprobar" (no "OK"), "Plataforma", "Usar esta imagen" / "Dejar de usar"; costo aproximado en "Analizar período" | — | Un verbo por acción en todo el producto |

**Qué NO entra:** período en el Estratega/Contenidista (trabajan sobre un análisis o plan ya
fijados), filtro de plataforma en Promocionar (la promoción es de la marca, no de una red),
cambiar el período de un análisis ya hecho (se ve el que se usó).

**Reglas duras.** #1 y #2 intactas: los mensajes entran como agregado SQL de conteos;
#3 el análisis sigue siendo un click humano con el costo en el botón; sin migración.

---

## ADR-028 · Multi-marca: filtros con varias marcas y una promoción para varias marcas (tanda)
**25-oct-2026 · Pedido de David (999 Motos), decidido por Federico**

Dos pedidos en uno. (1) Cargar una promoción UNA vez y sacar una pieza (placa + texto)
por concesionario. (2) Poder elegir varias marcas —y varias cuentas— en /tablero y el
Analista, en /campanas (Estratega) y en el paso 2 de Promocionar.

**Decisión.** Un componente único `SeleccionMultiple` (chips que son checkboxes nativos,
"Todas" tri-estado, nunca queda vacío) en dos modos: URL (`marca` repetido en un
formulario GET de `next/form`, con auto-envío y sin JS con "Aplicar") y controlado
(formularios). Las promociones para varias marcas son una **tanda**: un padre
(`tandas_promocion`) con N promociones hijas, una por marca. Ver `docs/03` y `docs/02`.

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Modelo de la promo | `tandas_promocion` padre + N `promociones` hijas (`tanda_id`) | Una promoción con N marcas | La hija es una promoción normal: reusa revisión optimista, editar, aprobar, reabrir, descartar, snapshot, placa y textos por fila, y el wizard. Con N marcas en una fila habría que volver arrays el copy, la placa y la aprobación y reescribir las cinco RPC |
| Escena | Compartida por defecto: UNA generación con `tanda_id`, un cobro | Una escena por marca | `promptEscena` no usa la marca: N escenas serían pagar N veces lo mismo. La marca va en la placa (`next/og`, gratis) |
| Lotes de IA | Fan-out desde el cliente a los endpoints de siempre (concurrencia 3) tras UN click que muestra el total | Un endpoint de lote en el servidor | Cero backend nuevo, sin riesgo de `maxDuration` (7 × ~40 s), error y reintento por tarjeta, y el caché por hash evita doble cobro. Regla #3: el click muestra el total |
| Crear la tanda | RPC `crear_tanda_promocion` (atómica) | Dos inserts REST | La tanda y las N hijas, o nada |
| SQL del tablero | Sin cambios de firma | Pasar la marca a las RPC | Ya devuelven toda la organización y se filtra en TS (7 marcas, ≤ 90 días) |
| Comparar en el paso 2 | RPC `resumen_promocion_comparado` que llama a `resumen_promocion` por marca × modelo | Reescribir `resumen_promocion` con arrays | Una ida y vuelta, reusa la función testeada, suma Postgres (regla #2) |
| URL | `marca` repetido y `marca=todas` | `marcas=A,B` | `?marca=X` viejo sigue andando y es lo que serializa un form GET |
| Cuentas | Instagram y Facebook como checkboxes (las dos = todas) | Un array nuevo | Se mapea al `PlataformaFiltro` existente |
| Cuentas sueltas (Zontes IG + Suzuki FB) | No: marcas × cuentas | Elegir por cuenta | 14 chips en el celular y es un caso raro |
| Comparativo vs. sumado | Siempre los dos con 2+ marcas | Un toggle | Mismo costo; el toggle duplicaría el caché |
| Publicidad por marca | Atribución por token en el NOMBRE de la campaña, con "compartidas" y "sin marca" aparte | Nada | Hay una sola cuenta publicitaria (R14); sin doble conteo |
| Analista | Entrada v3 (`porMarca` solo con 2+ marcas, `analista-v3`), el conjunto de marcas entra al hash | Una entrada por marca | Un solo análisis que compara y suma; mismo conjunto en cualquier orden = mismo caché |
| Estratega | Cada pieza del calendario lleva `marca` (o null = todas) (`estratega-v2`) | Un plan por marca | Un plan único con el reparto visible; los planes viejos se leen como null |

**Qué NO entra:** logos, publicar o pautar (fase 4), seleccionar cuentas sueltas, un
análisis del modelo de la tanda entera (solo por hija), una escena distinta por marca en
un solo "Confirmar" (se hace por hija con su propia compuerta).

**Reglas duras.** #1 la capa 2 sigue sin llamar a Meta; #2 al modelo solo le llegan
agregados (`porMarca`, `atribucion`, `comparacion` son números); #3 nada gasta solo: los
lotes de texto muestran el total (`~US$ 0,014 (7 × ~US$ 0,002)`) y la imagen sigue siendo
Ver precio → Confirmar US$ X, ahora con el aviso "1 imagen para N"; #4 ningún token; #5
ningún cliente escribe (la tanda se crea por una RPC solo de `service_role`).

---

## ADR-027 · Promoción paso a paso: una entrada única que termina en una placa aprobada
**25-oct-2026 · Pedido de David (999 Motos), decidido por Federico**

David no quiere saber qué agente hace qué: quiere decir "voy a promocionar esta moto
a este precio" y llegar a una imagen y un texto listos. Hasta acá había que saltar
entre /tablero, /contenido y /creativos.

**Decisión.** Una pantalla nueva, `/promocionar`, con seis pasos numerados: 1) qué
promocionás (marca, modelo, precio, promo, foto, formato), 2) cómo les fue (análisis
enfocado de 90 días de ESA marca), 3) tres textos con el precio respaldado, 4) la
imagen (escena de Gemini por la compuerta de siempre + texto compuesto), 5) aprobar
y 6) listo para bajar. Las pantallas de cada agente siguen existiendo bajo
"Herramientas avanzadas". **Termina en "aprobada": publicar en Meta es la fase 4.**
Solo imagen (no video).

| Tema | Elegido | Descartado | Por qué |
|---|---|---|---|
| Entidad | `promociones` (borrador mutable con `revision` optimista) + `aprobaciones_promocion` (snapshot inmutable por aprobación) + `textos_promocion` (cada llamada del redactor) | Versionar la promoción entera en cada cambio | Un wizard cambia campos sueltos veinte veces; versionar cada tecla llena la tabla. Lo que se audita (qué se aprobó, qué escribió la IA) queda inmutable, como en ADR-024 |
| Paso actual | Derivado en código (`pasoActual`) | Columna `paso` | Sin estados inconsistentes (un "4" sin escena) |
| Texto de la placa | Plantilla propia con `next/og` (satori), el MISMO componente en el navegador (vista previa) y en el servidor (PNG) | Que la IA dibuje el texto; canvas en el navegador | El precio sale del dato cargado, jamás de un modelo; el canvas rompería la regla #5 |
| Análisis | Tabla `analisis` con tipo `promocion` | Tabla nueva | Edición, caché e historial gratis; `/tablero` filtra `tipo = rendimiento` |
| Agregados | RPC `resumen_promocion` que suma en Postgres | Filtrar en TS | Regla #2 literal. El modelo se normaliza (`strpos` + `regexp_replace`), sin comodines |
| Campañas | Solo las que mencionan la marca (token) o el modelo en el NOMBRE | Todas | Hay una sola cuenta publicitaria para las 7 marcas: sin el nombre no hay atribución (R14) |
| Costo pasos 2 y 3 | Un click con el precio aproximado en el botón | Compuerta estimar → confirmar | Centavos, coherente con el Analista y el Contenidista |
| Escena | Rama `promocion` en `leerOrigen`: `generaciones.promocion_id`, `edicion = 'promocion'`; `confirmar.ts` sin cambios | Endpoint propio | Reusa compuerta, tope, costo real y galería |
| Servir el PNG | Bucket `creativos` + URL firmada | Devolverlo en la respuesta | Un PNG 1080×1920 puede pasar los 4,5 MB de Vercel |
| Fuentes | Anton (precio y modelo) e Inter SemiBold (resto), OFL, commiteadas en `assets/fuentes` | Geist | Hace falta un condensado pesado para el precio |
| Aprobar | director u operador; se registra quién y cuándo | Solo director | Coherente con planes y piezas |
| Emojis | Prohibidos en modelo, detalle, titular y lugar | twemoji | satori los baja de un CDN en runtime |

**Reglas que se cumplen.** #1 la capa de análisis lee de Postgres, nunca de Meta; #2 al
modelo solo le llegan agregados de SQL (sin ids ni permalinks); #3 la escena pasa por
estimar → Confirmar US$ X → ejecutar, y los pasos de texto muestran su precio en el
botón; los rechazos (401/403/404/409/422/503) no llaman a ningún modelo; #4 ningún
token en una tabla; #5 solo el backend escribe en la base y en Storage.

**Qué no cambia.** `/creativos`, `/contenido`, `/tablero` y `/campanas` siguen igual
(solo cambió la navegación y `/tablero` no muestra los análisis de promociones).

**Desvíos y supuestos.**
- Inter en `google/fonts` es una fuente variable y satori no elige el peso de una
  variable: se usó el OTF estático `Inter-SemiBold` del repositorio oficial
  (`rsms/inter`, v3.19, OFL).
- `PATCH /api/promociones/[id]` acepta también `modelo` y `marcaId` (para volver al paso 1).
- **Verificados en este entorno:** satori corre bajo vitest; `<img>` con
  `objectFit: 'cover'` recorta sin deformar; el glob de `outputFileTracingIncludes`
  es `'/api/promociones/**'` (picomatch: `*` no cruza `/`).
- **A verificar en producción (docs/08 §19):** que las fuentes viajen en el deploy;
  que el PNG de 1080×1920 con foto real pase de 5 MB o no y se suba sin problema;
  que `?download=` en la URL firmada baje el archivo con nombre; que Storage
  responda "ya existe" como 409 (o 400 con "already exists": el código acepta los
  dos); que Gemini respete la zona libre (la banda opaca lo cubre si no).

**Rollback.** La migración es aditiva (tablas nuevas y una columna nullable en
`generaciones`). La bajada está comentada al final de
`supabase/migrations/20261029120000_promociones.sql`.

---

## ADR-026 · /creativos es un solo flujo guiado: partir de foto o de texto, qué querés, precio y confirmar
**23-oct-2026 · Decidido por Federico**

Federico probó `/creativos` y no entendió qué se podía hacer: arriba se creaba una
imagen desde una pieza, en el medio había un simulador de costos y abajo "Tus fotos"
tenía otro menú con su propio Estimar. Dos formularios casi iguales apilados.

**Decisión (solo frontend).** Una tarjeta "Crear imagen" con tres pasos numerados:
1) ¿de dónde partís? (foto real, recomendada, o texto aprobado), 2) ¿qué querés?
(edición y formato en la foto; motor y variantes en ambos), 3) precio y
confirmación. Una sola galería "Imágenes generadas" con insignia de origen y
filtro. El simulador de costos pasó a un `<details>` colapsado al final. La barra
de gasto del mes y la frase "Nada se cobra hasta que apretás Confirmar" van
siempre arriba.

**Qué no cambia.** La compuerta es la misma (regla #3): `usarCompuerta`, los mismos
endpoints y la misma estimación del servidor. "Estimar" pasó a llamarse "Ver precio".
Los códigos 402, 409 y 410 se dicen en castellano. "Elegir para la pieza" sigue solo
en las de texto: una foto no es una pieza, y en las de foto una leyenda explica que
usarla en una publicación llega en la próxima etapa. Se fusionaron `productor.tsx`,
`fotos.tsx` y `menu-foto.tsx` en `crear-imagen.tsx`; `galeria.tsx` y `subir-foto.tsx`
se reusan.

**A validar:** que alguien que no conoce el sistema llegue a una imagen confirmada
sin ayuda (docs/08, sección 18).

---

## ADR-025 · La ingesta orgánica corre con concurrencia acotada (4 cuentas a la vez)
**23-oct-2026 · Decidido por Federico**

`pnpm sincronizar-organico` tardó **236 s** (212 s en la medición con timing) para
14 cuentas contra un `maxDuration` de 300 s. El cron orgánico y, sobre todo,
`/api/actualizar` (publicidad + orgánico en la misma función) estaban a un día
lento de Meta del timeout. El CPU de usuario fue 2 s: todo era espera de red,
llamadas en serie.

**Dónde se iba el tiempo** (medición del 23-oct, suma de latencias por tipo de llamada):

| Llamada | Cantidad | Tiempo |
|---|---|---|
| `{page}/conversations?platform=instagram` | 17 | **95 s** (~5,6 s c/u) |
| `{page}/posts` con insights anidados + sin ellos | 26 | 53 s |
| Supabase (upserts, serie) | 58 | 31 s |
| `{page}/conversations?platform=messenger` | 9 | 8,5 s |
| `{ig}/media` con y sin insights | 14 | 16 s |
| `{page}/insights` (conversaciones nuevas) | 8 | 4,5 s |
| `me/accounts` | 1 | 1,8 s |

No había recuperación uno por uno (0 recuperadas, 1 sin métricas). Lo caro son las
conversaciones de Instagram (la paginación de a 100 hasta salir de la ventana) y
que 14 cuentas y 7 páginas se procesaban una después de la otra.

**Decisión:** un limitador propio (`lib/ingesta/concurrencia.ts`, `enParalelo`,
sin dependencias) y `CONCURRENCIA_ORGANICA = 4`:

- Las **cuentas** (posts/media + upserts) corren de a 4.
- Después, los **mensajes** de las **páginas** corren de a 4.
- Cada cuenta sigue usando su propio page token. Los límites de Meta se cuentan
  por página/app (BUC) y 4 llamadas en vuelo quedan lejos de la cuota; el
  reintento con backoff del ADR-010 sigue igual.
- Una cuenta que falla queda como dato en su lugar del resultado (mismo orden que
  antes): estado `parcial`, ADR-019. No tumba a las que corren a la par.
- `Dependencias.concurrencia` (opcional) permite bajar a 1 (serie) sin tocar código.

**Resultado medido:** `pnpm sincronizar-organico` pasó de **236 s a 65 s**, estado
`ok`, mismas 874 filas. Publicidad (una cuenta, serie) tarda **69 s**, así que
`/api/actualizar` ronda los **135 s** de 300.

**Alternativas descartadas:**
- *Cron propio para mensajes/métricas de cuenta (`/api/sync-mensajes`)*: con 65 s
  el orgánico completo y 135 s el botón hay más del 50 % de margen. Separarlo suma
  una ruta, un cron, un tipo de sincronización y un estado más para el tablero sin
  resolver nada hoy. **Se reabre si** `/api/actualizar` supera ~200 s o si crece el
  número de páginas (con 4 en paralelo, cada 4 páginas más suman ~30 s).
- *Paralelizar publicidad con orgánico*: comparten la cuota de la Graph API
  (ADR-010); sumaría presión sin necesidad.
- *Subir el límite a 8 o más*: la ganancia se achata (el cuello pasa a ser la
  página más lenta, Instagram conversations) y se acerca al límite por página.
- *Librería (`p-limit`)*: son 15 líneas; no vale una dependencia.

**Consecuencias:** el script de consola ahora imprime también `errorMensajes` por
cuenta (antes un `parcial` no decía por qué). Sin variables de entorno ni crons
nuevos; no hay migraciones. Pasos de prueba en `docs/08` sección 17.

---

## ADR-024 · El Analista recibe los mensajes recibidos y sus análisis se pueden editar
**23-oct-2026 · Decidido por Federico**

Cierra dos pendientes del backlog de la fase 1 y 2 (`analista-mensajes-y-edicion`).

**Mensajes en el payload.** `armarEntrada` suma `mensajes`: para la marca y la
plataforma filtradas, las conversaciones activas, las nuevas y los mensajes de
Facebook (Messenger) e Instagram, leídos con `resumen_mensajes` (ADR-020), es decir,
**un agregado de SQL**, nunca filas (regla #2). Donde Meta no informa el dato
(Instagram no da `message_count` ni conversaciones nuevas) viaja `null`. No viajan ids
de cuenta. La entrada lleva una `nota` y el prompt una regla nueva: Meta **no informa
qué publicación originó cada mensaje**, así que el modelo no puede atribuir mensajes a
un post, formato o campaña. Si falla la lectura de mensajes, falla el análisis (500)
en vez de guardar en el caché un análisis sin ellos.

**Versión de prompt.** El payload nuevo cambia el hash y el texto de las
instrucciones cambia: `VERSION_PROMPT` pasa de `analista-v1` a `analista-v2` (el test
que congela el sha del prompt se actualizó). Consecuencia: los análisis cacheados con
v1 ya no coinciden; el primer pedido de cada filtro se vuelve a pagar (centésimas de
centavo) y los viejos siguen en el historial.

**Editar análisis anteriores.** Mismo patrón que el Estratega (ADR-018) y el
Contenidista (ADR-021), con una diferencia: las ediciones viven en una **tabla
aparte**, `ediciones_analisis` (versión 2, 3, ...). El original que escribió el modelo
queda intacto en `analisis` (v1), y `analisis` conserva su `unique (organizacion_id,
hash_entrada)`, que es el caché. Se descartó insertar la edición como fila de
`analisis`: chocaría con esa unicidad o obligaría a inventar un hash. La versión
vigente es la última edición. `editar_analisis` (plpgsql, `for update`) exige que la
versión que la persona veía sea la última, si no PT409 (HTTP 409); inexistente es
PT404; texto vacío o de más de 8000 caracteres, 22023. Solo `service_role` la ejecuta.
`PATCH /api/analisis/[id]` (`{ contenido, version }`): sin sesión 401, lector 403,
director y operador editan. **No llama a OpenAI ni a Meta y no cuesta.** Un pedido que
cae en el caché de un análisis editado devuelve la versión vigente. En `/tablero`, cada
análisis anterior tiene "Editar" (solo director y operador), muestra "vN · editado" con
la fecha, el original del modelo y la lista de versiones.

**Supuestos a verificar en producción:** que `editar_analisis` responda 200 vía
PostgREST con el tipo compuesto de retorno (igual que `editar_pieza`), y que el
prompt v2 no atribuya mensajes a publicaciones.

---

## ADR-023 · El Productor edita fotos reales: subida comprimida en el navegador, derechos versionados y bucket propio
**22-oct-2026 · Decidido por Federico**

Segundo cambio de la fase 3 (`productor-foto`). Se sube una foto real de una moto
y el Productor ofrece un **menú fijo** de ediciones con su precio: fondo de
estudio, escenario urbano, ruta abierta, espacio para texto y solo adaptar el
formato. Pasa por la **misma compuerta** del ADR-022: estimar, mostrar, click,
ejecutar. `confirmar_generacion` y `gasto_generaciones_mes` no cambian.

**Subida: el navegador comprime, el servidor revalida.** El navegador decodifica
con `createImageBitmap(..., {imageOrientation:'from-image'})` (aplica la
orientación EXIF), achica a 2048 px y re-encodea a JPEG con calidades decrecientes
hasta bajar de 3 MB. El re-encode **elimina el EXIF y el GPS**. Va por
`POST /api/fotos` (multipart, `maxDuration 30`). El servidor revisa
`content-length` (<= 4,2 MB) **antes de parsear**, la declaración de derechos, el
tamaño (<= 4.000.000 B), el magic JPEG y las medidas (lado mayor <= 2048, menor >=
512). Solo JPEG. Se descartó la **signed upload URL** (upload directo a Storage):
rompería la regla #5 (ningún cliente escribe en Storage) y la salida es 1K, así que
una resolución completa no aporta. Vercel corta a 4,5 MB (`FUNCTION_PAYLOAD_TOO_LARGE`)
y con `proxy.ts` Next trunca en silencio, por eso se valida lo que llega.

**Derechos obligatorios y versionados.** Sin el checkbox no hay botón, y por curl
el servidor responde 422 **sin tocar Storage**. Cada foto guarda quién aceptó
(`derechos_por`), cuándo (`derechos_en`) y con qué texto (`derechos_version`,
hoy `derechos-v1`). Cambiar el texto obliga a subir la versión.

**Bucket `fotos`, propio, privado y sin policies.** Los originales del cliente
tienen otra vida (borrado, derechos) que los derivados de IA (`creativos`). La
tabla `fotos` tiene RLS de solo lectura por pertenencia. El borrado es **suave**:
se marca `borrada_en`, se borra el objeto y recién después `ruta` queda null; si el
objeto no se puede borrar, la ruta se conserva y la respuesta trae `pendiente:true`.
Las generaciones y los creativos derivados se **conservan** (`on delete restrict`),
porque son la auditoría de derechos y de costo. Retención: hasta que alguien borre
la foto a mano; no hay vencimiento automático.

**La foto es independiente de las piezas.** El formato lo elige el menú; no obliga
a pasar por `/contenido`. Una generación nace de una pieza **o** de una foto
(`generaciones_un_origen`) y un creativo tiene exactamente un origen
(`creativos_un_origen`). Los creativos de una foto **no son elegibles**: la
"elegida" sirve para publicar una pieza (fase 4) y una foto no es una pieza.
`elegir_creativo` responde PT422 (mismo tipo de retorno: `create or replace`) y un
check lo respalda.

**La entrada se presupuesta.** La foto que se manda suma tokens de entrada, y el
tope es conservador a propósito: `tokensImagenEntrada` = **560** en Gemini 3 Pro
Image (oficial: "560 tokens or $0.0011 per image") y **1120** en Nano Banana 2.1
(**supuesto**: el máximo de `media_resolution` por defecto, no está publicado). Tope
por imagen con foto: NB2.1 US$ 0,04503 y Pro US$ 0,18612 (docs/05). El costo real
sigue saliendo de `usage.total_input_tokens`, que ya incluye la imagen.

**Confirmar descarga antes de la compuerta.** Para una foto, `confirmar` lee la fila
(404/410), descarga los bytes de Storage y recalcula el precio con foto (409 si
cambió) **antes** de la RPC. Si Storage falla, responde 500 sin confirmar: no queda
ninguna fila contando en el tope y no se llamó a Gemini. Si la RPC rechaza
(402/409/410), tampoco hay requests a Gemini.

**Sin análisis de visión previo.** Un modelo describiendo la foto gastaría antes del
click (regla #3). El menú es fijo y el prompt (`productor-foto-v1`) manda conservar
la moto (forma, proporciones, color, logos y emblemas, calcos, ruedas, ópticas) y no
agregar texto, precios, logos nuevos, personas ni marcas de agua. No dice "sin
logos": los de la moto real se conservan.

**Riesgos abiertos (supuestos a verificar en `docs/08` sección 15):** (S1) los
tokens de entrada de NB2.1 por imagen no están publicados; se presupuestan 1120 y se
comparan con `usage`. (S2) Que `aspect_ratio` mande sobre el aspecto de la foto de
entrada (outpainting) en una historia 9:16 desde una foto horizontal. (S3) Que el GET
`/object/authenticated` de Storage funcione con la clave `sb_secret_` (igual que la
subida, no se probó en producción). (S4) La forma del bloqueo de seguridad sigue sin
estar documentada (ADR-022) y con fotos de personas puede pasar más seguido. (S5) Que
Gemini **altere la moto**: lo mitigan el prompt, el aviso en pantalla y la revisión
humana; Pro Image es la opción de mayor fidelidad. (S6) HEIC: Safari lo decodifica y
Chrome no; el mensaje pide exportar a JPEG. (S7) Memoria: 4 pedidos en paralelo con
un base64 de hasta ~4 MB son ~16 MB, aceptable.

**Rollback:** borrar `PRESUPUESTO_MENSUAL_USD` apaga el gasto. La migración
`20261027120000_productor_foto.sql` es aditiva y trae la bajada comentada. No agrega
variables de entorno.

---

## ADR-022 · El Productor: imágenes con Gemini, y la compuerta de costo vive en el servidor
**21-oct-2026 · Decidido por Federico**

Abre la fase 3. De una pieza **aprobada** (formato imagen, carrusel o historia)
genera de 1 a 4 imágenes con la Gemini API. Es el primer agente que **gasta
dólares**, así que la regla #3 se cumple en el **servidor**, no solo en la
pantalla. No hace video ni edición de fotos (cambios aparte) ni publica (fase 4).

**Dos pasos, dos endpoints.** (1) `POST /api/generaciones` `{piezaId, motor,
cantidad}`: el servidor calcula la estimación y la guarda como fila `estimada`
que **vence a los 15 minutos**; no llama a Google. (2) `POST
/api/generaciones/[id]/confirmar`: recalcula el precio, ejecuta la RPC
`confirmar_generacion` y **recién entonces** hace las requests. El cliente nunca
manda un precio (cualquier campo de costo en el body se ignora) y nunca recibe
base64.

**La compuerta es una función atómica de Postgres.** `confirmar_generacion` pasa
de `estimada` a `confirmada` y controla, en este orden: que exista (404), que siga
`estimada` (**409**, el segundo click), que no haya vencido (**410**) y que
gastado del mes + estimado no supere el tope (**402**). Se serializa con
`for update` sobre la fila de la organización (el idiom del repo), así dos
confirmaciones simultáneas no pueden pasarse del tope. Solo `service_role` la
ejecuta. Sin ese `OK` no hay ninguna request a Gemini: lo vigilan los tests.

**Tope mensual obligatorio.** `PRESUPUESTO_MENSUAL_USD` ausente, no numérica o
`<= 0` apaga el Productor (503, cero llamadas). El gasto es el del mes calendario
de Buenos Aires: costo real de lo ya generado y, para lo que sigue en vuelo, el
estimado. Una generación que murió a mitad queda `corriendo` y sigue contando por
su estimado (conservador); la pantalla la marca "interrumpida" pasados 10
minutos.

**Costo real por `usage`, siempre un número.** La respuesta de Google no informa
el costo; informa tokens. El real se calcula como entrada + salida de imagen +
(texto + pensamiento), cada uno a su precio oficial (docs/05). Si falta `usage`
se registra la tarifa fija por imagen exitosa; una respuesta sin imagen pero con
`usage` se cobra igual (Google la cobró); un error de red sin respuesta cuenta 0
y un **timeout** (que puede haberse cobrado) se registra al tope por imagen. El
estimado que se muestra y se compara con el tope es un **tope**: lista +
presupuesto de entrada y de pensamiento.

**Interactions API, `store:false`.** `POST /v1beta/interactions` con la clave en el
header `x-goog-api-key` (nunca en la URL ni en el body), `image_size: "1K"` (con
K mayúscula; `1k` se rechaza), `aspect_ratio` según el formato (historia 9:16;
imagen y carrusel 4:5 en Instagram y 1:1 en Facebook) y salida JPEG, que es lo
que exigirá Instagram en la fase 4. Con `store` en true Google retiene el brief
55 días; `store:false` lo evita (y obliga a la ejecución síncrona, no en
background). Una request por imagen, en paralelo, máximo 4, timeout de 120 s cada
una, `maxDuration = 300`. En Nano Banana 2.1 se pide `thinking_level: minimal`.

**Motores y precios: una sola fuente.** `lib/productor/precios.ts` (con URL y
fecha de verificación) manda; `lib/creativos/motores.ts` y el simulador de la home
derivan de ahí. Un motor sin precio es un error **antes** de cualquier llamada.
Imagen 4 está apagado y Veo 3.1 se apaga el 22-oct-2026: salen del catálogo. El
video queda como "referencial, no disponible". **Cierra R5 para imagen.**

**Storage privado + URLs firmadas.** Las imágenes van al bucket privado
`creativos` (`organizacion_id/generacion_id/orden.jpg`), sin ninguna policy: solo
el servidor (clave secreta) lee y escribe. El cliente recibe URLs firmadas de 1
hora, que **no se guardan** en ninguna tabla. Una fila de `creativos` por imagen
(ruta, aspecto, costo, tokens, error). Los límites (10 MB; jpeg, png o webp) se
validan en el código, no en el bucket.

**Una "elegida" por raíz de pieza.** El índice parcial único va sobre
`pieza_raiz_id`, no sobre la versión: si se reaprueba una versión de la pieza, la
imagen no se pierde. `elegir_creativo` apaga la anterior antes de marcar la nueva.

**El prompt** sale de `briefVisual` + marca + formato + cinco reglas fijas: sin
texto en la imagen, sin logos ni marcas, sin patentes legibles, sin personas
reconocibles, sin marcas de agua. El hook y el copy no entran. Se guarda en
`generaciones.prompt` (versión `productor-v1`); nunca lleva la clave.

**Riesgos abiertos:** (1) La forma de un bloqueo de seguridad de Gemini **no está
documentada**: el parseo es defensivo (sin bloque de imagen = error, con el costo
por `usage`) y hay que mirarlo en la prueba de `docs/08` sección 14. (2) Se asume
que `total_thought_tokens` no está incluido en `total_output_tokens`; si lo
estuviera, se sobrecobra un poco (lado conservador). (3) La subida a Storage con la
clave `sb_secret_` como `Bearer` es lo que hace supabase-js, pero **no se probó en
producción**. (4) **Una IA puede inventar detalles de la moto** (logos, piezas,
patentes): lo cubren las reglas del prompt, el aviso en pantalla y la revisión
humana; para fotos reales ver el ADR-023.

**Rollback:** borrar `PRESUPUESTO_MENSUAL_USD` apaga el gasto al instante. La
migración es aditiva e incluye el SQL de bajada comentado.

---

## ADR-021 · El Contenidista: piezas de texto por semana, versionadas, con montos respaldados por el plan
**21-oct-2026 · Decidido por Federico**

Cierra la fase 2. Toma un plan **aprobado** y escribe, por semana, las piezas en
texto (hook, copy, hashtags, CTA, guion, brief visual y texto alternativo). Cada
pieza tiene **OK**, **Editar** y **Descartar**, con versiones. No genera imágenes
ni videos (fase 3) ni publica nada (fase 4).

**Qué recibe el modelo (regla #2):** el texto de la versión aprobada del plan
(objetivo, mensaje central, público, marcas y cuentas de Instagram, **sin
presupuesto**), la fila de **una** semana y las notas opcionales (hasta 1000
caracteres). Nunca filas, agregados, ids, permalinks ni claves; un test lo vigila.

**Una llamada por semana, tope de 12 piezas.** Un plan entero no entra en
6000 tokens ni en 90 s; por pieza repetiría la entrada y obligaría a un click por
pieza. Si la semana pide más de 12, responde 422 "Editá el plan". La salida usa
8000 tokens como máximo.

**Tandas cacheadas por hash.** El hash incluye el id exacto del plan (su versión),
la semana, las notas, la versión del prompt (`contenidista-v1`) y el modelo. El
mismo pedido sale de la base sin cobrar; **regenerar es cambiar las notas**. Por
eso no hay botón "regenerar" ni una restricción de unicidad por plan y semana:
varias tandas de la misma semana conviven y la pantalla muestra la última.

**Piezas versionadas, mismas reglas que `planes`.** `tandas_contenido` (lo que
escribió el agente en una llamada) y `piezas` (cada fila es una versión de una
pieza: `raiz_id`, `padre_id`, `version`, `origen`, `estado`). Las transiciones van
por funciones plpgsql con `for update` y `PT409` (copiadas del SQL de `planes`,
que ya corrió en producción): `guardar_tanda` (atómica: la tanda y todas sus
piezas, o nada; si fallaran las piezas, el hash cachearía una tanda vacía),
`editar_pieza`, `aprobar_pieza` y `descartar_pieza`. Solo `service_role` las
ejecuta. **No se hizo un helper SQL genérico** para las tres de transición: el
tipo de retorno cambia (`planes`/`piezas`), el SQL dinámico pierde el chequeo de
compilación y habría que tocar una migración que ya funciona. Son ~40 líneas por
copia, vigiladas por tests de texto.

**Montos que el modelo no puede inventar.** El prompt exige que precios, cuotas,
tasas, descuentos y stock salgan del plan o de las notas; si no, `[precio]`.
Como el modelo igual puede inventar uno, el endpoint **reemplaza** por `[precio]`
(de forma determinista, por cifra normalizada) todo monto que no figure en lo que
el modelo recibió **antes** de validar: no se tira una llamada ya pagada por un
número. La pantalla marca "precio a completar" y la persona lo escribe. Las
**ediciones humanas están exentas** del control de montos (la persona es la fuente
de lo que escribe) pero siguen sujetas a los límites de Meta. Cualquier **otra**
pieza inválida rechaza la tanda entera (502) y no se persiste nada; el costo
gastado queda en el log, nunca el texto del modelo.

**Límites de Meta que valida el código** (`lib/contenidista/limites.ts`): copy 2200
(Instagram, **verificado**; el de Facebook se **asume** igual), 30 hashtags
(contando los del copy), 20 menciones, texto alternativo 1000. Las menciones solo
pueden ser cuentas de las marcas (evita etiquetar cuentas reales inventadas). La
historia no lleva copy ni hashtags. Sin emails ni teléfonos; WhatsApp solo si
aparece en el plan o las notas.

**"Plan desactualizado" es derivado, no un campo.** Se muestra cuando el plan de la
tanda ya no es el aprobado (se aprobó una versión nueva). No hay trigger ni
escrituras extra. Las piezas no se invalidan: la persona decide.

**Ancla de fechas:** la semana N va de `ventana.desde + (N-1)·7` días a 6 días
después (o el fin de la ventana). El plan aprobado es la única entrada.

**Costo:** ~US$ 0,002 por semana con `gpt-6-luna` (tope ~US$ 0,004 con 8000
tokens de salida). Editar, aprobar y descartar cuestan US$ 0.

**Riesgos abiertos:** (1) `guardar_tanda` usa `jsonb_array_elements ... with
ordinality` y **nunca corrió en un Postgres real**: se prueba con `docs/08`
sección 13. (2) El límite de 2200 de Facebook no está verificado. (3) El reemplazo
por `[precio]` puede dejar frases torpes ("en [precio]"): la persona las edita;
es mejor que publicar un precio falso.

---

## ADR-020 · Mensajes recibidos: se cuentan por cuenta y día, nunca se lee ni se guarda el contenido
**21-oct-2026 · Decidido por Federico**

Julián pidió ver los mensajes recibidos como conversión en el orgánico. Sondeo de
solo lectura el 20-oct con el page token de Zontes (ver `docs/04`).

**Qué se mide** (tabla `metricas_cuenta`, una fila por cuenta y día argentino):

- `conversaciones_activas`: conversaciones **cuya última actividad cayó ese día**
  (`updated_time` de `GET /{page}/conversations`). Cada conversación cuenta en un
  solo día, el de su último movimiento; sumar un período ≈ conversaciones con
  actividad en el período. No es "conversaciones iniciadas".
- `mensajes`: suma de `message_count` de esas conversaciones. **Solo Messenger.**
- `conversaciones_nuevas`: insight de página `page_messages_new_conversations_unique`
  (period=day). **Solo Messenger.** El día es el de `end_time` menos un día; Meta
  corta los días en hora del Pacífico, así que hay un corrimiento de horas respecto
  del día argentino (aproximación documentada).
- Se reescriben los 90 días en cada corrida (determinista); los días sin actividad
  quedan en 0.

**Qué es imposible, y por qué:**

- **Atribuir un mensaje a una publicación.** Meta no expone qué post o anuncio
  originó una conversación de orgánico. Por eso el dato es de la **cuenta** y se
  muestra por período, junto a las publicaciones, nunca "dentro" de una.
- **Mensajes de Instagram:** `message_count` viene en 0/ausente y no hay métrica
  de conversaciones nuevas. Instagram solo tiene "activas"; `mensajes` y `nuevas`
  quedan en `null` ("Meta no lo informa"), no en 0.
- `page_messages_total_messaging_connections` devuelve vacío: no se usa.

**Regla de privacidad (dura):** se guardan **solo conteos**. Nunca se persiste ni
se loguea contenido de mensajes, nombres o ids de participantes, ids de
conversación ni snippets. Se piden únicamente los campos `updated_time,message_count`
y la lectura descarta cualquier otro campo que Meta devuelva (el id de la
conversación llega igual); el `crudo` de la tabla contiene solo los conteos
agregados y el valor del insight de página. Hay un test que falla si un id de
conversación, un participante o un snippet aparece en una escritura, en el
resultado o en la consola.

**Cómo falla:** el paso corre por página, después de los posts. Si falla (permiso,
cuota, tope de páginas), los posts de la cuenta ya están guardados y la corrida
queda `parcial` con el detalle (`<página>: mensajes: <plataforma>: <error>`). Cada
lectura es independiente: si falla solo Instagram, Messenger se guarda igual; si
falla el insight de nuevas, `conversaciones_nuevas` no se pisa. Tope de 50 páginas
de conversaciones por plataforma: si no llega al inicio de la ventana, falla en vez
de guardar un conteo truncado.

**No incluido:** el Analista **no** recibe estos números en este cambio (cambiaría
el hash de su caché, ADR-017). Queda como seguimiento: agregarlos al payload agregado.

**Costo:** cero (sin IA). Cuota de Meta: 2 a 3 llamadas más por página y por corrida,
más una por cada 100 conversaciones.

---

## ADR-019 · El botón "Actualizar estadísticas" dispara la sincronización en el servidor, con límite de 15 minutos
**23-oct-2026 · Decidido por Federico**

Julián pidió poder actualizar las estadísticas sin esperar al cron de las 9:00,
sin gastar de más la cuota de la Graph API (ADR-010).

**Cómo funciona:** el tablero tiene el botón *Actualizar estadísticas* (solo
director y operador). Hace `POST /api/actualizar`, que exige sesión (no es una
ruta pública) y corre en el servidor, en serie, las **mismas** funciones que los
crons: `sincronizarPublicidad` y después `sincronizarOrganico`, con el token de
Vault. Devuelve el estado, las filas y un resumen por tipo; nunca un token.

**Decisiones:**

- **Respeta la regla #5.** El navegador no escribe en la base: solo pide. La
  escritura la hace el backend con la clave secreta, igual que el cron.
- **Límite sin tabla nueva**, leyendo `sincronizaciones`:
  - hay una corrida `corriendo` de menos de 10 min → **409** "Ya hay una
    actualización en curso";
  - la última corrida (de publicidad u orgánico, del cron o del botón) arrancó
    hace menos de 15 min → **429** "Probá de nuevo en N minutos" + `Retry-After`.
  - Una `corriendo` de más de 10 min se da por muerta (la función se cortó sin
    cerrarla): no bloquea para siempre. Las constantes viven en `lib/ingesta/actualizar.ts`.
- **Estado `parcial`** (migración `20261023120000_sync_parcial.sql`): si algunas
  cuentas cargaron y otras no, la corrida queda `parcial` (con el error saneado
  de las que fallaron) en vez de `error`. `error` queda para cuando no cargó
  ninguna o falló algo global. El cron responde 200 en `parcial`, 502 en `error`.
- **Carrera residual:** dos pedidos en el mismo instante pueden pasar el chequeo
  antes de que alguno inserte su fila `corriendo`. Es una ventana de milisegundos
  para un solo cliente; si molestara, se cierra con un RPC que chequee e inserte
  en una sola transacción.
- **Costo:** cero. No hay IA ni dólares; la única "plata" es cuota de Meta.

**Alternativas descartadas:** un cron más frecuente (gasta cuota todo el día aunque
nadie mire) y escribir desde el navegador con la clave publicable (viola la regla #5).

---

## ADR-018 · El Estratega: plan de campaña versionado, aprobable y solo texto
**22-oct-2026 · Decidido por Federico**

Abre la fase 2. Julián pidió el plan de campaña como **propuesta con OK / Editar**
y poder **editar instancias anteriores**. El Estratega lee un análisis ya guardado
más un brief y devuelve un plan estructurado que una persona aprueba o corrige.
El Contenidista (próximo cambio) lo va a consumir por id.

**Decisión:**

- **Entrada = texto + brief, nunca filas ni agregados** (regla #2, y la capa 2 no
  sale a Meta). Al modelo le llegan el texto del análisis elegido (de los últimos
  5) y el brief (objetivo, marcas, producto, tope de presupuesto en ARS, ventana,
  notas que corrigen al análisis). Sin ids. Lo demuestra un test sobre el body real.
- **Salida estructurada:** structured outputs `json_schema` con `strict: true` y un
  validador propio (`validarPlan`), el mismo para el LLM y para las ediciones
  humanas. No se confía en strict: rangos, suma de canales = 100, ventana dentro
  del brief y semanas del calendario se controlan en el código. Si OpenAI rechaza
  el schema con un 400 reconocible, se reintenta **una vez** con `json_object` y
  el schema pegado en las instrucciones; el formato vive aislado en
  `lib/estratega/esquema.ts` (`FORMATO_ESTRATEGA`).
- **Versiones inmutables:** editar inserta una fila nueva (`raiz_id`, `padre_id`,
  `version + 1`, `origen = edicion`, costo US$ 0). Estados: `borrador`,
  `aprobado`, `descartado`, `reemplazado`. Un aprobado sigue vigente hasta que se
  aprueba el nuevo; nunca hay más de un aprobado por raíz (índice único parcial).
- **Transiciones en Postgres:** `editar_plan`, `aprobar_plan` y `descartar_plan`
  (plpgsql, `for update` sobre la raíz, `set search_path = ''`). PostgREST no
  ofrece transacciones de varias sentencias y sin esto habría carreras ("aprobar
  dos veces", "editar una versión vieja"). Una versión que ya no es la vigente
  responde `errcode 'PT409'`, que PostgREST traduce a HTTP 409. Solo `service_role`
  puede ejecutarlas (`revoke` a `public`, `anon` y `authenticated`).
- **Caché por hash** (organización + análisis + brief + `VERSION_PROMPT` + modelo)
  solo para los planes del agente: mismo pedido = mismo plan, sin cobrar. Un hit
  sobre un plan descartado devuelve el descartado; para uno nuevo se cambian las
  notas del brief.
- **Todo es propuesta:** el presupuesto (ARS, nivel campaña / conjunto / a definir
  — pregunta abierta de Julián), la ventana y los públicos **no se ejecutan en
  Meta**. Los públicos son descripción y segmentos en texto: se rechazan emails,
  teléfonos y listas. Subir Custom Audiences exigiría `ads_management` y datos
  personales; queda fuera. La pantalla lo dice explícitamente.
- **Permisos:** igual que el Analista. `director` y `operador` generan y actúan;
  `lector` recibe 403; sin sesión, 401. Aprobar, descartar y editar no llaman a
  OpenAI ni cuestan.
- **Código compartido:** el cliente de OpenAI, los precios, la autorización y el
  hash se extrajeron a `lib/agentes/` (`pedirRespuesta` acepta un `formato`
  opcional). El Analista solo cambió imports y su suite quedó intacta.
- **Modelo:** `MODELO_ESTRATEGA` (opcional, por defecto `gpt-6-luna`). Un modelo
  sin precio da error antes de llamar.

**Consecuencias:** un plan cuesta del orden de US$ 0,002. Si strict no acepta el
schema con el modelo elegido, el respaldo `json_object` lo cubre sin cambios de
código. Queda fuera "regenerar con indicaciones" y editar el análisis; las notas
del brief cumplen esa función. Migración `20261022120000_estratega.sql`.

---

## ADR-017 · El Analista usa OpenAI (gpt-6-luna) y cachea por hash del payload
**20-oct-2026 · Decidido por Federico**

Cierra los criterios 4 y 5 del MVP (análisis escrito con su costo en pantalla) y
el pedido de Julián de filtrar por fechas y por plataforma. Reemplaza el modelo
de texto de ADR-007 (Haiku 4.5): el Analista pasa a **OpenAI**.

**Decisión:**

- **Responses API por `fetch`**, sin SDK, con `gpt-6-luna` por defecto
  (`MODELO_ANALISTA` lo cambia), `reasoning: low`, `store: false` y
  `max_output_tokens: 6000`. Timeout de 90 s.
- **Caché explícito sin breakpoints** (`prompt_cache_options`): evita el recargo
  de 1,25× por escritura de caché. Vive en una sola constante en
  `lib/analista/openai.ts`; si OpenAI lo rechazara, se borra esa constante.
- **Precios tipados con fuente y fecha** (`lib/analista/precios.ts`,
  developers.openai.com/api/docs/pricing, verificado el 20-oct-2026). Un modelo
  que no figura en la tabla da error **antes** de llamar a OpenAI: nunca un costo de 0.
- **Llave del caché = hash del payload** (organización + tipo + agregados +
  `VERSION_PROMPT` + modelo), en `analisis.hash_entrada` con
  `unique (organizacion_id, hash_entrada)`. Reemplaza la receta de `docs/02`
  (rango + última sync): mismos datos implican el mismo análisis, y una sync que
  no cambió nada no vuelve a cobrar. Subir `VERSION_PROMPT` invalida el caché.
- **Regla #2:** las filas viajan de Postgres al servidor; al modelo solo le llega
  un JSON de agregados (< 12.000 caracteres, sin ids, permalinks ni `crudo`). Lo
  demuestra un test sobre el body real que sale a OpenAI.
- **Identidad por header:** `proxy.ts` inyecta `x-usuario-id` con el usuario ya
  verificado y **siempre borra** el que mande el cliente. El endpoint no vuelve a
  verificar la cookie: si el access token venció, el proxy ya renovó y renovar
  de nuevo rotaría el refresh token.
- **Permisos:** `director` y `operador` pueden analizar; `lector` recibe 403.
  El rol se lee de `miembros` con la clave secreta.
- **Filtros:** `?desde&hasta&plataforma&marca`, validados en el servidor y
  recortados a la ventana de 90 días. Lo orgánico filtra por marca, plataforma
  y fechas; la publicidad **solo por fechas** (las campañas no están mapeadas a
  marca). La UI lo aclara.
- **Migración `20261021120000`:** `p_hasta` (default `null`) en
  `resumen_publicaciones` y `resumen_publicidad`; se dropean las firmas de 2
  argumentos porque con ambos overloads la llamada sería ambigua. `analisis`
  suma `filtros`, `creado_por`, `tokens_cacheados` y `tokens_razonamiento`.
- **Día de la semana en hora argentina** (UTC-3) en los agregados: un post de
  las 21:30 del domingo ya no cae en lunes.

**Consecuencias:** si OpenAI cambia un precio hay que editar `precios.ts`. Un
análisis cuesta del orden de US$ 0,001 a 0,0015. Bajar los agregados a SQL queda
para más adelante. Cierra R5 para el texto (los motores de imagen y video siguen
abiertos).

---

## ADR-008 · El alcance de la propuesta 2026-001 se entrega sin cargo
**22-sep-2026 · Decidido por Federico**

Las partes A (plugin, USD 300) y B (migración del e-commerce, USD 400) de la
propuesta `2026-001` se entregan sin cargo. Julián es cliente de confianza con
trabajo recurrente previsto; la inversión se recupera en los encargos siguientes.

**Consecuencia:** que sea sin cargo no vuelve el alcance ilimitado. El borde de
lo que se entrega está en [`01-alcance-mvp.md`](01-alcance-mvp.md) y lo que
aparezca fuera de esa lista se planifica como fase nueva.

---

## ADR-007 · Arrancar con modelos económicos y escalar con evidencia
**22-sep-2026 · Decidido por Federico**

Motores por defecto: **Flux 2 Pro** para imagen, **Runway Gen-4 Turbo** para
video, **Haiku 4.5** para texto (*reemplazado por OpenAI en ADR-017*). Se sube de motor solo cuando la tabla
`generaciones` muestre que el caro rinde más.

**Por qué:** entre la configuración económica y la premium hay 14× de diferencia
en el mismo mes de contenido. Sin medición, "escalar por prueba y error" es tirar
plata a ciegas.

---

## ADR-006 · Sin OAuth en el MVP: token de system user en variable de entorno
**22-sep-2026**

Hay un solo cliente y ya tiene token. El flujo OAuth entra en la fase 4, cuando
exista un segundo cliente.

**Consecuencia:** la tabla `cuentas_meta` ya tiene `token_ref` apuntando al
nombre de la variable. Cuando entre Vault, cambia a qué apunta el campo, no el
esquema.

---

## ADR-005 · Multi-tenant en el esquema, no en la interfaz
**22-sep-2026**

`organizacion_id` en todas las tablas desde la primera migración, aunque la
interfaz del MVP no lo muestre.

**Por qué:** agregar la columna hoy sale cero. Agregarla dentro de seis meses con
datos adentro obliga a migrar cada tabla, reescribir cada consulta y rehacer cada
política de RLS.

---

## ADR-004 · Los datos crudos de Meta se guardan íntegros en `jsonb`
**22-sep-2026**

Toda tabla de ingesta tiene una columna `crudo jsonb` con la respuesta original.

**Por qué:** Meta rota versión ~3 veces al año y cambia campos. Con el JSON
original se reprocesa sin volver a pedir, y los datos viejos ya no siempre están
disponibles. El costo es disco, que es lo más barato que hay.

**Evidencia inmediata de que era necesario:** las métricas `reach` e
`impressions` se retiraron en junio de 2026 y se reemplazaron por `views`. El
esquema ya refleja el cambio.

---

## ADR-003 · La lectura de publicidad va por el MCP oficial de Meta, no por código propio
**22-sep-2026 · Reemplazada por ADR-014**

Se usa `https://mcp.facebook.com/ads` (lanzado el 29-abr-2026, 29 tools, OAuth de
Business, hospedado por Meta) para todo lo de campañas publicitarias.

**Por qué:** no reescribir lo que Meta ya hospeda y mantiene.

**⚠️ Riesgo registrado:** está en beta abierta y el precio futuro no fue
anunciado. Mitigación: la capa 1 persiste todo en Postgres, así que si cambian
las condiciones el histórico ya es nuestro y solo se reemplaza la fuente de
ingesta.

---

## ADR-002 · Tres capas con compuerta de costo entre análisis y generación
**22-sep-2026**

Ingesta (sin IA) → Análisis (IA barata, cacheada) → Generación (IA cara, detrás
de confirmación humana explícita).

**Por qué:** es la única forma de que un producto con agentes tenga un costo
predecible. Ningún agente decide gastar plata: propone y cotiza, el humano
confirma.

**Regla dura:** la capa 2 nunca llama a la API de Meta. Si le falta un dato, se
arregla en la capa 1.

---

## ADR-001 · El MVP es ingesta + tablero + un solo agente
**22-sep-2026 · Pedido de Federico: "un MVP básico básico básico"**

Nada de generación, nada de publicación, un solo agente (Analista).

**Por qué:** es el único recorte que demuestra valor el primer día, no gasta en
generación, y construye el cimiento del que dependen las fases 2 a 5. Arrancar
por los creativos sería el techo antes que los cimientos.

---

## Riesgos abiertos

| # | Riesgo | Estado | Mitigación |
|---|---|---|---|
| R1 | ~~Instagram no aparece en ningún permiso auditado~~ | 🟢 Resuelto 13-oct | El token del bot trae `instagram_basic` e `instagram_manage_insights` (ADR-013) |
| R7 | ~~`pages_read_engagement` figura como *Verification required* pese a tener 633 llamadas~~ | 🟢 Resuelto 14-oct | El panel de la app no muestra *Required actions* y el rate limit está en 0% |
| R8 | Tier del Marketing API en *Limited access*: 60 puntos cada 300 s | 🟢 Mitigado por diseño | Paginado corto + retroceso exponencial (ADR-010). El upgrade se gana con el uso |
| R6 | Montar la plataforma sobre la app de un CRM en producción acopla dos sistemas con ciclos de vida distintos | 🟡 Abierto | Evaluar app separada bajo el mismo Business (la verificación de negocio ya está hecha) |
| R2 | ~~El MCP de Meta Ads es beta sin precio anunciado~~ | 🟢 Ya no aplica | La ingesta va por la Graph API (ADR-014) |
| R3 | ~~27-oct-2026: los cambios que rompen de v26.0 aplican a todas las versiones~~ | 🟢 Revisado 20-oct | Ya usamos v26.0 desde julio. Ninguno de esos cambios toca los endpoints ni los parámetros de la ingesta (ver `docs/04`) |
| R4 | No se sabe si el CRM de 999 Motos tiene API | 🟡 Abierto | No prometer la fase 5 hasta relevarlo |
| R5 | Los precios de los motores salen de comparativas, no de páginas oficiales | 🟡 Abierto para video · 🟢 Cerrado para texto (20-oct) e imagen (21-oct) | El texto usa la página oficial de OpenAI (ADR-017) y la imagen la de Google (ADR-022, `lib/productor/precios.ts`). Video: es referencial y no se puede generar; confirmar antes de cotizar, colchón del 20% |
| R9 | Si Login for Business emite tokens de usuario, vencen a los ~60 días | 🟢 Ya no aplica | La ingesta usa el token del bot, que no vence (ADR-013) |
| R10 | El system user de Login for Business no recibe `ads_read` | 🟢 Esquivado | Se usa el system user "Bot Replit" (ADR-013) |
| R11 | El token del bot puede gastar y publicar (34 permisos) | 🟡 Abierto | La regla #3 la hace cumplir el código. Antes de la fase 4, system user con permisos mínimos |
| R12 | ~~El tablero muestra datos reales del cliente y todavía no tiene login~~ | 🟢 Resuelto 14-oct | Login propio con Supabase Auth (ADR-015) |
| R13 | Supuestos del Productor con fotos (ADR-023): tokens de entrada de NB2.1 (1120), `aspect_ratio` sobre la foto de entrada, GET de Storage con `sb_secret_` y que Gemini no altere la moto | 🟡 Abierto | Se verifican en `docs/08` sección 15; el tope presupuesta la entrada de forma conservadora |
| R14 | Las campañas de Meta no tienen marca (hay una sola cuenta publicitaria): el paso 2 de la promoción las atribuye solo si el NOMBRE menciona la marca o el modelo | 🟡 Abierto | Se dice en el análisis. Para atribuir de verdad hay que convenir una convención de nombres o separar cuentas (ADR-027) |
| R15 | satori y el navegador pueden diferir unos píxeles (fuentes, saltos de línea), y el límite de ancho es una estimación | 🟡 Abierto | La vista previa se rotula "aproximada"; "Ver la versión final" arma el PNG real. Los textos que no entran dan un error en castellano (ADR-027). **ADR-038 lo extiende:** `-webkit-text-stroke` (contorno de la deportiva), `mask-image` (escena de la editorial) y `skew` pueden dibujarse distinto en el navegador y en satori; el humo real de los tres formatos pasa, pero se revisa a ojo |
| R16 | La publicidad por marca en el tablero y en el Analista sale del NOMBRE de la campaña (amplía R14): una campaña que nombra dos marcas es "compartida" y una que no nombra ninguna de las elegidas queda "sin marca en el nombre" | 🟡 Abierto | Se rotula "aproximado" y el prompt lo repite. Convenir una convención de nombres o separar cuentas (ADR-028) |
| R17 | Una hija de la tanda puede pedir su propia escena (cambiar el fondo o el diseño solo en ella) y divergir de la imagen compartida | 🟡 Abierto | La estimación de la tanda se rechaza con 422 diciendo qué difiere; la hija sigue con su compuerta de siempre. Aplicar el mismo diseño y fondo a todas (ADR-028) |
| R18 | Los lotes se orquestan desde el navegador: cerrar la pestaña corta el lote | 🟡 Abierto | Lo ya hecho queda guardado y cuenta como hecho; se retoma tocando de nuevo (el caché por hash evita doble cobro). Un worker en el servidor es el paso siguiente si hace falta (ADR-028) |
| R19 | Gemini puede no respetar la posición de la moto, la descripción del fondo o la zona libre, o copiar elementos de la foto de inspiración pese a la instrucción | 🟡 Abierto | La legibilidad no depende de la IA (banda o panel opaco detrás del texto); la moto la protege `REGLAS_EDICION_FOTO` y la persona elige entre 2 variantes antes de aprobar. Se verifica en `docs/08` sección 22 (ADR-030) |
| R20 | La foto de inspiración puede tener derechos de terceros | 🟡 Abierto | Misma declaración de derechos obligatoria y registrada que la foto de la moto; nunca se publica, solo orienta el estilo de una escena nueva (ADR-030) |
| R21 | Un lote confirmado cuya generación no corrió (se cerró la pestaña) cuenta en el tope del mes por su estimado, y una imagen cortada a mitad (`corriendo` hace más de 10 min) no se puede liberar desde la pantalla | 🟡 Abierto | La tanda lo muestra: "N imágenes pagas sin generar · Generar (sin costo nuevo) · Liberar". Lo `corriendo` cortado solo se avisa; se resuelve pidiendo precio de nuevo para esa moto (ADR-032) |
| R22 | Diez escenas seguidas pueden pegarle a la cuota de Gemini (429) | 🟡 Abierto | Máximo 2 pedidos de lote en vuelo (≤ 4 imágenes); la que falla queda en error con costo 0 y se reintenta con "Volver a pedir precio de las fallidas" (ADR-032) |
| R23 | Los umbrales de los destacados (ARS 15.000 de gasto, 5 resultados, 3 días de madurez, 5 posts por cuenta) son iniciales y pueden dejar afuera campañas o cuentas chicas | 🟡 Abierto | Viven en `UMBRALES` (`lib/datos/destacados.ts`) y la pantalla dice cuántas quedaron afuera y por qué. Calibrar con Julián con datos reales (ADR-033) |
| R24 | El verificador de cifras puede dar falsos positivos (un número bien dicho que no coincide con el hecho citado) o dejar pasar una cifra inventada que coincida por casualidad con otra | 🟡 Abierto | Es una advertencia, no un bloqueo; se ignoran números chicos, años y los que figuran en textos del payload. Ajustar la tolerancia si molesta (ADR-033) |
| R25 | Gemini puede no respetar "solo este cambio" (cambiar de más) o degradar la moto en cambios encadenados | 🟡 Abierto | Se le manda la imagen base Y la foto real, el pedido va entre « » y las reglas de no tocar la moto van al final y prevalecen; el original se conserva y se vuelve a él con "Usar esta imagen". Se verifica en `docs/08` sección 26 (ADR-034) |
| R26 | PostgREST podría no traducir `PT429` (tope de cambios de texto) a HTTP 429, igual que `PT402`/`PT409` | 🟡 Abierto | Si devolviera otro código, el endpoint muestra el error genérico y no llama a OpenAI igual (el rechazo ocurre antes). Se verifica en `docs/08` sección 26 (ADR-034) |
| R27 | Un cambio de texto cuesta lo mismo aunque la IA devuelva algo inválido (502): la llamada ya se pagó | 🟡 Abierto | Se registra con su costo real y cuenta en el tope por ítem y por día (US$ 0,05 y US$ 0,50); el tope en Postgres corta el gasto descontrolado (ADR-034) |
| R28 | Los campos y el filtro de `GET act_{id}/ads` (`creative{effective_object_story_id,...}`, `effective_status`) no están sondeados en v26: Meta podría rechazarlos o devolver el creativo sin story id | 🟡 Abierto | Error 100 reintenta sin `effective_status`; si falla del todo la cuenta queda `parcial` con el detalle y lo demás se guarda. Se verifica en `docs/08` sección 28 (ADR-035) |
| R29 | Un boost hecho desde la app de Facebook o Instagram puede vivir en una cuenta publicitaria que el bot no ve: ese post seguiría contando como orgánico | 🟡 Abierto | Es el límite de `me/adaccounts` con `ads_read` (ADR-012). Si aparece un post inflado sin marca de pauta, revisar a qué cuenta publicitaria pertenece (ADR-035) |
| R30 | Un anuncio creado y pausado sin entregar marca el post como pago, y un anuncio con estado desconocido también | 🟡 Abierto | Falso positivo conservador: solo saca el post del ranking y lo muestra en "Con pauta". Si molesta, filtrar por gasto > 0 con insights por anuncio (más llamadas al tier de 60 puntos) (ADR-035) |
| R31 | Los logos de las concesionarias son de calidad dispar (Moto Morini de 195 px, Motoplex y Benelli solo en blanco, QJ y Zontes sin logo, Benelli en WebP, los de marca en JPG con fondo): la placa sale igual pero se ve peor | 🟡 Abierto | Avisos en el paso 4 que dicen qué pedirle a Julián (PNG transparente de 1000 px, versión clara y oscura). Falta el logo = nombre en texto. Reemplazar el archivo recompone la placa (ADR-038) |
| R32 | El precio del modelo de visión (Gemini 4 Argon, por defecto desde el 16-nov-2026) está cargado en el valor conservador de US$ 4 / 20 por millón y **no está verificado** contra la tabla oficial (el de lanzamiento de Argon es 2 / 10 hasta el 2026-11-30) | 🟡 Abierto | Una sola fila en `PRECIOS_VISION` con `aConfirmar: true`: corregirla cambia el estimado y el tope sin otro cambio. El costo real sale de `usage`. Se verifica en `docs/08` §31.28 (ADR-039) |
| R33 | Parámetros de la Interactions API para texto no probados contra la API real: `generation_config.max_output_tokens`, `thinking_level: low` y la forma de la respuesta (`steps[].content[].text`). No se manda `response_format` (el prompt pide solo el JSON y el parseo estricto manda) | 🟡 Abierto | Un 400 de Google se muestra como error sin cobrar y la lectura queda reintentable; una respuesta con otra forma se cobra y se avisa (nunca se aplica). Se verifica en `docs/08` §31.19 (ADR-039) |
| R34 | La calidad de la lectura de las cajas depende del modelo: puede ubicar mal un bloque o confundir una pastilla con un texto | 🟡 Abierto | La reparación acota, evita solapes y garantiza contraste; la vista previa es gratis **antes** de pagar la imagen; si no sirve se cae a una plantilla de siempre y se puede elegir otra (ADR-039) |
| R35 | La moto no ocupa el ancho de su caja leída en otro formato: la escena tiene la proporción de la promoción y su franja de la moto fija el tamaño (en una caja muy ancha la moto queda más chica que en la referencia) | 🟡 Abierto | Es el costo de generar la escena una sola vez y recortar gratis. Se revisa a ojo en `docs/08` §31.23; si molesta, generar la escena con la proporción de la referencia (ADR-039) |
| R36 | La IA escribe mal un texto | 🟡 Abierto | Se paga y se regenera; Pro por defecto; el revisor bloquea (ADR-040) |
| R37 | Falso "difiere" por letras grunge o un calco de la moto leído como texto (ej. NS200) | 🟡 Abierto | Se regenera; si se repite, permitir revisar de nuevo también los que difieren (ADR-040) |
| R38 | Falso "ok" del revisor | 🟡 Abierto | Revisor ciego + comparación exacta + ojo humano en el paso 5 (ADR-040) |
| R39 | El logo real pegado sobre un logo dibujado por la IA o fuera de lugar | 🟡 Abierto | Caja del revisor o arriba al centro; la IA recibe la orden de dejar el lugar libre (ADR-040) |
| R40 | La IA altera la moto | 🟡 Abierto | Regla en el prompt; revisión humana (ADR-040) |
| R41 | Tiempo: imagen (120 s) + revisión (75 s) en una función de 300 s | 🟡 Abierto | Cada variante en paralelo; ver `docs/08` §32 (ADR-040) |
| R42 | Precio de Argon sin confirmar | 🟡 Abierto | Hereda R32 |
| R43 | Los formatos extra pueden salir distintos entre sí | 🟡 Abierto | Cada uno es una imagen nueva (ADR-040) |
| R44 | ~~La pantalla de tanda no ofrece elegir copia fiel~~ | 🟢 Resuelto | Se ofrece en la tanda de marcas, en el lote de motos y en el de textos (adenda de ADR-040, 19-nov-2026) |
| R45 | Una tanda con muchas concesionarias sin logo dibujable genera una imagen por cada nombre: sube el total (hasta 10 imágenes por lote) | 🟡 Abierto | El total se ve antes de confirmar; subir los logos que faltan (PNG transparente, R31) hace que compartan imagen (adenda de ADR-040) |
| R46 | Una pieza con la copia fiel de la tanda puede quedar con una imagen revisada OK de otra pieza si se cambian los textos de las dos al mismo tiempo | 🟡 Abierto | Cada imagen sirve solo a las piezas que piden su hash exacto, la placa re-verifica el hash al armarse y la base exige verificación ok al aprobar (adenda de ADR-040) |
| R47 | El emparejamiento moto-modelo-precio de la copia fiel de varias motos no se verifica por posición: la IA puede poner el precio de una moto junto a otra y el revisor (que transcribe sin cajas) dar ok | 🟡 Abierto | El prompt empareja cada moto con su foto, su modelo y su precio; la comparación exige cada precio exactamente una vez; la persona mira la imagen en el paso 5. Si se repite, pedirle al revisor las cajas de cada texto (ADR-041) |
| R48 | La referencia puede mostrar otra cantidad de motos que la placa: la IA puede dejar una moto de más o de menos | 🟡 Abierto | El prompt pide EXACTAMENTE N motos, una por foto; una variante con un modelo o un precio que falta se bloquea; se genera otra (ADR-041) |
| R49 | Con 4 fotos de entrada Gemini puede ignorar o repetir una moto sin que ningún texto lo delate | 🟡 Abierto | Lo ve la persona al elegir la variante; 2 variantes por defecto; si pasa seguido, bajar a la grilla (ADR-041) |
| R50 | La grilla muestra el fondo de cada foto (no hay recorte): fotos con fondos muy distintos o verticales se ven dispares o recortadas (`cover`) | 🟡 Abierto | Vista previa en vivo antes de armar; recortar las motos es el paso siguiente si hace falta (ADR-041) |
| R51 | La grilla de 4 motos en 1:1 usa 4 columnas angostas (letras más chicas) y un modelo de más de ~30 letras no entra | 🟡 Abierto | Avisa qué moto no entra ("Moto 2: el texto del modelo es muy largo"); 4:5 y 9:16 dan más lugar (ADR-041) |
| R52 | El revisor tiene un tope de 2.000 tokens de salida: con 4 motos el JSON podría cortarse y la revisión quedar en error | 🟡 Abierto | Una revisión en error se repite con su compuerta (US$ 0,05); si ocurre seguido, subir `SALIDA_TOPE_VERIFICACION` para varias motos (ADR-041) |
| R53 | Un reel que se corta a mitad (la función murió antes de cerrar) cobra el **estimado** al vencer: pudo haberse cobrado, pero el real no se sabe | 🟡 Abierto | `vencer_videos` lo pasa a "Falló" a los 6 min y registra el estimado como real (misma regla que el timeout de imágenes, R21). Si el clip alcanzó a guardarse, la generación ya quedó cerrada con su costo real y solo se vuelve a armar, gratis (ADR-043) |
| R54 | La **latencia real** de Gemini Omni no está medida (la doc solo dice "varía"): si un clip tarda más de ~230 s el pedido se corta con timeout y se cobra el estimado | 🟡 Abierto | Medir un clip de 8 s y uno de 15 s antes de usarlo (docs/08 §35). Constantes `TIMEOUT_VIDEO_MS` y `PRESUPUESTO_VIDEO_MS` (`lib/videos/gemini.ts`) y `maxDuration` 300. Plan B: modo background (`background=true`, `store=true`) con el estado preguntado desde la pantalla (ADR-043) |

---

## ADR-009 · El MVP corre con Standard Access: no se pide App Review
**24-sep-2026**

Auditados los permisos reales de la app `CRM 999 Motos`. Todos los activos —app,
Business, página, cuenta de IG, cuenta publicitaria— pertenecen al Business
`155769225183739`, y el token va a ser de system user de ese mismo Business.

Meta da **Standard Access automático** para datos del propio negocio; el panel lo
muestra como *"Ready for testing"*. App Review solo hace falta para **Advanced
Access**, que es acceder a datos de terceros.

**Evidencia empírica, no interpretación:** `business_management` figura como
*App Review rejected* y registra **717 llamadas exitosas**. `pages_read_engagement`,
633. `ads_read`, 141. Lo rechazado fue el Advanced; el Standard funciona.

**Consecuencia:** la fase 1 arranca sin esperar nada de Meta. El riesgo R1 baja
de rojo a amarillo — queda abierto solo por Instagram.

**Límite explícito:** esto vale **solo** mientras el producto opere sobre los
activos de Julián. Vender esto como servicio a terceros exige Advanced Access y
App Review, y a esta app ya le rechazaron un pedido antes.

---

## ADR-010 · El cron de ingesta se diseña contra el tier "Limited access"
**24-sep-2026**

El *Marketing API Access Tier* de la app está en **Limited access** (tier de
desarrollo): 60 puntos de cuota por ventana de 300 segundos, 1 punto por lectura.

**Condiciones de diseño obligatorias para la capa 1:**

- Paginar de a tandas chicas, nunca pedir todo de una.
- Retroceso exponencial ante errores de cuota (códigos 4 y 17).
- Registrar cada corrida en `sincronizaciones` para ver la tasa de error.

**Dato a favor:** para subir a Standard (9.000 puntos) hacen falta 500+ llamadas
exitosas en 15 días con menos de 15% de error. La ingesta diaria del MVP genera
ese volumen sola — el tier se sube con el uso normal, sin trámite.

Mantener la tasa de error por debajo del 15% no es prolijidad: es el requisito
del upgrade. Por eso el retroceso exponencial es parte del diseño y no un extra.

---

## ADR-011 · Token de Meta por login de Facebook, guardado en Supabase Vault
**12-oct-2026 · Decidido por Federico · Reemplaza a ADR-006**

No hay forma de conseguir un token de system user desde el Business Manager.
Lo que sí hay es acceso a *Facebook Login for Business* en la app `CRM 999
Motos`, que es como el CRM ya consume anuncios. Se adelanta el OAuth de la
fase 4.

**Cómo funciona:** `/configuracion` → *Conectar con Facebook* →
`/api/meta/login` (state en cookie httpOnly) → diálogo de Meta, donde quien se
loguea elige las cuentas → `/api/meta/callback`, que canjea el code, extiende el
token si es de usuario, verifica que vea el Business `155769225183739` y lo
guarda **cifrado en Vault** con el nombre `meta_access_token`.

**Los permisos los fija la configuración** (`META_CONFIG_ID`), no el usuario. La
pantalla muestra cuáles del MVP faltan después de cada conexión.

**Cambia la regla dura #4:** el token ya no vive solo en variables de entorno.
Va a Vault (cifrado en reposo), nunca a una tabla común. Solo `service_role`
ejecuta `guardar_token_meta` / `leer_token_meta`. `cuentas_meta.token_ref` pasa
a guardar el nombre del secreto de Vault. `META_ACCESS_TOKEN` en el entorno
queda como alternativa para scripts.

**Riesgo nuevo (R9):** si la configuración emite tokens de usuario, vencen a
los ~60 días y hay que volver a apretar el botón. Si emite tokens de system
user, no vencen. La pantalla muestra cuál de los dos tocó.

---

## ADR-012 · `business_management` sale de los permisos obligatorios del MVP
**13-oct-2026 · Decidido por Federico**

`business_management` figura como *App Review rejected* en el use case
*Create & manage ads*. Dos tokens SYSTEM_USER emitidos por Login for Business
salieron sin ese permiso, aunque estaba en la configuración y el diálogo lo
anunciaba como *"Administrar tu negocio"*. Lo confirman `debug_token`,
`granular_scopes` y `/me/permissions`.

**Decisión:** el MVP no lo exige. La ingesta no lista activos desde el Business
(`owned_ad_accounts`, `owned_pages`). Va directo a los IDs fijos de cada activo:
`META_AD_ACCOUNT_ID`, `FB_PAGE_ID`, `IG_BUSINESS_ACCOUNT_ID`, y más adelante
`cuentas_meta`.

**Costo:** no hay descubrimiento automático. Una cuenta o página nueva se agrega
a mano. Con un solo cliente piloto, el costo es casi nulo.

**Matiz a ADR-009:** el token de system user de Login for Business **no** recibió
los permisos que están solo en *Ready for testing* (`ads_read` tampoco llegó:
`(#200) Ad account owner has NOT grant ads_management or ads_read permission`).
Las llamadas que vio ADR-009 pueden haber sido con otro tipo de token. Sigue
abierto: ver R10.

**Riesgo nuevo (R10):** `ads_read` no llega en el token de system user. Sin ese
permiso no hay métricas de anuncios. Se investiga aparte; ver el informe de
`pnpm diagnostico-meta`.

---

## ADR-013 · El token de la ingesta es el del system user "Bot Replit", cargado a Vault por script
**13-oct-2026 · Decidido por Federico · Ajusta ADR-011**

El token que emite Login for Business queda a nombre de un system user que Meta
crea solo ("CRM 999 Motos System User"). Llegó sin `ads_read` dos veces, aunque se
marcaron las cuentas publicitarias en el diálogo. El token del system user
**"Bot Replit"**, generado desde el Business, sí trae `ads_read`, no vence y lee
los insights de `act_557936202401187`. Lo verificó `pnpm diagnostico-meta`.

**Corrige el diagnóstico de ADR-012:** la falta de `ads_read` no es propia de los
system users en general. Es propia del system user de integración que crea el
login.

**Cómo entra a Vault:** `pnpm guardar-token-meta` lee `META_ACCESS_TOKEN` de
`.env.local`, lo valida y lo guarda como `meta_access_token`. Se corre una vez.
La ingesta lee siempre de Vault.

**Validación común (`lib/meta/importar.ts`):** un token entra a Vault solo si es
válido, es de nuestra app, trae los permisos del MVP y ve el Business. El
callback usa la misma regla: **el botón ya no puede pisar un token bueno con uno
peor**.

**Riesgo nuevo (R11):** el token del bot tiene 34 permisos, entre ellos
`ads_management`, publicación y WhatsApp. Puede gastar y publicar. La regla dura
#3 la hace cumplir el código de la app, no el token. Antes de la fase 4, evaluar
un system user con solo los permisos necesarios.

---

## ADR-014 · La ingesta de publicidad va por la Graph API, no por el MCP
**13-oct-2026 · Decidido por Federico · Reemplaza a ADR-003**

El MCP de Meta Ads pide un login OAuth interactivo de Business. Un cron no
puede hacerlo. La Marketing API (Graph) ya está probada con el token del bot:
`act_557936202401187/insights` devuelve datos (ADR-013).

**Cómo funciona:** `GET /api/sync` (cron de Vercel, 09:00 UTC = 06:00 ART, con
`Authorization: Bearer $CRON_SECRET`) → token de Vault → `me/adaccounts` → por
cuenta, campañas e insights **diarios** de los últimos 90 días → `cuentas_meta`,
`campanias`, `metricas_campania` → registro en `sincronizaciones`. Para correrlo
a mano: `pnpm sincronizar`.

- Se guardan las campañas **activas o con datos en el período**, no los cientos
  de campañas pausadas del histórico.
- Una cuenta que falla no frena a las demás. Queda en el error de la corrida.
- Ante un corte de cuota (códigos 4, 17, 32, 613, 80000, 80004) se espera 15,
  45 y 90 segundos antes de rendirse (ADR-010).

**Qué es un "resultado":** `onsite_conversion.messaging_conversation_started_7d`
+ `lead`. En la cuenta de 999 Motos, las conversaciones aparecen en 335 de 500
filas diarias y las compras nunca. Los subtipos de lead no se suman porque `lead`
ya es su total. El JSON completo queda en `crudo` para redefinirlo sin volver a
pedir.

**Moneda:** las cuentas facturan en **ARS**. El tablero muestra la publicidad
en pesos.

**El tablero lee de Postgres**, con la función `resumen_publicidad` (la suma la
hace SQL, regla #2). Usa la clave secreta desde el servidor. La protege el
login del ADR-015.

---

## ADR-015 · Login propio con Supabase Auth, sin depender del plan de Vercel
**14-oct-2026 · Decidido por Federico**

En Hobby, Vercel no ofrece contraseña. La única protección gratis del dominio
de producción es *Vercel Authentication*, y con ella solo entran usuarios de
Vercel. Federico quiere que entren otras personas sin depender de algo externo.
Es el punto 1 del alcance del MVP.

**Cómo funciona:**

- `proxy.ts` (el `middleware` de Next 16) llama a `lib/auth/acceso.ts` en cada
  pedido. Sin sesión, las páginas van a `/login?volver=…` y las APIs responden 401.
- La sesión son dos cookies httpOnly, Secure y SameSite=Lax: `sesion_acceso`
  (≈1 h) y `sesion_renovar` (30 días). Si el access vence, el proxy lo renueva
  solo.
- El token se valida contra Supabase (`/auth/v1/user`) en cada pedido. No se
  decodifica localmente, así que una sesión revocada se corta enseguida.
- **Falla cerrado:** si Supabase Auth no responde o falta configuración, 503.
  Nunca deja pasar por error.
- **Entra solo quien sea miembro** de la organización piloto (tabla `miembros`).
  Se revisa en el login, con la clave secreta.
- **Rutas públicas:** `/login`, `POST /api/auth/login` y `/api/sync` (que tiene
  su propio `CRON_SECRET`).
- `destinoSeguro` evita el open redirect en `volver` (`//malo.com`, `/\malo.com`).

**Altas:** `pnpm alta-usuario <email> [director|operador|lector]` crea el usuario
confirmado con una clave aleatoria y lo hace miembro. No hay registro abierto.

**Sin SDK:** Supabase Auth por REST con fetch inyectado, igual que el resto de
`lib/`. Cero dependencias nuevas.

**Costo:** una llamada a Supabase Auth por pedido (~50-150 ms). Con un solo
cliente no importa. Si molesta, se valida el JWT localmente con JWKS.

---

## ADR-016 · La ingesta orgánica usa page tokens efímeros e insights anidados
**20-oct-2026 · Decidido por Federico**

Cierra la fase 3: publicaciones de IG y FB de las 7 marcas, con métricas reales,
en Postgres. El tablero deja de usar `publicacionesDeMuestra()`.

**Qué mostró el sondeo (v26.0, token del bot):**

- `{ig}/media` con el token del bot y `insights.metric(views,reach,likes,comments,shares,saved)`
  anidado funciona. `impressions` da error 100.
- `{page}/posts` con el token del bot da error **190/2069032**. Hace falta el
  *page token* que devuelve `me/accounts`.
- Métricas válidas de FB: `post_media_view`, `post_reactions_by_type_total`,
  `post_clicks`, `post_video_views`. **Inválidas en v26:** `post_impressions`,
  `post_impressions_unique`, `post_engaged_users`.

**Cómo funciona:** `GET /api/sync-organico` (cron `15 9 * * *`, 15 minutos después
del de publicidad, para no competir por la cuota) → token de Vault → `me/accounts`
→ 14 cuentas en `cuentas_meta` (una facebook y una instagram por página) → por
cuenta, media o posts de los últimos 90 días → `publicaciones` y
`metricas_publicacion` → registro en `sincronizaciones` (tipo `publicaciones`).
A mano: `pnpm sincronizar-organico`.

**Decisiones:**

- **Page token efímero.** Sale de `me/accounts`, vive solo en memoria y se usa
  únicamente para `/posts` de FB. No se guarda en tabla, `crudo`, `sincronizaciones`
  ni logs (regla #4). Todo error pasa por `textoSeguro`, y todo `crudo` por
  `sinPaginado`, porque los `paging.next` anidados traen `access_token=` en la URL.
- **Insights anidados:** una llamada por cuenta, sin N+1.
- **Una foto de métricas por post y día** (fecha argentina). La migración
  `20261020120000` agrega `fecha` y `unique (publicacion_id, fecha)`: PostgREST
  no acepta expresiones en `on_conflict`, y así re-correr el mismo día no duplica.
- **`resumen_publicaciones`** (la última foto de cada post, con `lateral`) es
  `stable` y solo la ejecuta `service_role`. La lectura es de Postgres, nunca de Meta.
- **`publicaciones.tipo` normalizado** (`reel`, `carrusel`, `imagen`, `video`);
  el valor original de Meta queda en `crudo`.
- Las marcas siguen estáticas (`lib/datos/marcas.ts`, ahora con `igId`). Fase 4:
  salen de la base.

**Consecuencias:** R11 sigue abierto: toda la ingesta es GET, pero el token del
bot conserva permisos de escritura. Las métricas inválidas en v26 quedan anotadas
en `docs/04`. Si un solo media no soporta una métrica anidada, falla el listado
de esa cuenta (error #100): queda como error de la cuenta y el fallback sería
pedir sin insights y hacer el N+1.

**Corrección 20-oct:** el sondeo real mostró que el supuesto anterior era falso:
Meta no falla, **omite en silencio** los media que no puede medir (Zontes IG: 17
sin insights anidados, 16 con ellos; faltaba un `IMAGE`/`FEED` del 26-ago). Las
publicaciones desaparecían sin error. Ahora se lista sin insights (autoritativo) y
con insights, se cruza por id y solo los omitidos se piden uno por uno; si Meta
responde #100 se guardan con métricas en `null`. Igual para los posts de FB. El
resumen por cuenta informa `recuperadas` y `sinMetricas`. Detalle en `docs/04`.

