/* The tab icon: the same flat hexagon fish the site has always worn. The build
   bakes the plain one into <head>; the season module redraws it in costume at
   runtime, so both are cut from this one outline and can never drift apart.
   `over` is extra SVG laid on top of the finished fish. */
export const fishIcon = ({ sea = "#2E9FC4", body = "#E8DCC0", ink = "#0B1517", over = "" } = {}) =>
  "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<rect width="32" height="32" fill="${sea}"/>` +
    `<path d="M6 16 L13 10 L22 10 L26 16 L22 22 L13 22 Z" fill="${body}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M6 16 L2 11 L2 21 Z" fill="${body}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>` +
    `<circle cx="21" cy="15" r="2" fill="${ink}"/>${over}</svg>`);
