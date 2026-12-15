export async function renderOriginal(currentPreviewData){
const defaultConfig={company_name:"A to Z Packers & Movers Pvt. Ltd.",tagline:"Move with Confidence – We Handle Your World with Care!"};
const showToast=m=>{throw Error(m)};
let lastGeneratedPdfBlob,lastGeneratedPdfName;
function formatCurrency(amount) {
      return 'Rs. ' + Number(amount || 0).toLocaleString('en-IN');
    }

    function formatDate(dateStr) {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function instalmentTerms(q) {
      const total = Math.round(q.total_amount*100), advance = Math.round(q.booking_advance*100);
      const target = Math.floor((total*9+5)/10);
      return [
        'Booking advance: '+formatCurrency(advance/100)+'. '+(target>advance ?
          'At loading, pay '+formatCurrency((target-advance)/100)+' to reach 90%.' : 'This covers 90%.'),
        'Final balance: '+formatCurrency((total-target)/100)+'. Use the same QR after each payment is confirmed.'
      ];
    }

    async function downloadPDF(prepareOnly = false) {
      const pdfQuote=currentPreviewData;
      if(pdfQuote?.internalPilot || pdfQuote?.quotation_number==='AZP261215-093000-001'){
        showToast('Open the internal pilot in Sales for the test PDF.', 'error');return false;
      }
      if(pdfQuote?.hdfcPlan && !pdfQuote.__backendId){
        showToast('Use Generate & Save PDF to issue the quotation and payment QR.', 'error');return false;
      }
      if (!pdfQuote) {
        showToast('No quotation data available for PDF.', 'error');
        return false;
      }

      if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast('PDF library failed to load. Please reopen the file and try again.', 'error');
        return false;
      }

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('p', 'mm', 'a4');

      const config = window.elementSdk?.config || defaultConfig;
      const companyName = config.company_name || defaultConfig.company_name;
      const tagline = config.tagline || defaultConfig.tagline;

      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 12;
      const contentWidth = pageWidth - margin * 2;
      let y = 12;

      const navy = [15, 42, 69];
      const blue = [30, 58, 95];
      const gold = [245, 158, 11];
      const orange = [217, 119, 6];
      const lightBlue = [239, 246, 255];
      const lightGold = [255, 247, 237];
      const darkText = [31, 41, 55];

      const money = (v) => formatCurrency(v || 0);

      const drawPageBorder = () => {
        doc.setDrawColor(...navy);
        doc.setLineWidth(1.2);
        doc.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 4, 4, 'S');
        doc.setDrawColor(...gold);
        doc.setLineWidth(0.6);
        doc.roundedRect(10, 10, pageWidth - 20, pageHeight - 20, 3, 3, 'S');
      };

      const checkPageBreak = (height) => {
        if (y + height > pageHeight - 14) {
          doc.addPage();
          y = 12;
          drawPageBorder();
          return true;
        }
        return false;
      };

      const sectionTitle = (title, icon = '') => {
        checkPageBreak(14);
        doc.setFillColor(...blue);
        doc.roundedRect(margin, y, contentWidth, 9, 2, 2, 'F');
        doc.setFillColor(...gold);
        doc.roundedRect(margin, y, 28, 9, 2, 2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(255, 255, 255);
        doc.text(`${icon} ${title}`, margin + 5, y + 6);
        y += 10;
      };

      const tableRow = (label, value, opts = {}) => {
        const rowHeight = opts.height || 8;
        checkPageBreak(rowHeight + 2);
        const labelW = opts.labelW || 66;
        const valueW = contentWidth - labelW;
        const isHighlight = opts.highlight || false;

        if (isHighlight) {
          doc.setFillColor(...gold);
          doc.rect(margin, y, labelW, rowHeight, 'F');
          doc.rect(margin + labelW, y, valueW, rowHeight, 'F');
          doc.setTextColor(255, 255, 255);
        } else {
          doc.setFillColor(...lightBlue);
          doc.rect(margin, y, labelW, rowHeight, 'F');
          doc.setFillColor(255, 255, 255);
          doc.rect(margin + labelW, y, valueW, rowHeight, 'F');
          doc.setTextColor(...darkText);
        }

        doc.setDrawColor(191, 219, 254);
        doc.setLineWidth(0.25);
        doc.rect(margin, y, labelW, rowHeight, 'S');
        doc.rect(margin + labelW, y, valueW, rowHeight, 'S');

        doc.setFontSize(opts.fontSize || 8);
        doc.setFont('helvetica', 'bold');
        doc.text(String(label || ''), margin + 3, y + 5.3);

        doc.setFont('helvetica', 'bold');
        if (opts.alignRight) {
          doc.text(String(value || ''), margin + contentWidth - 4, y + 5.3, { align: 'right' });
        } else {
          const lines = doc.splitTextToSize(String(value || ''), valueW - 6);
          doc.text(lines, margin + labelW + 3, y + 5.3);
        }
        y += rowHeight;
      };

      drawPageBorder();

      // Beautiful header
      doc.setFillColor(...navy);
      doc.roundedRect(margin, y, contentWidth, 34, 4, 4, 'F');
      doc.setFillColor(...gold);
      doc.roundedRect(margin + 58, y + 21, contentWidth - 116, 8, 4, 4, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.text(companyName.toUpperCase(), pageWidth / 2, y + 10, { align: 'center' });

      doc.setFontSize(8);
      doc.setTextColor(234, 246, 255);
      doc.text('Address: 211 Deula Sahi, Tulasipur, Cuttack | Phone: +91-933-8888-550', pageWidth / 2, y + 16, { align: 'center' });
      doc.text('GSTIN: 21BBTPS3094R2ZN | State: 21-Odisha', pageWidth / 2, y + 20, { align: 'center' });

      doc.setFontSize(12);
      doc.setTextColor(17, 24, 39);
      doc.text('QUOTATION', pageWidth / 2, y + 26.5, { align: 'center' });
      y += 42;

      // Quotation and Customer cards
      const cardW = (contentWidth - 6) / 2;
      doc.setFillColor(...lightBlue);
      doc.roundedRect(margin, y, cardW, 30, 3, 3, 'F');
      doc.setDrawColor(191, 219, 254);
      doc.roundedRect(margin, y, cardW, 30, 3, 3, 'S');

      doc.setFillColor(...lightGold);
      doc.roundedRect(margin + cardW + 6, y, cardW, 30, 3, 3, 'F');
      doc.setDrawColor(...gold);
      doc.roundedRect(margin + cardW + 6, y, cardW, 30, 3, 3, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...blue);
      doc.text('QUOTATION DETAILS', margin + 4, y + 6);
      doc.text(`No: ${pdfQuote.quotation_number}`, margin + 4, y + 13);
      doc.text(`Date: ${formatDate(pdfQuote.quotation_date)}`, margin + 4, y + 19);
      doc.text(`Valid Till: ${formatDate(pdfQuote.valid_till)}`, margin + 4, y + 25);

      doc.setTextColor(146, 64, 14);
      doc.text('CUSTOMER', margin + cardW + 10, y + 6);
      doc.setFontSize(10);
      doc.setTextColor(...blue);
      doc.text(String(pdfQuote.customer_name || ''), margin + cardW + 10, y + 14);
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.text(`Mobile: ${pdfQuote.party_mobile || ''}`, margin + cardW + 10, y + 22);
      if (pdfQuote.customer_gst_number) doc.text(`Customer GSTIN: ${pdfQuote.customer_gst_number}`, margin + cardW + 10, y + 29);
      y += 37;

      sectionTitle('SERVICE DETAILS', 'SERVICE');
      if (pdfQuote.isRevision) tableRow('Revised Quotation - Original', pdfQuote.originalQuotationId || '');
      tableRow('Service Type', pdfQuote.service_type);
      tableRow('From Location', pdfQuote.from_location);
      tableRow('To Location', pdfQuote.to_location);
      y += 5;

      if (pdfQuote.items && pdfQuote.items.length > 0) {
        sectionTitle('ITEM LIST', 'ITEMS');
        const itemLines = pdfQuote.items.map(item => '• ' + (item.name || item.summary || '')).join('\\n');
        const lines = doc.splitTextToSize(itemLines, contentWidth - 8);
        const boxH = Math.max(12, lines.length * 5 + 6);
        checkPageBreak(boxH + 4);
        doc.setDrawColor(191, 219, 254);
        doc.roundedRect(margin, y, contentWidth, boxH, 2, 2, 'S');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(...darkText);
        doc.text(lines, margin + 4, y + 6);
        y += boxH + 5;
      }

      if (pdfQuote.transit_provided) {
        sectionTitle('TRANSIT DETAILS', 'TRANSIT');
        tableRow('Estimated Transit Time', pdfQuote.transit_time || 'To be confirmed');
        tableRow('Tracking', pdfQuote.tracking || 'N/A');
        tableRow('Delivery Type', pdfQuote.delivery_type || 'N/A');
        y += 5;
      }

      sectionTitle('PRICING DETAILS', 'PRICE');
      tableRow('Base Amount', money(pdfQuote.base_amount), { alignRight: true });
      tableRow('Electrification Required', pdfQuote.electrification_required ? 'Yes' : 'No');
      if (pdfQuote.electrification_required && Number(pdfQuote.electrification_amount || 0) > 0) {
        tableRow('Electrification Charges', money(pdfQuote.electrification_amount), { alignRight: true });
      }
      if (Number(pdfQuote.transit_insurance || pdfQuote.pranjeet_insurance || 0) > 0) {
        tableRow('Transit Insurance', money(pdfQuote.transit_insurance || pdfQuote.pranjeet_insurance || 0), { alignRight: true });
      }
      if (Number(pdfQuote.gst_amount || 0) > 0) {
        tableRow(`GST (${pdfQuote.gst_percentage || 0}%)`, money(pdfQuote.gst_amount), { alignRight: true });
      }
      tableRow('TOTAL AMOUNT', money(pdfQuote.total_amount), { alignRight: true, highlight: true, fontSize: 9, height: 10 });
      y += 5;

      sectionTitle('PAYMENT DETAILS', 'PAYMENT');
      tableRow('Booking Advance', money(pdfQuote.booking_advance), { alignRight: true });
      tableRow('Balance Amount', money(pdfQuote.balance_amount), { alignRight: true, highlight: true, fontSize: 9, height: 10 });
      y += 5;

      sectionTitle('DESCRIPTION', 'NOTE');
      const desc = 'Including packing, loading, unloading and transportation services.';
      const descLines = doc.splitTextToSize(desc, contentWidth - 8);
      doc.setDrawColor(191, 219, 254);
      doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...darkText);
      doc.text(descLines, margin + 4, y + 6);
      y += 19;

      // Terms & Conditions - bold attractive
      checkPageBreak(58);
      doc.setFillColor(...lightGold);
      doc.roundedRect(margin, y, contentWidth, 60, 4, 4, 'F');
      doc.setDrawColor(...gold);
      doc.setLineWidth(0.7);
      doc.roundedRect(margin, y, contentWidth, 60, 4, 4, 'S');
      doc.setFillColor(...orange);
      doc.rect(margin, y, 4, 60, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(146, 64, 14);
      doc.text('TERMS & CONDITIONS', margin + 7, y + 8);

      const terms = [
        ...(pdfQuote.hdfcPlan ? instalmentTerms(pdfQuote) : [
        '90% payment at the loading point, 5% after unloading is completed, and the remaining 5% before the electrification work. Subject to electrification being included in the quotation.',
        'OR: 100% payment at loading point ONLY for sharing/partly basis consignment.',
        ]),
        'All payment transactions should be made online.',
        'Extra items may result in additional charges.',
        'We will refund your full payment if the AC cannot be installed or uninstalled due to unsuitable conditions. However, if extra effort is needed at the location either during removal or installation, additional charges may apply depending on the situation.'
      ];

      let ty = y + 15;
      terms.forEach((term, idx) => {
        doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
        doc.setFontSize(idx === 0 ? 8.2 : 7.5);
        doc.setTextColor(idx === 0 ? 124 : 55, idx === 0 ? 45 : 65, idx === 0 ? 18 : 81);
        const lines = doc.splitTextToSize('• ' + term, contentWidth - 16);
        doc.text(lines, margin + 8, ty);
        ty += lines.length * (idx === 0 ? 4.3 : 3.8) + 1;
      });
      y += 66;

      // Payment QR Code
      try {
        const payment = await (await import('./quote.js')).qr(pdfQuote);
        checkPageBreak(88);
        sectionTitle('PAYMENT QR CODE', 'UPI');
        doc.setFillColor(239, 246, 255);
        doc.setDrawColor(191, 219, 254);
        doc.roundedRect(margin, y, contentWidth, 47, 3, 3, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(...blue);
        doc.text(payment.label, pageWidth / 2, y + 7, { align: 'center' });

        doc.addImage(payment.image, 'PNG', pageWidth / 2 - 15, y + 10, 30, 30);

        doc.setFontSize(7.5);
        doc.setTextColor(...darkText);
        if(payment.url) doc.link(pageWidth / 2 - 15, y + 10, 30, 30, {url:payment.url});
        doc.text(payment.url ? 'Tap the QR or scan it with your phone camera. Already paid? Wait for confirmation.' : `Payee: ${payment.payee} | Phone: 9338888550 | UPI ID: ${payment.upiId}`, pageWidth / 2, y + 43, { align: 'center' });
        y += 53;
      } catch (error) {
        showToast('QR unavailable. Use the original browser or ask the owner to download the quotation in Sales.', 'error');
        return false;
      }

      // Footer
      checkPageBreak(20);
      doc.setFillColor(...navy);
      doc.roundedRect(margin, y, contentWidth, 16, 3, 3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.text(companyName, pageWidth / 2, y + 6, { align: 'center' });
      doc.setFontSize(7.5);
      doc.setTextColor(255, 236, 179);
      doc.text(tagline, pageWidth / 2, y + 11, { align: 'center' });

      const fileName = `${pdfQuote.hdfcPlan?'HDFC_Instalments_':''}Quotation_${(pdfQuote.customer_name || 'Customer').replace(/\\s+/g, '_')}_${pdfQuote.quotation_number}.pdf`;
      lastGeneratedPdfBlob = doc.output('blob');
      lastGeneratedPdfName = fileName;
      if (!prepareOnly) {
        // Use a Blob download instead of relying only on jsPDF doc.save().
        // This remains reliable after async QR/Firebase work, especially on Android Chrome/WebView.
        const pdfUrl = URL.createObjectURL(lastGeneratedPdfBlob);
        const link = document.createElement('a');
        link.href = pdfUrl;
        link.download = fileName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          URL.revokeObjectURL(pdfUrl);
          link.remove();
        }, 1500);
      }
      return true;
    }


return downloadPDF();
}
