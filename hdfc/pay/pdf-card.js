// The printed QR and the PDF tap target open the same current-instalment page.
export function drawPaymentCard(doc, payment, x, y, width) {
  if (!payment.url) throw Error('Missing quotation link.');
  doc.setFillColor(240, 248, 252);
  doc.setDrawColor(191, 215, 229);
  doc.roundedRect(x, y, width, 47, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(17, 51, 81);
  doc.setFontSize(12);
  doc.text('On this phone, tap below', x + 7, y + 9);
  doc.setFillColor(0, 103, 91);
  doc.roundedRect(x + 7, y + 13, 82, 15, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('View amount & pay', x + 14, y + 22.5);
  doc.setDrawColor(255, 255, 255);
  const lineWidth = doc.getLineWidth();
  doc.setLineWidth(0.65);
  doc.line(x + 73, y + 20.5, x + 81, y + 20.5);
  doc.lines([ [3, 3], [-3, 3] ], x + 78, y + 17.5);
  doc.setLineWidth(lineWidth);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(32, 63, 85);
  doc.setFontSize(10.5);
  doc.text('On paper, scan the QR with your phone camera.', x + 7, y + 35);
  doc.text('Already paid? Wait for confirmation before paying again.', x + 7, y + 41);
  doc.addImage(payment.image, 'PNG', x + width - 44, y + 4.5, 38, 38);
  doc.link(x, y, width, 47, {url: payment.url});
}
