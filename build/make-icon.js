// Draws the app icon (build/icon.png for the Mac, build/icon-win.png for Windows): `npx electron build/make-icon.js`
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

/** inset: space around the tile (the Mac keeps ~10% clear; Windows icons fill more of the square). */
const art = (inset, radius) => {
  const s = 1024 - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22325e"/><stop offset=".55" stop-color="#121a33"/><stop offset="1" stop-color="#080c18"/></linearGradient>
    <radialGradient id="glow" cx="512" cy="540" r="380" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb84d" stop-opacity=".38"/><stop offset=".55" stop-color="#ff9f2e" stop-opacity=".07"/><stop offset="1" stop-color="#ff9f2e" stop-opacity="0"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde8b6"/><stop offset="1" stop-color="#e0a24a"/></linearGradient>
    <linearGradient id="pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8e6"/><stop offset="1" stop-color="#f7cf86"/></linearGradient>
    <linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc260" stop-opacity=".42"/><stop offset=".85" stop-color="#ffb040" stop-opacity="0"/></linearGradient>
    <clipPath id="tile"><rect x="${inset}" y="${inset}" width="${s}" height="${s}" rx="${radius}"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect x="0" y="0" width="1024" height="1024" fill="url(#bg)"/>
    <circle cx="512" cy="540" r="380" fill="url(#glow)"/>
    <path d="M372 762 L652 762 L760 1024 L264 1024 Z" fill="url(#ray)"/>
    <path d="M372 752 V478 A140 140 0 0 1 652 478 V752 Z" fill="url(#gold)"/>
    <path d="M398 728 V482 A114 114 0 0 1 626 482 V728 Z" fill="url(#pane)"/>
    <rect x="503" y="372" width="18" height="356" fill="#d39a45"/>
    <rect x="398" y="520" width="228" height="18" fill="#d39a45"/>
    <rect x="340" y="752" width="344" height="22" rx="11" fill="url(#gold)"/>
  </g>
  <rect x="${inset + 2}" y="${inset + 2}" width="${s - 4}" height="${s - 4}" rx="${radius - 2}" fill="none" stroke="#ffffff" stroke-opacity=".09" stroke-width="4"/>
</svg>`;
};

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 300, height: 300 });
  await w.loadURL('data:text/html,<canvas></canvas>');
  for (const [name, inset, radius] of [['icon.png', 100, 186], ['icon-win.png', 24, 210]]) {
    const svg = art(inset, radius);
    fs.writeFileSync(path.join(__dirname, name.replace('.png', '.svg')), svg);
    const data = await w.webContents.executeJavaScript(`new Promise((ok) => {
      const img = new Image();
      img.onload = () => { const c = document.querySelector('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.clearRect(0, 0, 1024, 1024); x.drawImage(img, 0, 0, 1024, 1024); ok(c.toDataURL('image/png')); };
      img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(svg).toString('base64'))};
    })`);
    fs.writeFileSync(path.join(__dirname, name), Buffer.from(data.split(',')[1], 'base64'));
    console.log('wrote build/' + name);
  }
  app.quit();
});
