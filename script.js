/**
 * script.js
 * ─────────────────────────────────────────────────────────────────
 * Objetivo: detectar si la página corre dentro del WebView embebido
 * de Gmail (Android) y ofrecer un mecanismo para abrirla en el
 * navegador externo del sistema (Chrome u otro).
 *
 * Estrategias evaluadas (de mayor a menor efectividad):
 *
 * 1. Intent URL  →  android-app://com.android.chrome/https/<url>
 *    Abre explícitamente Chrome. Requiere que Chrome esté instalado.
 *    NO funciona desde todos los WebViews: muchos bloquean intents arbitrarios.
 *
 * 2. Chrome Intent Scheme  →  intent://<host>#Intent;scheme=https;...;end
 *    Estándar de Chrome para lanzar actividades Android desde una URL.
 *    Es la técnica más documentada, pero Gmail WebView la BLOQUEA en
 *    versiones modernas (2022+) por política de seguridad de Google.
 *
 * 3. window.open() con target="_blank"
 *    En WebViews modernos (AndroidX WebView con Safe Browsing) abre
 *    el enlace en el navegador externo si el WebView no intercepta
 *    el evento shouldOverrideUrlLoading. Gmail SÍ lo intercepta.
 *
 * 4. Deep Links / App Links (https:// con Digital Asset Links)
 *    Requieren configuración del servidor (.well-known/assetlinks.json)
 *    y una app nativa registrada. No aplica para una web estática.
 *
 * 5. Universal Links (iOS)
 *    Concepto equivalente en iOS. Fuera de scope en este caso.
 *
 * 6. window.location.href  →  asignación directa
 *    Dentro del mismo WebView → no escapa. No sirve por sí solo.
 *
 * 7. Detección de WebView + copia al portapapeles + instrucciones
 *    Fallback UX: si ninguna estrategia técnica funciona, informar
 *    al usuario y facilitarle la acción manual.
 *
 * CONCLUSIÓN TÉCNICA:
 * Gmail Android (2022+) ejecuta un WebView Android personalizado que:
 *   - Bloquea intent:// URLs por política de seguridad.
 *   - Intercepta window.open() impidiendo que salga al sistema.
 *   - No expone APIs de apertura externa al JavaScript de la página.
 *
 * La estrategia más sólida es una cadena de intentos ordenada por
 * probabilidad de éxito, con fallback robusto a instrucciones manuales.
 * ─────────────────────────────────────────────────────────────────
 */

(function () {
  'use strict';

  // ── Constantes ──────────────────────────────────────────────────

  /** URL canónica de la propia página. Se construye dinámicamente. */
  const PAGE_URL = window.location.href;

  /**
   * Prefijo para el Intent Scheme de Chrome.
   * Documentación: https://developer.chrome.com/docs/android/intents
   * Sintaxis: intent://<host><path>#Intent;scheme=<scheme>;package=<pkg>;end
   */
  const CHROME_PKG = 'com.android.chrome';

  // ── Utilidades de detección ─────────────────────────────────────

  /**
   * Detecta si el User-Agent corresponde a un WebView Android.
   *
   * Señales conocidas:
   *  - "wv"  → flag oficial de Android WebView desde API 17
   *  - "Version/X.X"  → Chrome en WebView incluye este token
   *  - Ausencia de "Chrome" puro sin "wv"
   *
   * LIMITACIÓN: el UA puede ser falsificado; es heurístico, no definitivo.
   */
  function isAndroidWebView() {
    const ua = navigator.userAgent;
    const isAndroid = /Android/i.test(ua);
    const hasWebViewFlag = /\bwv\b/i.test(ua);

    // Gmail WebView suele incluir el flag "wv" explícito
    return isAndroid && hasWebViewFlag;
  }

  /**
   * Detecta señales adicionales del WebView de Gmail específicamente.
   * Gmail puede no añadir siempre "wv", pero sí omite ciertos tokens.
   */
  function isGmailWebView() {
    const ua = navigator.userAgent;
    // Gmail Android no suele incluir "GSA" (Google Search App) pero sí el flag wv
    // Adicionalmente chequeamos la ausencia de características de browser completo
    const lacksChromeBrowser = !/Chrome\/[\d]+/.test(ua) ||
                               (/Chrome\/[\d]+/.test(ua) && /\bwv\b/i.test(ua));
    return /Android/i.test(ua) && lacksChromeBrowser;
  }

  /**
   * Determina el entorno con la máxima información disponible.
   * @returns {{ name: string, isWebView: boolean, isAndroid: boolean }}
   */
  function detectEnvironment() {
    const ua = navigator.userAgent;
    const isAndroid = /Android/i.test(ua);
    const isIOS     = /iPhone|iPad|iPod/i.test(ua);
    const isWebView = isAndroidWebView() || isGmailWebView();

    if (isWebView)  return { name: 'WebView (Gmail/Android)', isWebView: true,  isAndroid: true };
    if (isAndroid)  return { name: 'Android Chrome',          isWebView: false, isAndroid: true };
    if (isIOS)      return { name: 'iOS Safari/App',          isWebView: false, isAndroid: false };
    return             { name: 'Navegador de escritorio',  isWebView: false, isAndroid: false };
  }

  // ── Estrategias de escape ────────────────────────────────────────

  /**
   * ESTRATEGIA A — Chrome Intent Scheme
   *
   * Construye una URL con el esquema `intent://` que instruye al sistema
   * Android a abrir la URL en Chrome. Es la técnica recomendada por
   * Google para lanzar Chrome desde otra aplicación via URL.
   *
   * REALIDAD en 2024: Gmail WebView intercepta y BLOQUEA esta URL
   * antes de que llegue al sistema operativo. Se intenta de todas formas
   * porque en algunas versiones antiguas sí funciona.
   */
  function tryIntentScheme() {
    const url = new URL(PAGE_URL);
    // Sintaxis oficial: intent://<authority><path>#Intent;scheme=<s>;package=<pkg>;end
    const intentUrl =
      `intent://${url.host}${url.pathname}${url.search}` +
      `#Intent;scheme=${url.protocol.replace(':', '')};` +
      `package=${CHROME_PKG};` +
      `S.browser_fallback_url=${encodeURIComponent(PAGE_URL)};` +
      `end`;

    window.location.href = intentUrl;
    return intentUrl;
  }

  /**
   * ESTRATEGIA B — window.open() con target="_blank"
   *
   * En algunos WebViews que no interceptan shouldOverrideUrlLoading,
   * abrir una nueva ventana puede delegar al navegador del sistema.
   * Gmail lo bloquea, pero vale la pena intentarlo como segundo paso.
   */
  function tryWindowOpen() {
    const win = window.open(PAGE_URL, '_blank', 'noopener,noreferrer');
    // Si el WebView bloqueó la apertura, win será null
    return win !== null && win !== undefined;
  }

  /**
   * ESTRATEGIA C — Enlace <a> con target="_blank" + click programático
   *
   * Crea un anchor, lo inserta temporalmente en el DOM y simula un click.
   * Algunos WebViews tratan diferente los clicks "nativos" en enlaces
   * vs las asignaciones a window.location.
   */
  function tryAnchorClick() {
    const a = document.createElement('a');
    a.href   = PAGE_URL;
    a.target = '_blank';
    a.rel    = 'noopener noreferrer';
    // Necesita estar en el DOM para que el click sea válido en todos los browsers
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /**
   * ESTRATEGIA D — Portapapeles + instrucciones manuales (fallback final)
   *
   * Si ninguna estrategia técnica funciona, la mejor UX es:
   * 1. Copiar la URL al portapapeles automáticamente.
   * 2. Mostrar instrucciones claras paso a paso.
   *
   * Esto no "escapa" del WebView automáticamente, pero completa el flujo
   * con la menor fricción posible para el usuario.
   */
  async function tryClipboardFallback() {
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(PAGE_URL);
        copied = true;
      }
    } catch (_) {
      // La Clipboard API puede estar restringida en WebViews sin HTTPS o sin gesto de usuario
      copied = false;
    }

    // Fallback de copiado vía execCommand (obsoleto pero amplio soporte en WebViews viejos)
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = PAGE_URL;
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_) {
        copied = false;
      }
    }

    return copied;
  }

  // ── Orquestador principal ────────────────────────────────────────

  /**
   * Ejecuta la cadena de estrategias en orden.
   * Cada intento queda registrado en el log visible para el evaluador.
   *
   * La lógica de "éxito" es difícil de medir desde JavaScript porque
   * el WebView no lanza excepciones al bloquear un intent; simplemente
   * ignora la navegación. Por eso registramos "intentado" y confiamos
   * en el fallback como red de seguridad.
   */
  async function attemptEscape() {
    const btn = document.getElementById('open-btn');
    btn.disabled = true;
    btn.querySelector('.btn-text').textContent = 'Intentando…';

    log('info', 'Iniciando secuencia de escape del WebView');

    // Intento A: Intent Scheme
    const intentUrl = tryIntentScheme();
    log('info', `Estrategia A — Intent URL enviada: ${intentUrl.substring(0, 80)}…`);

    // Esperamos 800ms: si el sistema respondió al intent, el usuario ya habrá salido.
    // Si no, continuamos con los siguientes intentos.
    await delay(800);

    // Intento B: window.open
    const opened = tryWindowOpen();
    log(opened ? 'ok' : 'err', `Estrategia B — window.open(): ${opened ? 'ventana creada' : 'bloqueada por WebView'}`);

    await delay(400);

    // Intento C: Anchor click
    tryAnchorClick();
    log('info', 'Estrategia C — Click en <a target="_blank"> disparado');

    await delay(600);

    // Intento D: Clipboard fallback
    const copied = await tryClipboardFallback();
    if (copied) {
      log('ok', 'Fallback — URL copiada al portapapeles. Pégala en Chrome manualmente.');
      updateHint('✅ URL copiada. Abre Chrome y pégala en la barra de direcciones.');
    } else {
      log('err', 'Fallback — No se pudo copiar al portapapeles (sin permiso o sin gesto previo).');
      updateHint(`Copia esta URL manualmente: ${PAGE_URL}`);
    }

    log('info', 'Secuencia completada. Verifica si Chrome se abrió.');

    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Reintentar';
  }

  // ── Helpers de UI ────────────────────────────────────────────────

  /** Pequeña promesa de delay para secuenciar intentos. */
  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Añade una entrada al log visible.
   * @param {'ok'|'err'|'info'} type
   * @param {string} msg
   */
  function log(type, msg) {
    const list = document.getElementById('log-list');
    const li   = document.createElement('li');
    li.className = `log-entry ${type}`;

    const time = new Date().toLocaleTimeString('es-ES', { hour12: false });
    li.innerHTML = `
      <span class="log-time">${time}</span>
      <span class="log-msg">${escapeHtml(msg)}</span>
    `;
    list.appendChild(li);
    // Auto-scroll al último log
    li.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /** Actualiza el texto de ayuda bajo el botón. */
  function updateHint(text) {
    document.getElementById('hint-text').textContent = text;
  }

  /** Escapa HTML para evitar XSS al insertar strings en innerHTML. */
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Inicialización ───────────────────────────────────────────────

  function init() {
    const env = detectEnvironment();

    // Actualizar badge de entorno
    const badge = document.getElementById('env-badge');
    badge.textContent = env.isWebView ? '⚠ WebView detectado' : '✓ Navegador externo';
    badge.className   = `badge ${env.isWebView ? 'webview' : 'external'}`;

    // Actualizar tarjeta de estado
    document.getElementById('env-name').textContent      = env.name;
    document.getElementById('ua-display').textContent    = navigator.userAgent;
    document.getElementById('strategy-name').textContent =
      env.isAndroid
        ? 'Intent Scheme → window.open → anchor click → clipboard'
        : 'No aplica (ya estás en navegador externo)';

    // Log inicial
    log('info', `Entorno: ${env.name}`);
    if (!env.isWebView) {
      log('ok', 'Ya estás en un navegador externo. El botón ejecutará la secuencia igualmente para demostración.');
    }

    // Evento del botón principal
    document.getElementById('open-btn').addEventListener('click', attemptEscape);
  }

  // Ejecutar al cargar (el script está al final del body, DOM ya disponible)
  init();

})();