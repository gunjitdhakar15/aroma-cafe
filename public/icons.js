/* Eraya Café — custom botanical & bamboo line-art icon set */
(() => {
  const s = 'stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  const f = 'fill="currentColor" fill-opacity=".14" stroke="none"';

  const ICONS = {
    // Bespoke Eraya botanical sprout mark echoing the cafe logo
    brand: `
      <path d="M24 39c0-11-1.5-20-6-29" ${s}/>
      <path d="M22.5 29c-6 0-10-4-10.5-9 5.5 0 9.5 3.2 10.5 9Z" ${f}/>
      <path d="M22.5 29c-6 0-10-4-10.5-9 5.5 0 9.5 3.2 10.5 9Z" ${s}/>
      <path d="M23.5 21c5.5-.5 9.5-4.2 10.2-9.2-5.4.2-9.4 3.6-10.2 9.2Z" ${f}/>
      <path d="M23.5 21c5.5-.5 9.5-4.2 10.2-9.2-5.4.2-9.4 3.6-10.2 9.2Z" ${s}/>
      <path d="M19.8 14.5c-4.4-.6-7.6-3.8-8-7.5 4.2.3 7.2 3.2 8 7.5Z" ${s}/>
      <path d="M14 40h20" ${s} opacity=".6"/>`,

    // UI
    menu: `<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3c2.5 2 3 5 3 9v9" ${s}/><path d="M17 12h3.5a2.5 2.5 0 0 1 0 5H17" ${s}/>`,
    token: `<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" ${s}/><path d="M9 8v8" ${s} stroke-dasharray="2 2"/>`,
    reception: `<rect x="5" y="5" width="14" height="16" rx="2.5" ${s}/><path d="M9 5V3.8A1.8 1.8 0 0 1 10.8 2h2.4A1.8 1.8 0 0 1 15 3.8V5M9 10h6M9 14h4" ${s}/>`,
    qr: `<rect x="3" y="3" width="7" height="7" rx="1.5" ${s}/><rect x="14" y="3" width="7" height="7" rx="1.5" ${s}/><rect x="3" y="14" width="7" height="7" rx="1.5" ${s}/><path d="M14 14h3v3h-3zM19 14h2M14 19h2M18 18h3v3h-3z" ${s}/>`,
    pin: `<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" ${s}/><circle cx="12" cy="10" r="2.5" ${s}/>`,
    search: `<circle cx="10.5" cy="10.5" r="6.5" ${s}/><path d="m15.5 15.5 5 5" ${s}/>`,
    filter: `<path d="M4 6h16M7 12h10M10 18h4" ${s}/>`,
    cart: `<path d="M5 8h14l-1.2 11a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z" ${s}/><path d="M9 8V6a3 3 0 0 1 6 0v2" ${s}/>`,
    bell: `<path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6ZM10 19a2 2 0 0 0 4 0" ${s}/>`,
    print: `<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" ${s}/><rect x="7" y="14" width="10" height="7" rx="1.5" ${s}/><circle cx="17.5" cy="10.5" r=".8" fill="currentColor"/>`,
    close: `<path d="M6 6l12 12M18 6 6 18" ${s}/>`,
    logout: `<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M15 8l4 4-4 4M19 12H9" ${s}/>`,
    plus: `<path d="M12 5v14M5 12h14" ${s}/>`,
    minus: `<path d="M5 12h14" ${s}/>`,
    check: `<path d="m5 12.5 4.5 4.5L19 7" ${s}/>`,
    arrow: `<path d="M4 12h15m-6-6 6 6-6 6" ${s}/>`,
    back: `<path d="M20 12H4m6-6-6 6 6 6" ${s}/>`,
    chevron: `<path d="m6 9 6 6 6-6" ${s}/>`,
    star: `<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" ${s}/>`,
    sparkle: `<path d="M12 3c.6 4.6 1.9 5.9 6.5 6.5-4.6.6-5.9 1.9-6.5 6.5-.6-4.6-1.9-5.9-6.5-6.5C10.1 8.9 11.4 7.6 12 3ZM18 16c.3 2 .9 2.6 2.9 2.9-2 .3-2.6.9-2.9 2.9-.3-2-.9-2.6-2.9-2.9 2-.3 2.6-.9 2.9-2.9Z" ${s}/>`,
    leaf: `<path d="M20 4c-8 0-14 3.5-14 10a6 6 0 0 0 6 6c6.5 0 10-6 8-16Z" ${s}/><path d="M6 20c3-4 6.5-7 11-9.5" ${s}/>`,
    bamboo: `<path d="M9 3v18M15 3v18" ${s}/><path d="M7.5 8h3M7.5 15h3M13.5 10h3M13.5 17h3" ${s}/><path d="M15 8c2.8-.6 5-2.6 5.5-5-2.6.5-4.8 2.4-5.5 5Z" ${f}/><path d="M9 13c-2.8-.5-5-2.2-5.5-4.5 2.6.4 4.8 2.1 5.5 4.5Z" ${s}/>`,
    flame: `<path d="M12 3c2 3.2 6 5.5 6 10a6 6 0 0 1-12 0c0-3 1.7-5 3-6.5.2 1.8 1 3 2 3.5C10.5 7 11 4.8 12 3Z" ${s}/>`,
    snow: `<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 5.5 12 8l2.5-2.5M9.5 18.5 12 16l2.5 2.5" ${s}/>`,
    tag: `<path d="M4 12V6a2 2 0 0 1 2-2h6l8 8-8 8-8-8Z" ${s}/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/>`,
    instagram: `<rect x="3.5" y="3.5" width="17" height="17" rx="5" ${s}/><circle cx="12" cy="12" r="4" ${s}/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/>`,
    clock: `<circle cx="12" cy="12" r="9" ${s}/><path d="M12 7v5l3.5 2" ${s}/>`,
    sound: `<path d="M4 10v4h3.5L12 18V6L7.5 10H4ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" ${s}/>`,
    voice: `<rect x="9" y="3" width="6" height="11" rx="3" ${s}/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" ${s}/>`,
    user: `<circle cx="12" cy="8" r="3.5" ${s}/><path d="M5 20a7 7 0 0 1 14 0" ${s}/>`,
    download: `<path d="M12 3v12m-4-4 4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" ${s}/>`,
    card: `<rect x="2.5" y="5" width="19" height="14" rx="2.5" ${s}/><path d="M2.5 10h19M6 15h4" ${s}/>`,
    tray: `<path d="M3 14h5l1.5 2h5L16 14h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5ZM3 14l2.5-8h13L21 14" ${s}/>`,
    warning: `<path d="M10.3 4.3 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" ${s}/><path d="M12 9v5m0 3h.01" ${s}/>`,

    // Drinks
    coffee: `<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9ZM16 10h2a3 3 0 0 1 0 6h-2" ${s}/><path d="M8 6c-.8-1.4.8-2.2 0-3.6M12 6c-.8-1.4.8-2.2 0-3.6" ${s}/><path d="M3 21h15" ${s} opacity=".6"/>`,
    tea: `<path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5ZM16 11h2a2.5 2.5 0 0 1 0 5h-2" ${s}/><path d="M9 7c-.6-1.3.7-2 0-3.3M12 7c-.6-1.3.7-2 0-3.3" ${s}/>`,
    cold: `<path d="M6 7h12l-1.2 12a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 7ZM4.5 7h15" ${s}/><path d="m12 3-.8 2.5M15 3.5l-1 2M9 3.5l1 2" ${s}/><circle cx="10.5" cy="14" r=".9" fill="currentColor"/><circle cx="13.5" cy="16.5" r=".9" fill="currentColor"/>`,
    mocha: `<path d="M5 8h12v7a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8ZM17 9h1.5a2.5 2.5 0 0 1 0 5H17" ${s}/><path d="M8 11c1.5 2 6.5 2 8 0" ${s}/><path d="M10 5c-.8-1.2.7-1.9 0-3M14 5c-.8-1.2.7-1.9 0-3" ${s}/>`,
    lemonade: `<path d="M6 8h12l-1.2 11a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 8ZM13 8l3-6" ${s}/><circle cx="12" cy="14.5" r="3" ${s}/><path d="M12 11.5v6M9 14.5h6" ${s} opacity=".6"/>`,
    mojito: `<path d="M7 8h10l-1.1 11.5A2 2 0 0 1 13.9 21h-3.8a2 2 0 0 1-2-1.5L7 8ZM6 8h12M13.5 8l2.5-5" ${s}/><path d="M9.5 13c1.8-.4 3.4-.8 4.2-2.2.6 1.8-.8 3.6-3.2 3.8" ${f}/><path d="M9.5 13c1.8-.4 3.4-.8 4.2-2.2" ${s}/><circle cx="10.5" cy="17.2" r=".8" fill="currentColor"/><circle cx="13.8" cy="15.8" r=".8" fill="currentColor"/>`,
    shake: `<path d="M7 10h10l-1.2 9.5a2 2 0 0 1-2 1.5h-3.6a2 2 0 0 1-2-1.5L7 10Z" ${s}/><path d="M6.5 10c0-2.5 2.4-4 5.5-4s5.5 1.5 5.5 4M12 6V2.5M14.5 6.2 16 3" ${s}/><path d="M8.5 14h7" ${s} opacity=".55"/>`,
    water: `<path d="M9 3h6v3l2 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-3V3Z" ${s}/><path d="M9 6h6M7 13h10" ${s} opacity=".65"/><path d="M12 16c1.2 0 2-.8 2-1.8 0-.9-1.1-2.1-2-2.9-.9.8-2 2-2 2.9 0 1 .8 1.8 2 1.8Z" ${f}/>`,
    matcha: `<path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9ZM16 10h1.5a2.5 2.5 0 0 1 0 5H16" ${s}/><path d="M10.5 9c0-3 2-5 5-5-.5 2.8-2 4.5-5 5ZM8 6c-.6-1.3.7-2 0-3.3" ${s}/>`,

    // Food
    pizza: `<path d="M12 3 4 19a14 14 0 0 0 16 0L12 3Z" ${s}/><path d="M6.2 15a11 11 0 0 0 11.6 0" ${s} opacity=".6"/><circle cx="11" cy="11" r="1.2" ${f}/><circle cx="11" cy="11" r="1.2" ${s}/><circle cx="14" cy="14.5" r="1.2" ${s}/><circle cx="9.6" cy="16" r=".9" fill="currentColor"/>`,
    burger: `<path d="M4 11a8 6.5 0 0 1 16 0H4Z" ${s}/><path d="M3.5 14h17M4.5 17h15a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17Z" ${s}/><path d="M5 12.5c1.5 1 3-1 4.5 0s3-1 4.5 0 3-1 5 0" ${s} opacity=".7"/>`,
    garlic: `<path d="M4 14c0-3.5 3.6-6 8-6s8 2.5 8 6v2.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V14Z" ${s}/><path d="M8.5 9.2 10 13M13.5 9 15 13M7 15.5h10" ${s} opacity=".65"/>`,
    wrap: `<path d="M5 15.5 14.5 6a3.5 3.5 0 0 1 5 5L10 20.5a3.5 3.5 0 0 1-5-5Z" ${s}/><path d="M9.5 11l5 5M12.5 8l4 4" ${s} opacity=".65"/>`,
    pasta: `<path d="M3 13h18a9 7 0 0 1-18 0Z" ${s}/><path d="M7 12c.5-2.5 2.8-3.5 5-3s4.5.5 5 3M8 10c1-3.5 3.5-5 4-5s3 1.5 4 5M6 20h12" ${s}/>`,
    sandwich: `<path d="M4 12 12 5l8 7M4 12h16v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4ZM7 15.5h10" ${s}/><path d="M7 10.5h10" ${s} opacity=".6"/>`,
    fries: `<path d="M7 10h10l-1.2 10H8.2L7 10Z" ${s}/><path d="M9 10V4M12 10V3M15 10V5" ${s}/><path d="M5.5 13.5h13" ${s} opacity=".6"/>`,
    soup: `<path d="M3 11h18a9 9 0 0 1-18 0Z" ${s}/><path d="M6 20h12" ${s}/><path d="M9 7c-.6-1.4.7-2.1 0-3.5M13 7c-.6-1.4.7-2.1 0-3.5" ${s} opacity=".7"/>`,
    bowl: `<path d="M3 11h18a9 9 0 0 1-18 0ZM6 19h12" ${s}/><circle cx="9" cy="8" r="1.5" ${f}/><circle cx="9" cy="8" r="1.5" ${s}/><circle cx="14" cy="7" r="1.5" ${s}/><circle cx="12" cy="5" r="1" ${s}/>`,

    // Empty states
    empty: `<circle cx="11" cy="11" r="6.5" ${s}/><path d="m16 16 4.5 4.5" ${s}/>`,
    ticketEmpty: `<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" ${s}/><path d="M9 8v8" ${s} stroke-dasharray="2 2"/>`,
  };

  window.ICONS = ICONS;
  window.icon = function icon(name, size = 20, cls = '') {
    const vb = name === 'brand' ? '0 0 48 48' : '0 0 24 24';
    return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="${vb}" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${ICONS[name] || ICONS.sparkle}</svg>`;
  };
})();
