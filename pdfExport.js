/* CVFLASH PDF export — render the selected CV as one correctly-sized A4 page. */
(function () {
  'use strict';
  const PAGE_WIDTH_PX = 794;
  const PAGE_HEIGHT_PX = 1122;

  function waitFrame() {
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
    await waitFrame();
  }

  function measureContentHeight(content) {
    const contentRect = content.getBoundingClientRect();
    let bottom = contentRect.top;
    content.querySelectorAll('.cv-header,.cv-body,.cv-section,.cv-photo').forEach(node => {
      const rect = node.getBoundingClientRect();
      if (rect.height) bottom = Math.max(bottom, rect.bottom);
    });
    return Math.max(content.scrollHeight, bottom - contentRect.top, contentRect.height);
  }

  async function exportPdf(source, filename) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    const stage = document.createElement('div');
    // Reaplica o escopo CSS da página de criação à cópia usada no PDF.
    // Os modelos Executivo e Corporativo dependem de .create-page .preview-paper.
    stage.classList.add('create-page', 'pdf-export-stage');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed!important;left:-10000px!important;top:0!important;width:794px!important;height:1122px!important;overflow:hidden!important;z-index:99999!important;pointer-events:none!important;background:#fff!important;';
    const sheet = source.cloneNode(true);
    sheet.removeAttribute('id');
    sheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    sheet.dataset.model = source.dataset.model || 'classic';
    sheet.style.cssText += ';display:block!important;position:relative!important;width:794px!important;min-width:794px!important;max-width:794px!important;height:1122px!important;min-height:1122px!important;max-height:1122px!important;margin:0!important;box-sizing:border-box!important;overflow:hidden!important;transform:none!important;';
    sheet.querySelectorAll('.big-watermark').forEach(node => node.remove());
    sheet.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    sheet.querySelectorAll('img').forEach(img => {
      img.removeAttribute('crossorigin');
      if (img.getAttribute('src')) img.style.visibility = 'visible';
    });
    stage.appendChild(sheet);
    document.body.appendChild(stage);

    try {
      await waitForAssets(sheet);
      const content = sheet.querySelector('.preview-content');
      if (content) {
        content.style.transform = 'none';
        const naturalHeight = measureContentHeight(content);
        const availableHeight = PAGE_HEIGHT_PX - 64;
        const fitScale = naturalHeight > availableHeight ? availableHeight / naturalHeight : 1;
        content.style.transformOrigin = 'top left';
        content.style.transform = 'scale(' + fitScale.toFixed(4) + ')';
      }
      await waitFrame();
      const canvas = await window.html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        width: PAGE_WIDTH_PX,
        height: PAGE_HEIGHT_PX,
        windowWidth: PAGE_WIDTH_PX,
        windowHeight: PAGE_HEIGHT_PX,
        scrollX: 0,
        scrollY: 0
      });
      const image = canvas.toDataURL('image/jpeg', 0.97);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      pdf.addImage(image, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      pdf.save(filename);
      return { pages: 1 };
    } finally {
      stage.remove();
    }
  }
  window.CVFlashPdf = { exportPdf };
})();