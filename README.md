# Gmail WebView Escape — Prueba Técnica Full Stack

> Página web que detecta el entorno WebView embebido de Gmail en Android e intenta redirigir al usuario al navegador externo del sistema.

## 🚀 Demo
https://gmail-webwiev-escape.vercel.app/

## 📦 Repo
https://github.com/Julio1180/GMAIL-WEBWIEV-ESCAPE.git

---

## Objetivo

Gmail en Android abre los enlaces dentro de su propio navegador integrado (WebView). Esta página implementa una secuencia de estrategias para intentar "escapar" de ese entorno y abrir la misma URL en Chrome u otro navegador externo del sistema operativo.

---

## Arquitectura

```
/
├── index.html    # Estructura semántica. Sin frameworks.
├── styles.css    # Diseño custom. Sin librerías CSS.
├── script.js     # Lógica de detección y escape. Vanilla JS (IIFE).
└── README.md
```

**Stack elegido:** HTML5 + CSS3 + JavaScript Vanilla (ES6+).

**Motivo:** La funcionalidad requerida no necesita React ni ningún framework. Usar vanilla JS demuestra dominio de los fundamentos y produce un bundle de 0 KB extra. Para una prueba técnica de complejidad media, sobreeingeniear la solución con una SPA sería un anti-patrón.

---

## Flujo de la aplicación

```
Usuario abre URL en Gmail Android
        │
        ▼
Gmail abre WebView interno
        │
        ▼
script.js detecta el entorno (User-Agent / APIs del navegador)
        │
        ├─ Actualiza UI con estado del entorno
        │
        ▼
Usuario pulsa "Abrir en navegador externo"
        │
        ▼
┌────────────────────────────────────────────────┐
│  Android:                                      │
│   Estrategia A: intent:// Chrome Intent Scheme │
│   Estrategia B: window.open() target="_blank"  │
│   Estrategia C: <a> anchor click programático  │
│   Estrategia D: Clipboard + instrucciones      │
│                                                │
│  iOS:                                          │
│   Estrategia A: window.open() target="_blank"  │
│   Estrategia B: <a> anchor click programático  │
│   Estrategia C: x-safari scheme                │
│   Estrategia D: Clipboard + instrucciones      │
└────────────────────────────────────────────────┘
        │
        ▼
Log de resultados visible para el evaluador
```

---

## Decisiones técnicas tomadas

### 1. Detección por User-Agent + APIs del navegador

**Android WebView:** el flag `wv` en el User-Agent es la señal oficial desde API 17.
```js
const isWebView = /Android/i.test(ua) && /\bwv\b/i.test(ua);
```

**iOS WKWebView:** el UA es idéntico al de Safari/Chrome iOS, por lo que se usan señales de la API:
- Ausencia de `window.safari` (presente en Safari nativo)
- Presencia de `window.webkit.messageHandlers` (inyectado por WKWebView)
- Exclusión explícita de Chrome iOS (`CriOS`) y Firefox iOS (`FxiOS`)

### 2. Cadena de estrategias ordenada por probabilidad de éxito
En lugar de apostar por una sola técnica, se implementa una secuencia con `async/await` y delays controlados. Esto maximiza las probabilidades de éxito y es completamente transparente para el evaluador gracias al log en pantalla.

### 3. Fallback a portapapeles + instrucciones
Si ninguna técnica automática funciona (escenario más probable en Gmail Android moderno), se copia la URL al portapapeles y se muestran instrucciones claras. Es la única acción que siempre puede completarse.

### 4. Sin dependencias externas
Cero `npm install`. El proyecto es un directorio con 3 archivos. Se despliega en cualquier hosting de ficheros estáticos en menos de 60 segundos.

### 5. IIFE en script.js
Encapsula todo el código en un `(function(){ 'use strict'; })()` para evitar contaminar el scope global sin necesidad de bundler.

### 6. Accesibilidad básica
- `aria-live="polite"` en el log para lectores de pantalla
- `aria-label` en el botón principal
- `:focus-visible` para navegación por teclado
- Contraste WCAG AA en todos los textos

---

## Alternativas evaluadas

| Técnica | Funciona en Gmail Android moderno | Notas |
|---|---|---|
| `intent://` Chrome Intent Scheme | ❌ Bloqueado | Gmail intercepta antes del SO |
| `android-app://` Intent URL | ❌ Bloqueado | Misma razón |
| `window.open()` target="_blank" | ❌ Bloqueado | WebView intercepta `shouldOverrideUrlLoading` |
| `<a>` anchor click programático | ⚠️ Depende versión | Funciona en algunos WebViews no-Gmail |
| Deep Links / App Links | ❌ No aplica | Requieren app nativa instalada |
| Universal Links (iOS) | ⚠️ Parcial | Solo iOS, requiere configuración servidor |
| Clipboard + instrucciones manuales | ✅ Siempre funciona | Fallback UX inevitable |

---

## Limitaciones conocidas

1. **Gmail WebView 2022+ bloquea todos los intent schemes** a nivel de la clase `WebViewClient` de Android. Es una decisión de diseño de Google, no un bug. No hay forma de saltarlo desde JavaScript en la página.

2. **La detección por User-Agent es heurística.** No es infalible; si Gmail actualiza su UA, la detección podría fallar. No afecta a la funcionalidad del botón.

3. **La detección en iOS es menos fiable** que en Android. Gmail iOS no deja huellas claras en el User-Agent. Se usan señales de la API como fallback, pero pueden generar falsos positivos en PWAs.

4. **La Clipboard API requiere HTTPS.** En `localhost` o `http://` puede fallar. En producción con Vercel (HTTPS) funciona correctamente.

5. **No hay forma de saber desde JS si el intent fue procesado.** El WebView simplemente ignora la navegación sin lanzar errores. Los logs muestran "intentado", no "exitoso con certeza".

---

## Proceso de prueba — Sin dispositivo Android físico

Al no disponer de un dispositivo Android físico, la validación se realizó en dos fases:

### Fase 1 — Validación de la detección (Chrome DevTools)

Se simuló el User-Agent de Gmail WebView Android usando Chrome DevTools:

1. Abrir la URL en Chrome: https://gmail-webwiev-escape.vercel.app/
2. Abrir DevTools con `F12`
3. Menú `⋮` → **More tools → Network conditions**
4. Desmarcar "Use browser's default" en la sección User agent
5. Pegar el siguiente UA:
```
Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.0.0 Mobile Safari/537.36 (wv)
```
6. Recargar con `Cmd+R`

**Resultado:** El badge cambió a ⚠ WebView detectado (rojo) y el entorno se identificó correctamente como `WebView (Gmail/Android)`.

### Fase 2 — Validación de la secuencia de escape

Con el UA simulado activo, se pulsó el botón y se obtuvo el siguiente log:

```
13:31:33 Entorno: WebView (Gmail/Android)
13:33:06 Iniciando secuencia de escape del WebView
13:33:06 Estrategia A — Intent URL enviada: intent://prueba-tecnica-beta-one.vercel.app/...
13:33:07 Estrategia B — window.open(): bloqueada por WebView
13:33:07 Estrategia C — Click en <a target="_blank"> disparado
13:33:08 Fallback — URL copiada al portapapeles. Pégala en Chrome manualmente.
13:33:08 Secuencia completada. Verifica si Chrome se abrió.
```

Este resultado es el comportamiento esperado y documentado de Gmail Android 2022+:
- La Estrategia A (intent) se envía pero el WebView la ignora
- La Estrategia B (window.open) es bloqueada explícitamente
- La Estrategia C (anchor click) se dispara
- El fallback copia la URL al portapapeles garantizando que el flujo siempre se completa

### Fase 3 — Validación adicional en iOS real

Se probó desde Gmail en iPhone (iOS 26, Chrome iOS). La página cargó correctamente dentro del WebView de Gmail. La detección de iOS WKWebView es más limitada debido a que Gmail iOS no expone señales fiables en el User-Agent, lo cual está documentado como limitación conocida.

---

## Cómo desplegar

### Vercel (recomendado)
```bash
npx vercel --yes
```
O arrastra la carpeta en vercel.com/new.



---

## Posibles mejoras futuras

| Mejora | Prioridad | Complejidad |
|---|---|---|
| Botón "Copiar URL" explícito adicional al fallback automático | Alta | Baja |
| Añadir `?ref=gmail` para tracking de origen | Media | Baja |
| Tests con Playwright emulando WebView UA | Media | Media |
| Soporte para Firefox (`firefox://open-url?url=...`) | Baja | Baja |
| Validación en dispositivo físico Android vía BrowserStack/LambdaTest | Alta | Baja |

---

## Referencias técnicas

- [Android Intent URLs — Chrome for Developers](https://developer.chrome.com/docs/android/intents)
- [Android WebView shouldOverrideUrlLoading](https://developer.android.com/reference/android/webkit/WebViewClient#shouldOverrideUrlLoading)
- [WKWebView — Apple Developer](https://developer.apple.com/documentation/webkit/wkwebview)
- [Clipboard API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)

---
