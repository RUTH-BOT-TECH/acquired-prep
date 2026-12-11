/* ============================================================
   AceUTME — icon set + logo (inline SVG, zero dependencies)
   24×24 stroke icons in the visual language of TestDriller/Myschool:
   clean 1.9px strokes, rounded caps, consistent optical weight.
   ============================================================ */

var Icons = (() => {
  const svg = (paths, { size = 20, stroke = 1.9, fill = 'none' } = {}) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill}" stroke="currentColor"
      stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  const P = {
    practice: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H18a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
    book: '<path d="M4 6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 6a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 10.5v3.2l2.1 1.6M9.5 2.5h5M12 2.5v3"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5H5.5A2.5 2.5 0 0 0 8 9.5M16 5h2.5A2.5 2.5 0 0 1 16 9.5"/><path d="M12 13v4M9 20.5h6M10 17h4l.5 3.5h-5z"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    flame: '<path d="M12 21c3.9 0 6.5-2.5 6.5-6 0-2.5-1.3-4.4-3-6.2-.6 1.3-1.4 2-2.3 2.4.3-2.7-1-5.5-3.7-7.2.2 2.6-1 4.2-2.4 5.8C5.7 11.3 5.5 12.9 5.5 15c0 3.5 2.6 6 6.5 6z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
    bolt: '<path d="M13.5 2 4 13.5h6L10.5 22 20 10.5h-6z"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrowRight: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronDown: '<path d="m5 9 7 7 7-7"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/>',
    menu: '<path d="M3.5 6.5h17M3.5 12h17M3.5 17.5h17"/>',
    lightning: '<path d="M13.5 2 4 13.5h6L10.5 22 20 10.5h-6z"/>',
    bookOpen: '<path d="M12 7v14M3 6.5A2 2 0 0 1 5 4.5h4a3 3 0 0 1 3 3 3 3 0 0 1 3-3h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4a3 3 0 0 0-3 1 3 3 0 0 0-3-1H5a2 2 0 0 1-2-2z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 2.5V6M16 2.5V6M3.5 10h17"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    filter: '<path d="M3 6h18M7 12h10M10.5 18h3"/>',
    play: '<path d="M7 4.5 19.5 12 7 19.5z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 4.5v15M16 4.5v15"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>',
    flag: '<path d="M5 21V4M5 4.5c4-2.5 8 2.5 12 0v9c-4 2.5-8-2.5-12 0"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5M3 17.5l9 5 9-5"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.5 8 5-2.5 5 2.5-1.5-8"/>',
    sparkle: '<path d="M12 3v4M12 17v4M6.8 6.8l2.8 2.8M14.4 14.4l2.8 2.8M3 12h4M17 12h4M6.8 17.2l2.8-2.8M14.4 9.6l2.8-2.8"/>',
    shield: '<path d="M12 3l8 3.5v6c0 4.5-3.4 8.1-8 9-4.6-.9-8-4.5-8-9v-6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    whatsapp: '<path d="M21 11.5a8.5 8.5 0 0 1-12.9 7.4L3 20.5l1.7-4.9A8.5 8.5 0 1 1 21 11.5z"/><path d="M8.7 9.2c.3 2.6 2.4 4.7 5 5l.9-1.4 1.6.7c.2.1.2.3.1.5-.5 1-1.6 1.4-2.7 1.3-3-.4-5.4-2.8-5.8-5.8-.1-1.1.3-2.2 1.3-2.7.2-.1.4-.1.5.1l.7 1.6z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m4.5 17 4.5-4 3.5 3 3-2.5 4.5 3.5"/>',
    math: '<path d="M4 6h6M7 3v6M14 6h6M14 18h6M17 15v6"/><path d="m4 18 6-6M4 12l6 6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
    download: '<path d="M12 3.5v12M7.5 11l4.5 4.5 4.5-4.5"/><path d="M4.5 20.5h15"/>',
    trash: '<path d="M4 7h16M9 4.5h6M6.5 7l1 13.5h9L17.5 7"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    spark: '<path d="M12 2.5 14.2 9l6.3 2.2-6.3 2.2L12 20l-2.2-6.6L3.5 11.2 9.8 9z"/>',
    alert: '<path d="M12 3.2 21.2 19.5a1.4 1.4 0 0 1-1.2 2.1H3a1.4 1.4 0 0 1-1.2-2.1L11 3.2a1.5 1.5 0 0 1 1 0z"/><path d="M12 9.5v4.2"/><circle cx="12" cy="17.4" r=".9" fill="currentColor" stroke="none"/>',
    eyeOff: '<path d="M4 4.5 20 20"/><path d="M9.9 5.9A9.4 9.4 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.9M6.4 7.1A17.4 17.4 0 0 0 2.5 12S6 18.5 12 18.5a9.2 9.2 0 0 0 3.6-.7"/><path d="M9.9 10.2a3 3 0 0 0 4.2 4.2"/>',
  };

  /** Build an icon element string. */
  const get = (name, opts) => svg(P[name] || P.spark, opts);

  /* ------------------------------ logo ------------------------------ */

  /**
   * AceUTME mark: a graduation cap fused with a play/arrow "ace" and a
   * rising bar chart — reads at 16px, looks premium at 200px.
   */
  const logoSvg = (size = 36, { rounded = true } = {}) => `
<svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AceUTME">
  <defs>
    <linearGradient id="ac-g" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
      <stop stop-color="#34C98A"/><stop offset=".55" stop-color="#0A8A56"/><stop offset="1" stop-color="#05301F"/>
    </linearGradient>
    <linearGradient id="ac-gold" x1="28" y1="10" x2="44" y2="26" gradientUnits="userSpaceOnUse">
      <stop stop-color="#FFD479"/><stop offset="1" stop-color="#F5A623"/>
    </linearGradient>
  </defs>
  <rect width="48" height="48" rx="${rounded ? 13 : 0}" fill="url(#ac-g)"/>
  <!-- cap -->
  <path d="M24 12.2 37.5 18 24 23.8 10.5 18z" fill="#fff" fill-opacity=".96"/>
  <path d="M17 21.1v4.6c0 2.2 3.1 3.9 7 3.9s7-1.7 7-3.9v-4.6" stroke="#fff" stroke-opacity=".72" stroke-width="2.1" stroke-linecap="round"/>
  <!-- rising bars / ace arrow -->
  <path d="M16.5 33.6v3.2M23 31.2v5.6M29.5 28.4v8.4" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-opacity=".95"/>
  <!-- gold spark -->
  <path d="M35.4 27.4l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z" fill="url(#ac-gold)"/>
  <!-- tassel -->
  <path d="M37.5 18v5.6" stroke="#FFD479" stroke-width="2" stroke-linecap="round"/>
  <circle cx="37.5" cy="25.2" r="1.7" fill="#FFD479"/>
</svg>`;

  /** favicon as a data URI (works offline, no extra request) */
  const favicon = () =>
    'data:image/svg+xml,' + encodeURIComponent(logoSvg(64).replace(/\n\s*/g, ''));

  return { get, logoSvg, favicon, P };
})();
