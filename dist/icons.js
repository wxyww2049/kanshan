const GLYPHS = {
  planet: '<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-30 12 12)"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
  mic: '<rect x="8.5" y="2.5" width="7" height="12" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  homefill: '<path d="M3 10 12 2.5l9 7.5v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" fill="currentColor"/><path d="M12 14.5v3" stroke="#fff" stroke-width="2"/>',
  chatbox: '<rect x="3" y="4" width="18" height="15.5" rx="4"/><circle cx="9" cy="11.8" r=".9" fill="currentColor"/><circle cx="15" cy="11.8" r=".9" fill="currentColor"/>',
  search: '<circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.5 4.5"/>',
  mail: '<path d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 20 18h-9l-4.5 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 4 4.5Z"/><path d="m4 6 8 6 8-6"/>',
  home: '<path d="m3 10 9-7.5 9 7.5v10a1 1 0 0 1-1 1h-5.5V15h-5v6H4a1 1 0 0 1-1-1Z"/>',
  compass:
    '<circle cx="12" cy="12" r="9.2"/><path d="m16 7.5-2.5 6-6 3 2.8-6.4Z"/>',
  bell: '<path d="M4.5 17.5c2-2 2-4.2 2-7a5.5 5.5 0 0 1 11 0c0 2.8 0 5 2 7H4.5ZM10 20a2.3 2.3 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="7.8" r="4.2"/><path d="M3.5 21c.5-4.5 3.5-7.3 8.5-7.3s8 2.8 8.5 7.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="m15 4-8 8 8 8"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  vote: '<path d="m12 5 8.5 14h-17Z"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  comment:
    '<path d="M21 11.2a8.8 8.8 0 0 1-9.1 8.7 11 11 0 0 1-3.5-.6l-4.8 1 1.1-4.4a8.2 8.2 0 0 1-1.8-5 9.1 9.1 0 0 1 18.1.3Z"/>',
  book: '<path d="M12 6.3C8 3.8 5.3 4 2.5 4.5v14.1c3-.7 6-.3 9.5 1.5 3.5-1.8 6.5-2.2 9.5-1.5V4.5C18.7 4 16 3.8 12 6.3Zm0 0V20"/>',
  refresh:
    '<path d="M20 9A8.3 8.3 0 0 0 5.3 6.5L3 9m0-5v5h5m-4 6a8.3 8.3 0 0 0 14.7 2.5L21 15m0 5v-5h-5"/>',
  sliders:
    '<path d="M3 7h10m4 0h4M3 17h4m4 0h10"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  bookmark:
    '<path d="M6 3.8h12a.9.9 0 0 1 1 .9V21l-7-4.3L5 21V4.7a.9.9 0 0 1 1-.9Z"/>',
  send: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  expand: '<path d="M14 4h6v6M20 4l-6 6M10 20H4v-6m0 6 6-6"/>',
  collapse: '<path d="M20 4l-6 6m0-5v5h5M4 20l6-6m-5 0h5v5"/>',
  flame:
    '<path d="M13 2c1 5-2 6-1 9 2-.5 3.2-2 3.7-4.4 3.6 2.8 5.5 6.4 4 10.6-1.3 3.3-4.6 4.5-7.7 4.5-5 0-8.4-3.5-8-8.1.2-3 1.6-5.4 3.6-7.2-.3 2.2.2 3.7 1.2 4.4C8.8 6.5 11.7 5 13 2Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v6l4 2"/>',
  pen: '<path d="m4 16-1 5 5-1L20 8l-4-4Z"/><path d="m13 7 4 4"/>',
  play: '<path d="m8 4 12 8-12 8Z"/>',
  pause: '<path d="M8 5v14m8-14v14"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
  topic: '<path d="m10 3-3 18m10-18-3 18M4 9h17M3 15h17"/>',
  pin: '<path d="M7.5 3.5h9L15 10l3.8 4.5H5.2L9 10Zm4.5 11V21"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};
function icon(name, size = 21) {
  if (name === "kanshan") {
    return `<img class="icon icon-kanshan" src="${document.getElementById("kanshan-mark").href}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  return (
    '<svg class="icon icon-' +
    name +
    '" aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    (GLYPHS[name] || "") +
    "</svg>"
  );
}
