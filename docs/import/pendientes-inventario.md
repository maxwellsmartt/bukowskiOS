# Pendientes del inventario — lista de revisión

Generado del sistema el 2026-11-26 con `scripts/guias/build-pendientes.ts`. **No se edita a mano:** se vuelve a generar.

**177 equipos** tienen algo pendiente, de 412 cargados — 252 pendientes en total, porque un equipo puede tener más de uno.

## Cómo usar esta lista

Está ordenada por **tipo de trabajo**, no por categoría, porque cada bloque es una actividad distinta: leer seriales es una pasada por el almacén, confirmar etiquetas es otra, contar lotes es otra. Dentro de cada bloque van por categoría para poder recorrerlos sin brincar de un estante a otro.

En el app los mismos equipos se encuentran así:

- Buscar el nombre del campo —`serial`, `categoria`, `codigo`— trae los que lo tienen pendiente.
- La columna **Pendiente** de la tabla de equipos dice qué le falta a cada uno.
- La condición `Revisar` ya **no** significa «falta un dato»: significa que hay algo físicamente raro. Son dos cosas distintas y ahora se filtran por separado.

| Trabajo | Equipos |
|---|---|
| Confirmar la etiqueta y asignar el código real | 135 |
| Leer el serial del equipo | 55 |
| Confirmar la categoría | 54 |
| Contar el lote | 4 |
| Confirmar el modelo | 3 |
| Confirmar el nombre | 1 |

---

## Confirmar la etiqueta y asignar el código real

**135 equipos.** Estos equipos entraron con un código provisional (`TMP-...`) porque la hoja no traía uno, o porque el que traía ya estaba en uso por otro equipo. Hay que ver el equipo, leer la etiqueta pegada, y cargar ese número. Si no tiene etiqueta, se le asigna el siguiente libre y se etiqueta.

> No imprimir etiquetas de códigos que empiecen con `TMP-`: son provisionales.

### ABA · Abanicos (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-058` | ABANICO LENUX | — | — |
| ☐ | `TMP-VTR-059` | ABANICO LENUX | — | — |

### ACC · Accesorios (14)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-119` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1323 |
| ☐ | `TMP-VTR-122` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1325 |
| ☐ | `TMP-VTR-104` | CONVERGENT DESIGN 512GB SSD | — | CASE-1070 |
| ☐ | `TMP-VTR-106` | CONVERGENT DESIGN 512GB SSD | — | CASE-1077 |
| ☐ | `20049` | ELGATO STREAMDECK | AL45K2C55196 | — |
| ☐ | `TMP-VTR-039` | ELGATO STREAMDECK | — | CASE-10006 |
| ☐ | `TMP-VTR-095` | SSD MASTER CADDY II | — | CASE-1118 |
| ☐ | `TMP-VTR-097` | SSD MASTER CADDY II | — | CASE-1102 |
| ☐ | `TMP-VTR-099` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-100` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-116` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-117` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-120` | SSD MASTER CADDY II | — | CASE-1325 |
| ☐ | `TMP-DIT-001` | USB A - USB 3.0 | — | — |

### AP · Access points (8)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-027` | RUCKUS R720 | 101903005279 | CASE-1327 |
| ☐ | `TMP-VTR-029` | RUCKUS R720 | 391703008080 | CASE-1414 |
| ☐ | `TMP-VTR-030` | RUCKUS R720 | 351703002242 | CASE-1414 |
| ☐ | `TMP-VTR-031` | STARLINK GEN 1 | — | — |
| ☐ | `TMP-VTR-018` | TERADEK LINK | 5002389 | CASE-1265 |
| ☐ | `TMP-VTR-019` | TERADEK LINK | 5002243 | CASE-1265 |
| ☐ | `TMP-VTR-020` | TERADEK LINK | 5002448 | CASE-1265 |
| ☐ | `TMP-VTR-021` | TERADEK LINK | 5002422 | CASE-1265 |

### AUDIO · Audio (4)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-044` | POWER MUTE | — | CASE-10006 |
| ☐ | `TMP-VTR-037` | SCARLETT 2I2 | — | CASE-10006 |
| ☐ | `TMP-VTR-049` | SCARLETT 2I2 | — | CASE-1406 |
| ☐ | `TMP-VTR-043` | WHIRLWIND SP1X2 | — | CASE-10006 |

### BATT · Baterías (38)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-094` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1118 |
| ☐ | `TMP-VTR-096` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1102 |
| ☐ | `TMP-VTR-098` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1094 |
| ☐ | `TMP-VTR-060` | BATERÍA GOLD MOUNT 150WH | 2025030274 | — |
| ☐ | `TMP-VTR-061` | BATERÍA GOLD MOUNT 150WH | 2025030277 | — |
| ☐ | `TMP-VTR-062` | BATERÍA GOLD MOUNT 150WH | 2025030224 | — |
| ☐ | `TMP-VTR-063` | BATERÍA GOLD MOUNT 150WH | 2025030388 | — |
| ☐ | `TMP-VTR-064` | BATERÍA GOLD MOUNT 150WH | 2025030148 | — |
| ☐ | `TMP-VTR-065` | BATERÍA GOLD MOUNT 150WH | 2025030146 | — |
| ☐ | `TMP-VTR-066` | BATERÍA GOLD MOUNT 150WH | 2025030158 | — |
| ☐ | `TMP-VTR-067` | BATERÍA GOLD MOUNT 150WH | 2025030173 | — |
| ☐ | `TMP-VTR-068` | BATERÍA GOLD MOUNT 150WH | 2025030166 | — |
| ☐ | `TMP-VTR-069` | BATERÍA GOLD MOUNT 150WH | 2025030268 | — |
| ☐ | `TMP-VTR-070` | BATERÍA GOLD MOUNT 150WH | 2025030278 | — |
| ☐ | `TMP-VTR-071` | BATERÍA GOLD MOUNT 150WH | 2025030234 | — |
| ☐ | `TMP-VTR-072` | BATERÍA GOLD MOUNT 150WH | 2025030280 | — |
| ☐ | `TMP-VTR-073` | BATERÍA GOLD MOUNT 150WH | 2025030229 | — |
| ☐ | `TMP-VTR-074` | BATERÍA GOLD MOUNT 150WH | 2025030373 | — |
| ☐ | `TMP-VTR-075` | BATERÍA GOLD MOUNT 150WH | 2025030168 | — |
| ☐ | `TMP-VTR-076` | BATERÍA GOLD MOUNT 150WH | 2025030261 | — |
| ☐ | `TMP-VTR-077` | BATERÍA GOLD MOUNT 150WH | 2025030325 | — |
| ☐ | `TMP-VTR-078` | BATERÍA GOLD MOUNT 150WH | 2025030244 | — |
| ☐ | `TMP-VTR-079` | BATERÍA GOLD MOUNT 150WH | 2025030306 | — |
| ☐ | `TMP-VTR-080` | BATERÍA GOLD MOUNT 150WH | 2025030180 | — |
| ☐ | `TMP-VTR-081` | BATERÍA GOLD MOUNT 150WH | 2025030262 | — |
| ☐ | `TMP-VTR-082` | BATERÍA GOLD MOUNT 150WH | 2025030396 | — |
| ☐ | `TMP-VTR-083` | BATERÍA GOLD MOUNT 150WH | 2025030354 | — |
| ☐ | `TMP-VTR-084` | BATERÍA GOLD MOUNT 150WH | 2025030320 | — |
| ☐ | `TMP-VTR-085` | BATERÍA GOLD MOUNT 150WH | 2025030336 | — |
| ☐ | `TMP-VTR-086` | BATERÍA GOLD MOUNT 150WH | 2025030228 | — |
| ☐ | `TMP-VTR-087` | BATERÍA GOLD MOUNT 150WH | 2025030358 | — |
| ☐ | `TMP-VTR-088` | BATERÍA GOLD MOUNT 150WH | 2025030333 | — |
| ☐ | `TMP-VTR-089` | BATERÍA GOLD MOUNT 150WH | 2025030289 | — |
| ☐ | `TMP-VTR-090` | BATERÍA RYOBI ONE + 18V LITHIUM 4AH P102 | CS21181N420494 | CASE-1309 |
| ☐ | `TMP-VTR-057` | BATERÍA RYOBI P102 | — | — |
| ☐ | `TMP-VTR-091` | CARGADOR WATSON PRO | 2024100844 | — |
| ☐ | `TMP-VTR-092` | UPS FORZA POWER TECH 1000VA/600W | 251242501357 | — |
| ☐ | `TMP-VTR-093` | UPS FORZA POWER TECH 1000VA/600W | 251242501349 | — |

### CAR · Carros (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-133` | CARRO PROAIM 32’ | — | — |

### COM · Cómputo (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-034` | LAPTOP DE DATA H | JYJR042VQP | — |

### DOCK · Docks (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-054` | OWC THUNDERBOLT 3 DOCK | — | CASE-1406 |
| ☐ | `TMP-VTR-046` | TREBLET MAC MINI DOCK | — | CASE-10006 |

### ENC · Encoders (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-016` | TERADEK SERV PRO | 65404472 | CASE-1265 |
| ☐ | `TMP-VTR-017` | TERADEK SERV PRO | 65404506 | CASE-1265 |

### GRIP · Grip (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-113` | MATTHEWS MONITOR MOUNT FOR BABY (5/8") SPIGOT | — | CASE-1421 |

### MANT · Mantenimiento (5)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-025` | LINTERNA | — | — |
| ☐ | `TMP-VTR-026` | LINTERNA | — | — |
| ☐ | `TMP-VTR-024` | RYOBI R18PI-0 COMPRESSOR | — | — |
| ☐ | `TMP-VTR-022` | RYOBI RCF18-0 FAN | — | — |
| ☐ | `TMP-VTR-023` | RYOBI RHV18-0 VACCUMN | — | — |

### MON · Monitores (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-045` | LILLIPUT 8X2" 1RU RACKMOUNT MONITORS | — | CASE-10006 |
| ☐ | `20058` | SMALLHD OLED 22" | 22AS202200005 | CASE-1418 |

### REC · Grabadores (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-001` | APOLLO 7" | — | CASE-1449 |
| ☐ | `TMP-VTR-002` | APOLLO 7" | — | CASE-1453 |

### RIG · Rigs (20)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-112` | MONITOR HANDLE VESA COMPILANT INOVATIV | — | CASE-1421 |
| ☐ | `TMP-VTR-123` | SMALLRIG ARTICULATING ARM | — | CASE-1174 |
| ☐ | `TMP-VTR-124` | SMALLRIG ARTICULATING ARM | — | CASE-1157 |
| ☐ | `TMP-VTR-125` | SMALLRIG ARTICULATING ARM | — | CASE-1142 |
| ☐ | `TMP-VTR-126` | SMALLRIG ARTICULATING ARM | — | CASE-1126 |
| ☐ | `TMP-VTR-114` | SMALLRIG ATOMX CAGE | — | CASE-1319 |
| ☐ | `TMP-VTR-115` | SMALLRIG ATOMX CAGE | — | CASE-1321 |
| ☐ | `TMP-VTR-118` | SMALLRIG ATOMX CAGE | — | CASE-1323 |
| ☐ | `TMP-VTR-121` | SMALLRIG ATOMX CAGE | — | CASE-1325 |
| ☐ | `TMP-VTR-101` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1449 |
| ☐ | `TMP-VTR-102` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1453 |
| ☐ | `TMP-VTR-103` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1070 |
| ☐ | `TMP-VTR-105` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1077 |
| ☐ | `TMP-VTR-107` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1198 |
| ☐ | `TMP-VTR-108` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1185 |
| ☐ | `TMP-VTR-109` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1192 |
| ☐ | `TMP-VTR-110` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1211 |
| ☐ | `TMP-VTR-111` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1204 |
| ☐ | `TMP-VTR-127` | WOODEN CAMERA MONITOR MOUNT | — | — |
| ☐ | `TMP-VTR-128` | WOODEN CAMERA MONITOR MOUNT | — | — |

### RX · Receptores (9)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-013` | TERADEK BOLT 1000XT RX | 196702887 | CASE-1217 |
| ☐ | `TMP-VTR-015` | TERADEK BOLT 1000XT RX | 196701938 | — |
| ☐ | `TMP-VTR-008` | TERADEK BOLT 4K LT MAX RX | 222205747 | — |
| ☐ | `TMP-VTR-009` | TERADEK BOLT 4K LT MAX RX | 221200688 | — |
| ☐ | `TMP-VTR-010` | TERADEK BOLT 4K LT MAX RX | 221206762 | — |
| ☐ | `TMP-VTR-011` | TERADEK BOLT 4K LT MAX RX | — | — |
| ☐ | `TMP-VTR-004` | TERADEK BOLT 4K MAX RX | 212200962 | CASE-1157 |
| ☐ | `TMP-VTR-005` | TERADEK BOLT 4K MAX RX | 212200963 | CASE-1157 |
| ☐ | `TMP-VTR-006` | TERADEK BOLT 4K MAX RX | 222208578 | CASE-1157 |

### SWITCH · Switches (3)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-055` | NETGEAR 4 PORT ETHERNET SWITCH | — | CASE-1406 |
| ☐ | `TMP-VTR-038` | NETGEAR POE+ ETHERNET 10 PORT SWITCH | — | CASE-10006 |
| ☐ | `TMP-VTR-028` | NETGEAR POE+ SWITCH 8 PORTS | 77D155DMD04AF | CASE-1327 |

### TX · Transmisores (4)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-012` | TERADEK BOLT 1000XT TX | 196602164 | CASE-1217 |
| ☐ | `TMP-VTR-014` | TERADEK BOLT 1000XT TX | 196601449 | — |
| ☐ | `TMP-VTR-007` | TERADEK BOLT 4K LT MAX TX | 222106234 | — |
| ☐ | `TMP-VTR-003` | TERADEK BOLT 4K MAX TX | 212100559 | CASE-1157 |

### VIDEO · Video (17)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-053` | AJA GEN10 | — | CASE-1406 |
| ☐ | `TMP-VTR-047` | AJA IOXT | — | CASE-1406 |
| ☐ | `TMP-VTR-048` | AJA IOXT | — | CASE-1406 |
| ☐ | `TMP-VTR-130` | BM DECKLINK | — | — |
| ☐ | `TMP-VTR-132` | BM DECKLINK | — | — |
| ☐ | `TMP-VTR-042` | BM MULTIVIEW | — | CASE-10006 |
| ☐ | `TMP-VTR-129` | BM VIDEOHUB 12X12 | — | — |
| ☐ | `TMP-VTR-131` | BM VIDEOHUB 12X12 | — | — |
| ☐ | `TMP-VTR-050` | BM VIDEOHUB 20X20 | — | CASE-1406 |
| ☐ | `TMP-VTR-040` | BM VIDEOHUB 40X40 | — | CASE-10006 |
| ☐ | `TMP-VTR-041` | DECIMATOR QUAD | — | CASE-10006 |
| ☐ | `TMP-VTR-052` | DECIMATOR QUAD | — | CASE-1406 |
| ☐ | `TMP-VTR-035` | DELTACAST 3G | — | CASE-10006 |
| ☐ | `TMP-VTR-032` | FREAKSHOW DIGITAL AMPLIFIER | — | CASE-DEFINIR |
| ☐ | `TMP-VTR-033` | FREAKSHOW DIGITAL AMPLIFIER | — | CASE-DEFINIR |
| ☐ | `TMP-VTR-051` | QOD+ | — | CASE-1406 |
| ☐ | `TMP-VTR-036` | THUNDERFACE DUO | — | CASE-10006 |

---

## Leer el serial del equipo

**55 equipos.** Entraron sin serial, o con uno que estaba repetido en varias filas de la hoja (el caso del `13DS222570029`, que aparecía en 12 equipos de 5 modelos distintos). Hay que leerlo del equipo físico, uno por uno. Si de verdad no tiene serial visible, se marca N/A y queda cerrado.

### ACC · Accesorios (12)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-119` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1323 |
| ☐ | `TMP-VTR-122` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1325 |
| ☐ | `TMP-VTR-104` | CONVERGENT DESIGN 512GB SSD | — | CASE-1070 |
| ☐ | `TMP-VTR-106` | CONVERGENT DESIGN 512GB SSD | — | CASE-1077 |
| ☐ | `2385` | LW-400 | SUYZ390239H | — |
| ☐ | `TMP-VTR-095` | SSD MASTER CADDY II | — | CASE-1118 |
| ☐ | `TMP-VTR-097` | SSD MASTER CADDY II | — | CASE-1102 |
| ☐ | `TMP-VTR-099` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-100` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-116` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-117` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-120` | SSD MASTER CADDY II | — | CASE-1325 |

### BATT · Baterías (3)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-094` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1118 |
| ☐ | `TMP-VTR-096` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1102 |
| ☐ | `TMP-VTR-098` | ATOMOS BATTWING DUAL BATTERY PLATE ADAPTER | — | CASE-1094 |

### CAR · Carros (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-133` | CARRO PROAIM 32’ | — | — |

### GRIP · Grip (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-113` | MATTHEWS MONITOR MOUNT FOR BABY (5/8") SPIGOT | — | CASE-1421 |

### IPAD · iPads (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `20370` | IPAD #2 | — | — |

### MON · Monitores (6)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `20173` | SMALLHD 702" TOUCH | — | CASE-1211 |
| ☐ | `20174` | SMALLHD 702" TOUCH | — | CASE-1198 |
| ☐ | `20175` | SMALLHD 702" TOUCH | — | CASE-1204 |
| ☐ | `20177` | SMALLHD 702" TOUCH | — | CASE-1192 |
| ☐ | `20180` | SMALLHD 702" TOUCH | — | CASE-1185 |
| ☐ | `20182` | SMALLHD CINE 13" | — | CASE-1089 |

### REC · Grabadores (7)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-001` | APOLLO 7" | — | CASE-1449 |
| ☐ | `TMP-VTR-002` | APOLLO 7" | — | CASE-1453 |
| ☐ | `20111` | ATOMOS SUMO 19" | — | CASE-1118 |
| ☐ | `20122` | ATOMOS SUMO 19" | — | CASE-1094 |
| ☐ | `20125` | ATOMOS SUMO 19" | — | CASE-1102 |
| ☐ | `20172` | ODYSSEY 7Q" | — | CASE-1077 |
| ☐ | `20376` | ODYSSEY 7Q" | — | CASE-1070 |

### RIG · Rigs (20)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-112` | MONITOR HANDLE VESA COMPILANT INOVATIV | — | CASE-1421 |
| ☐ | `TMP-VTR-123` | SMALLRIG ARTICULATING ARM | — | CASE-1174 |
| ☐ | `TMP-VTR-124` | SMALLRIG ARTICULATING ARM | — | CASE-1157 |
| ☐ | `TMP-VTR-125` | SMALLRIG ARTICULATING ARM | — | CASE-1142 |
| ☐ | `TMP-VTR-126` | SMALLRIG ARTICULATING ARM | — | CASE-1126 |
| ☐ | `TMP-VTR-114` | SMALLRIG ATOMX CAGE | — | CASE-1319 |
| ☐ | `TMP-VTR-115` | SMALLRIG ATOMX CAGE | — | CASE-1321 |
| ☐ | `TMP-VTR-118` | SMALLRIG ATOMX CAGE | — | CASE-1323 |
| ☐ | `TMP-VTR-121` | SMALLRIG ATOMX CAGE | — | CASE-1325 |
| ☐ | `TMP-VTR-101` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1449 |
| ☐ | `TMP-VTR-102` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1453 |
| ☐ | `TMP-VTR-103` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1070 |
| ☐ | `TMP-VTR-105` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1077 |
| ☐ | `TMP-VTR-107` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1198 |
| ☐ | `TMP-VTR-108` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1185 |
| ☐ | `TMP-VTR-109` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1192 |
| ☐ | `TMP-VTR-110` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1211 |
| ☐ | `TMP-VTR-111` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1204 |
| ☐ | `TMP-VTR-127` | WOODEN CAMERA MONITOR MOUNT | — | — |
| ☐ | `TMP-VTR-128` | WOODEN CAMERA MONITOR MOUNT | — | — |

### VIDEO · Video (4)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-130` | BM DECKLINK | — | — |
| ☐ | `TMP-VTR-132` | BM DECKLINK | — | — |
| ☐ | `TMP-VTR-129` | BM VIDEOHUB 12X12 | — | — |
| ☐ | `TMP-VTR-131` | BM VIDEOHUB 12X12 | — | — |

---

## Confirmar la categoría

**54 equipos.** La hoja no traía categoría y se infirió por el nombre. Hay que confirmar que la que quedó es la correcta. Se puede hacer desde la pantalla, sin tener el equipo en la mano.

### ACC · Accesorios (20)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `20069` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1321 |
| ☐ | `20074` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1319 |
| ☐ | `TMP-VTR-119` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1323 |
| ☐ | `TMP-VTR-122` | ANDYCINE LUNCHBOX M-SATA MASTER CADDY | — | CASE-1325 |
| ☐ | `20059` | ATOMX SDI 01 | K6A94SDI57H69 | CASE-1321 |
| ☐ | `20060` | ATOMX SDI 01 | K6A94SDI58D43 | CASE-1323 |
| ☐ | `20061` | ATOMX SDI 01 | K6A94SDI58D47 | CASE-1325 |
| ☐ | `20065` | ATOMX SDI 01 | K6A94SDI58D36 | CASE-1319 |
| ☐ | `TMP-VTR-104` | CONVERGENT DESIGN 512GB SSD | — | CASE-1070 |
| ☐ | `TMP-VTR-106` | CONVERGENT DESIGN 512GB SSD | — | CASE-1077 |
| ☐ | `1900` | REGLETA IKEA BLANCA | — | — |
| ☐ | `20089` | SAMSUNG 1TB SSD | — | CASE-1453 |
| ☐ | `20090` | SAMSUNG 1TB SSD | — | CASE-1449 |
| ☐ | `TMP-VTR-095` | SSD MASTER CADDY II | — | CASE-1118 |
| ☐ | `TMP-VTR-097` | SSD MASTER CADDY II | — | CASE-1102 |
| ☐ | `TMP-VTR-099` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-100` | SSD MASTER CADDY II | — | CASE-1094 |
| ☐ | `TMP-VTR-116` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-117` | SSD MASTER CADDY II | — | CASE-1323 |
| ☐ | `TMP-VTR-120` | SSD MASTER CADDY II | — | CASE-1325 |

### BATT · Baterías (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `1393` | UPS CYBER POWER 1500VA AVR | CD1MU2002774 | — |

### BNC · Cables BNC (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `1342` | BARRILITOS | — | — |

### GRIP · Grip (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-113` | MATTHEWS MONITOR MOUNT FOR BABY (5/8") SPIGOT | — | CASE-1421 |
| ☐ | `1876` | PIN INDIVIDUAL | — | — |

### RIG · Rigs (20)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-112` | MONITOR HANDLE VESA COMPILANT INOVATIV | — | CASE-1421 |
| ☐ | `TMP-VTR-123` | SMALLRIG ARTICULATING ARM | — | CASE-1174 |
| ☐ | `TMP-VTR-124` | SMALLRIG ARTICULATING ARM | — | CASE-1157 |
| ☐ | `TMP-VTR-125` | SMALLRIG ARTICULATING ARM | — | CASE-1142 |
| ☐ | `TMP-VTR-126` | SMALLRIG ARTICULATING ARM | — | CASE-1126 |
| ☐ | `TMP-VTR-114` | SMALLRIG ATOMX CAGE | — | CASE-1319 |
| ☐ | `TMP-VTR-115` | SMALLRIG ATOMX CAGE | — | CASE-1321 |
| ☐ | `TMP-VTR-118` | SMALLRIG ATOMX CAGE | — | CASE-1323 |
| ☐ | `TMP-VTR-121` | SMALLRIG ATOMX CAGE | — | CASE-1325 |
| ☐ | `TMP-VTR-101` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1449 |
| ☐ | `TMP-VTR-102` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1453 |
| ☐ | `TMP-VTR-103` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1070 |
| ☐ | `TMP-VTR-105` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1077 |
| ☐ | `TMP-VTR-107` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1198 |
| ☐ | `TMP-VTR-108` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1185 |
| ☐ | `TMP-VTR-109` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1192 |
| ☐ | `TMP-VTR-110` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1211 |
| ☐ | `TMP-VTR-111` | WOODEN CAMERA DIRECTORS MONITOR CAGE V3 | — | CASE-1204 |
| ☐ | `TMP-VTR-127` | WOODEN CAMERA MONITOR MOUNT | — | — |
| ☐ | `TMP-VTR-128` | WOODEN CAMERA MONITOR MOUNT | — | — |

### RX · Receptores (6)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `20055` | TERADEK 1500 | 72ES220330459 | CASE-1204 |
| ☐ | `20178` | TERADEK 1500 | 0223902327 | CASE-1192 |
| ☐ | `20181` | TERADEK 1500 | 0223901606 | CASE-1185 |
| ☐ | `20176` | TERADEK 750 MODULE | 0213900201 | — |
| ☐ | `20179` | TERADEK 750 MODULE | 0213901768 | — |
| ☐ | `20165` | TERADEK BOLT 6 1500 MODULE RX | 0229900822 | — |

### VIDEO · Video (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `20141` | FREAKSHOW 2X4 12G | — | — |
| ☐ | `20151` | FREAKSHOW 2X4 12G | — | — |

### VTR · VTR (2)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `1408` | MODULO DIA 02 | — | — |
| ☐ | `1407` | MODULO DIT 01 | — | — |

---

## Contar el lote

**4 equipos.** Son lotes donde la cantidad de la hoja no cuadraba o no estaba. Hay que contarlos físicamente.

### ACC · Accesorios (3)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `1458` | THUNDERBOLT 2 CABLE | — | — |
| ☐ | `2150` | THUNDERBOLT 2 TO 3 ADAPTER | — | — |
| ☐ | `2376` | THUNDERBOLT 3 CABLE | — | — |

### HUB · Hubs (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `2178` | SATECHI HUB | — | — |

---

## Confirmar el modelo

**3 equipos.** Falta el modelo, o el que trae la hoja no corresponde al equipo. Se lee del equipo, no de la caja.

### COM · Cómputo (3)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `TMP-VTR-034` | LAPTOP DE DATA H | JYJR042VQP | — |
| ☐ | `1293` | LAPTOP DE QTAKE G | FL99N9H3JL | — |
| ☐ | `1301` | LAPTOP LENOVO | PF3P1HHB | — |

---

## Confirmar el nombre

**1 equipos.** El nombre de la hoja era genérico o ambiguo. Con la marca y el modelo correctos, el app lo arma solo.

### BATT · Baterías (1)

| | Código | Equipo | Serial | Case |
|---|---|---|---|---|
| ☐ | `1891` | ADAPTADORES DE VM A GM | — | — |

