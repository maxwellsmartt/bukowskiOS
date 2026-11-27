# Las guías del almacén

Dos piezas impresas, y un script que las genera.

| Pieza | Formato | Para qué |
|---|---|---|
| `afiche-almacen.pdf` | A3, una cara | Pegado en la pared. Se lee de pie, a un metro, con las manos ocupadas. |
| `referencia-inventario.pdf` | A4, dos caras | En el clipboard. Es la que se llevan. Aquí van las tablas. |

## Cómo se regeneran

```bash
# 1. Lee del app los valores que las guías imprimen
python3 -I scripts/guias/README-run.py  # (o los dos comandos de abajo)
```

En concreto, con la receta de esbuild + Electron que usan todos los scripts:

```bash
./node_modules/.pnpm/node_modules/.bin/esbuild scripts/guias/build-guia-data.ts \
  --bundle --platform=node --format=cjs --target=node20 \
  --external:electron --external:node:sqlite --external:better-sqlite3-multiple-ciphers \
  --external:pdfkit --external:keytar \
  --define:import.meta.url=__IMPORT_META_URL__ \
  --banner:js='const __IMPORT_META_URL__ = require("url").pathToFileURL(__filename).href;' \
  --outfile=apps/desktop/tmp-guia-data.cjs \
  && (cd apps/desktop && ./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron tmp-guia-data.cjs)
```

Después lo mismo con `scripts/guias/render-guias.ts` → `tmp-render-guias.cjs`.
Los PDF salen en `~/Desktop/guias-inventario/`, junto al HTML que los generó.

## Por qué hay un script y no un documento

Este es el arreglo del peor error de la auditoría de noviembre. La referencia
rápida de agosto prometía «el nombre en negrita es cómo lo muestra el app» y
estaba equivocada en **seis de once** etiquetas de estado: decía «En almacén»
donde el app dice **Disponible**, «Fuera» donde dice **En uso**, y listaba
`ready` como valor guardado cuando el código nunca usó esa palabra.

No fue descuido. Los valores se transcribieron a mano una vez, en agosto, y el
app siguió cambiando. Un documento con datos copiados a mano se desactualiza
siempre; la única pregunta es cuándo te enteras.

Entonces: **lo que es un hecho del sistema se lee del sistema.**

| Dato | De dónde sale |
|---|---|
| Las etiquetas de condición, custodia y propiedad | `apps/desktop/src/i18n/locales/es.json` |
| Los valores guardados | El código que los escribe (`assetMutationService`, `deriveCustodyStatus`) |
| Las categorías y cuántos equipos tiene cada una | La base |
| Cases, kits, ubicaciones, departamentos | La base |
| Qué significa un case y qué un kit | Las mismas cadenas que el app muestra en el editor |

Lo que sigue escrito a mano es lo que de verdad es redacción: las reglas, el
árbol de decisión, los criterios, lo que nunca se hace.

## El color

El color codifica, no decora, y es **el mismo color que el técnico ve en
pantalla**, para que lo aprenda una vez:

| | Token del app | Impresión | Significa |
|---|---|---|---|
| Verde | `--accent-success` `#6ea987` | `#2f7d55` | Bueno · Disponible · está bien |
| Ámbar | `--accent-warning` `#c89a56` | `#9a6a16` | Revisar · En uso · atención |
| Rojo | `--accent-critical` `#d27070` | `#b23c3c` | Dañado · Retirado · no se usa |
| Azul | `--accent-info` `#9fb2c7` | `#3f648f` | Asignado · informativo |

Los tokens del app están calibrados para pantalla oscura y en papel quedan
lavados, así que cada uno se sube de saturación manteniendo el mismo tono.

## Antes de imprimir

- Correr el generador, para que los números sean los de hoy.
- La hoja tiene que salir en **exactamente dos páginas**. Si sale en tres, algo
  creció: hay que apretar la cara 2, no dejarla en tres.
- El afiche es A3. En A4 el árbol de decisión deja de leerse a un metro, que es
  su único trabajo.

## Otros scripts que usan la misma receta

| Script | Para qué |
|---|---|
| `scripts/categorias/add-gastables-repuestos.ts` | Agrega las categorías GAST y REP a la base real, por el servicio de catálogo, para que la fila de sync salga en la misma transacción. |
| `scripts/verify/verify-prepilot-changes.ts` | Corre las migraciones como lo hace la app al arrancar y ejercita contra la base real todas las lecturas que tocó un cambio. No escribe nada. Existe por el bug de noviembre: typecheck y 503 pruebas en verde, y la lista de equipos reventó en la primera llamada real. |
