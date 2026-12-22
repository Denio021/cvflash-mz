/* CVFLASH PDF: captura o próprio elemento visível da pré-visualização.
   O HTML/CSS da prévia é a única fonte de verdade; o exportador não cria
   uma segunda versão do currículo nem aplica dimensões/estilos alternativos. */
(function () {
  'use strict';

  function nextPaint() {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  async function waitForAssets(root) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    const images = Array.from(root.querySelectorAll('img')).filter(img => !img.hidden && img.getAttribute('src'));
    await Promise.all(images.map(img => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise(resolve => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));
    await nextPaint();
  }

  async function exportPdf(source, filename, options = {}) {
    if (typeof window.html2canvas !== 'function' || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    await waitForAssets(source);
    const rect = source.getBoundingClientRect();
    if (!rect.width || !rect.height) throw new Error('A pré-visualização não está pronta para exportação.');

    // Hide both preview-only watermarks only while capturing the PDF.
    // The live preview keeps its protection; the downloaded PDF has no watermark.
    const watermarkStyle = document.createElement('style');
    watermarkStyle.textContent = '#previewPaper::after{display:none!important;content:none!important} #previewPaper .big-watermark{display:none!important;visibility:hidden!important}';
    document.head.appendChild(watermarkStyle);

    try {
      await nextPaint();
      const canvas = await window.html2canvas(source, {
        scale: 3,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        windowWidth: document.documentElement.clientWidth,
        windowHeight: document.documentElement.clientHeight,
        scrollX: window.scrollX,
        scrollY: window.scrollY
      });

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      // The preview paper itself is A4-ratio. Fit that exact rendered image
      // onto the physical A4 page without reflowing or rebuilding its content.
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      const blob = pdf.output('blob');
      if (options.download !== false) pdf.save(filename);
      canvas.width = 1;
      canvas.height = 1;
      return { pages: 1, blob };
    } finally {
      watermarkStyle.remove();
    }
  }

  window.CVFlashPdf = { exportPdf };
})();
