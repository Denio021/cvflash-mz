/* CVFLASH A4 export engine — paginates the complete rendered CV without shrinking it. */
(function () {
  'use strict';

  const PAGE_WIDTH_PX = 794;
  const PAGE_HEIGHT_PX = 1123;
  const PAGE_WIDTH_MM = 210;
  const PAGE_HEIGHT_MM = 297;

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

  function getFullHeight(sheet) {
    const rect = sheet.getBoundingClientRect();
    return Math.max(
      Math.ceil(sheet.scrollHeight || 0),
      Math.ceil(rect.height || 0),
      Math.ceil(sheet.querySelector('.preview-content')?.scrollHeight || 0)
    );
  }

  function makePageCanvas(sourceCanvas, startY, pageHeight) {
    const page = document.createElement('canvas');
    page.width = sourceCanvas.width;
    page.height = pageHeight;
    const context = page.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar uma página do PDF.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, page.width, page.height);
    const sliceHeight = Math.min(pageHeight, sourceCanvas.height - startY);
    if (sliceHeight > 0) {
      context.drawImage(
        sourceCanvas,
        0, startY, sourceCanvas.width, sliceHeight,
        0, 0, sourceCanvas.width, sliceHeight
      );
    }
    return page;
  }

  async function exportPdf(source, filename) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    const stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed!important;left:0!important;top:0!important;width:794px!important;height:auto!important;overflow:visible!important;z-index:-1!important;pointer-events:none!important;opacity:0!important;background:#fff!important;';
    const sheet = source.cloneNode(true);
    sheet.removeAttribute('id');
    sheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    sheet.dataset.model = source.dataset.model || 'classic';
    sheet.style.cssText += ';display:block!important;position:relative!important;width:794px!important;min-width:794px!important;max-width:794px!important;height:auto!important;min-height:1123px!important;max-height:none!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;transform:none!important;';
    sheet.querySelectorAll('.big-watermark').forEach(node => node.remove());
    sheet.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    sheet.querySelectorAll('img').forEach(img => {
      img.removeAttribute('crossorigin');
      if (img.getAttribute('src')) img.style.visibility = 'visible';
    });
    const content = sheet.querySelector('.preview-content');
    if (content) {
      content.style.transform = 'none';
      content.style.height = 'auto';
      content.style.maxHeight = 'none';
      content.style.overflow = 'visible';
    }

    stage.appendChild(sheet);
    document.body.appendChild(stage);

    try {
      await waitForAssets(sheet);
      const fullHeight = getFullHeight(sheet);
      const canvas = await window.html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        width: PAGE_WIDTH_PX,
        height: fullHeight,
        windowWidth: PAGE_WIDTH_PX,
        windowHeight: Math.max(PAGE_HEIGHT_PX, fullHeight),
        scrollX: 0,
        scrollY: 0
      });

      const pageHeightPx = Math.round(canvas.width * PAGE_HEIGHT_MM / PAGE_WIDTH_MM);
      const pageCount = Math.max(1, Math.ceil(canvas.height / pageHeightPx));
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

      for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
        if (pageIndex > 0) pdf.addPage('a4', 'portrait');
        const pageCanvas = makePageCanvas(canvas, pageIndex * pageHeightPx, pageHeightPx);
        const image = pageCanvas.toDataURL('image/jpeg', 0.96);
        pdf.addImage(image, 'JPEG', 0, 0, PAGE_WIDTH_MM, PAGE_HEIGHT_MM, undefined, 'FAST');
        pageCanvas.width = 1;
        pageCanvas.height = 1;
      }

      pdf.save(filename);
      return { pages: pageCount };
    } finally {
      stage.remove();
    }
  }

  window.CVFlashPdf = { exportPdf };
})();
