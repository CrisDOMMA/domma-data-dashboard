# Panel de incidencias — registro de cambios

Panel: https://data.wearedomma.com/incidencias/ · front `incidencias/index.html` · API worker `domma-incidencias` (otro repo).
Se publica solo al hacer push a `main` (GitHub Actions → Pages). Tarda ~30-60 s.

## 22-dic-2026 — Fuera «Entrega en ≤2 días»

- Decisión de Cristina: la medida de entrega en plazo vive SOLO en el panel ATC (`/atc/`, 2 días laborables desde el pedido). Se quita el tile y las barras por transportista de este panel. La fila Transporte queda con 2 tiles.
- El endpoint `/api/incidencias/entregas` del worker sigue existiendo, sin uso.

## 17-dic-2026 — KPIs de transporte

- Nueva fila Transporte: entrega en ≤2 días, incidencias con transportista apuntado y facturación con más de 30 días.
- Entregas calculadas con fulfillments de Shopify, excluyendo salidas de las últimas 48 horas; barras por transportista con al menos 20 envíos y aviso de datos parciales.
- Facturación consulta todo el histórico sin pruebas, independiente del periodo, y muestra antigüedad e importe pendiente registrado.
- Worker: endpoint autenticado de entregas y caché mensual en la tabla existente, con respaldo antiguo si Shopify falla.

## 15/12/2026 — Petición de Valentina (email «STATUS VALENTINA», 14/12)

Commit `57ff628`. Solo front, el worker no cambia.

### 1. Botón «⬇ Descargar CSV» (pestaña Listado)
- Para qué: cotejar las facturas de Amphora más rápido.
- Descarga **lo que se ve en la lista**: filtro de estado + búsqueda + casilla de pruebas.
- Formato pensado para Excel en español: separador `;`, BOM UTF-8, coste con coma decimal.
- Nombre del fichero: `incidencias_<estado>_<AAAA-MM-DD>.csv`.
- Columnas: fecha incidencia, fecha pedido, pedido, pedido duplicado/reenvío, clienta, email, ámbito, tipo,
  transportista, causa, estado, días, gestiona, acción, coste €, CP, zona, productos, razón, observaciones, fecha resolución.
- Seguridad: los textos que empiezan por `= + - @` llevan `'` delante para que Excel no los ejecute como fórmula.
- Código: `csvCelda`, `filasCSV`, `descargarCSV`; la lista visible se guarda en `LISTA_VISTA` dentro de `pintarLista`.
- ⚠️ El CSV lleva nombre y email de clientas. No compartirlo fuera del equipo.

### 2. Filtro «Vivas (sin resolver)» sin «Revisión facturación»
- Antes: «Vivas» = abierta + en gestión + a la espera + revisión facturación.
- Ahora: «Vivas» de la **lista** = abierta + en gestión + a la espera. «Revisión facturación» tiene su propia opción.
- **No cambia** el set `VIVAS`: el KPI «Abiertas ahora», el color de días y el reloj la siguen contando como viva
  (es dinero pendiente de abono del transportista).
- Dato al publicar (15/12): la lista «Vivas» pasa de 46 a 10; 36 en revisión facturación.

### Comprobado
- Página en vivo = commit (huella `shasum` igual).
- Con datos reales y sesión de Cristina, solo lectura: «Vivas» 10 filas y 0 en revisión facturación;
  «Revisión facturación» 36; el CSV sale con cabecera + 10 filas.
- Prueba en Node del CSV: comillas, `;`, saltos de línea, coste con coma y fórmulas neutralizadas.

## 16/12/2026 — Respuesta de Valentina (mismo hilo, 16/12 10:31)

Valentina confirma que el CSV y el filtro funcionan. Pide dos retoques. Solo front.

### 1. Fuera la casilla «Ver pruebas del equipo»
- Era temporal. Las incidencias de prueba (`es_test=1`) ya no se pueden ver en el listado.
- El código que carga `PRUEBAS` sigue, pero no se activa nunca (lee `#fPruebas` con `?.`, que ya no existe).

### 2. CTT en el desplegable de transportista (modal de alta/edición)
- Nueva opción `ctt`, al lado de GLS y CEX. Se guarda como `ctt`, igual que las fichas que ya había con «Otro… ctt».
- `std` incluye `ctt`: al abrir una ficha con `ctt`, sale seleccionado CTT y no «Otro…».
