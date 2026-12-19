/* CVFLASH PDF export — imprime a própria pré-visualização, sem reconstruir o currículo. */
(function () {
  'use strict';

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
  }

  async function exportPdf(source, filename) {
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    // A folha impressa é o próprio elemento da pré-visualização.
    // Não existe clone, canvas, escala adicional nem segundo layout para o PDF.
    await waitForAssets(source);

    const printStyle = document.createElement('style');
    printStyle.id = 'cvflash-print-style';
    printStyle.textContent = `
      @page { size: A4 portrait; margin: 0; }
      @media print {
        html, body {
          width: 210mm !important;
          min-width: 210mm !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #fff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body * { visibility: hidden !important; }
        #previewPaper, #previewPaper * { visibility: visible !important; }
        #previewPaper {
          display: block !important;
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 210mm !important;
          min-width: 210mm !important;
          max-width: 210mm !important;
          height: 297mm !important;
          min-height: 297mm !important;
          max-height: 297mm !important;
          margin: 0 !important;
          padding: 0 !important;
          aspect-ratio: auto !important;
          overflow: hidden !important;
          box-sizing: border-box !important;
          transform: none !important;
          box-shadow: none !important;
        }
        #previewPaper .preview-content {
          width: 100% !important;
          height: 100% !important;
          min-height: 100% !important;
          margin: 0 !important;
          transform: none !important;
        }
        #previewPaper .big-watermark { display: none !important; }
      }
    `;
    document.head.appendChild(printStyle);

    const previousTitle = document.title;
    const safeTitle = String(filename || 'CVFLASH-curriculo').replace(/\\.pdf$/i, '');
    document.title = safeTitle;
    const cleanup = () => {
      printStyle.remove();
      document.title = previousTitle;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    // Pequeno atraso para o navegador aplicar as regras de impressão antes do diálogo.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      window.print();
    } catch (error) {
      cleanup();
      throw error;
    }
    return { pages: 1, method: 'browser-print' };
  }

  window.CVFlashPdf = { exportPdf };
})();