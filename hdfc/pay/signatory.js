// Quotation-only version of the existing company seal.
const svg = `<svg xmlns:xlink="http://www.w3.org/1999/xlink" xmlns="http://www.w3.org/2000/svg" width="960" height="570" viewBox="60 5 350 208">
  <rect width="100%" height="100%" fill="white"/>
  <g opacity="0.95">
    <circle cx="165" cy="110" r="84" fill="none" stroke="#6b21a8" stroke-width="7"/>
    <circle cx="165" cy="110" r="60" fill="none" stroke="#6b21a8" stroke-width="5"/>
    <defs>
      <path id="topArc" d="M 95 110 A 70 70 0 0 1 235 110" />
      <path id="bottomArc" d="M 235 110 A 70 70 0 0 1 95 110" />
    </defs>
    <text font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#6b21a8" letter-spacing=".35">
      <textPath xlink:href="#topArc" startOffset="50%" text-anchor="middle">A TO Z PACKERS AND MOVERS</textPath>
    </text>
    <text font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#6b21a8" letter-spacing=".35">
      <textPath xlink:href="#bottomArc" startOffset="50%" text-anchor="middle">ESTD 2004</textPath>
    </text>
    <text x="165" y="102" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#6b21a8">ESTD</text>
    <text x="165" y="124" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="#6b21a8">2004</text>
    <path d="M210 140 C225 110, 240 90, 252 100 S277 130, 295 118 S322 102, 340 112 S365 122, 390 112" fill="none" stroke="#111111" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M235 155 C250 150, 270 150, 305 150" fill="none" stroke="#111111" stroke-width="2.1" stroke-linecap="round"/>
  </g>
</svg>`;
export const sealUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export async function drawSignatory(doc, center, y) {
  const image = new Image();
  image.src = sealUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d').drawImage(image, 0, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(13, 37, 63);
  doc.text('For A TO Z Packers & Movers Pvt. Ltd.', center, y + 3, {align:'center'});
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', center - 18, y + 4, 36, 21.375);
  doc.text('Authorized Signatory & Stamp', center, y + 29, {align:'center'});
}
