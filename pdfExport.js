/* CVFLASH PDF export — render the complete selected preview as one A4 page.
 * Cloning the full preview preserves CSS Grid placement, sidebars, photos and
 * model-specific backgrounds instead of rebuilding the CV from isolated blocks.
 */
(function () {
  'use strict';

  const PAGE_WIDTH_PX = 794;
  const PAGE_HEIGHT_PX = 1122;
  const PAGE_WIDTH_MM = 210;
  const PAGE_HEIGHT_MM = 297;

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

  async function exportPdf(source, filename) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    const stage = document.createElement('div');
    stage.className = 'cvflash-pdf-stage';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed!important;left:0!important;top:0!important;width:' + PAGE_WIDTH_PX + 'px!important;height:' + PAGE_HEIGHT_PX + 'px!important;overflow:hidden!important;z-index:-1!important;pointer-events:none!important;opacity:1!important;';

    const sheet = source.cloneNode(true);
    sheet.removeAttribute('id');
    sheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    sheet.dataset.model = source.dataset.model || 'classic';
    sheet.style.cssText += ';width:' + PAGE_WIDTH_PX + 'px!important;min-width:' + PAGE_WIDTH_PX + 'px!important;max-width:' + PAGE_WIDTH_PX + 'px!important;height:' + PAGE_HEIGHT_PX + 'px!important;min-height:' + PAGE_HEIGHT_PX + 'px!important;max-height:' + PAGE_HEIGHT_PX + 'px!important;margin:0!important;box-sizing:border-box!important;overflow:hidden!important;transform:none!important;';
    sheet.querySelectorAll('.big-watermark').forEach(node => node.remove());
    sheet.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    sheet.querySelectorAll('img').forEach(img => {
      img.removeAttribute('crossorigin');
      img.style.visibility = img.getAttribute('src') ? 'visible' : 'hidden';
    });
    stage.appendChild(sheet);
    document.body.appendChild(stage);

    try {
      await waitForAssets(sheet);
      const content = sheet.querySelector('.preview-content');
      if (content) {
        content.style.transform = 'none';
        const naturalHeight = Math.max(content.scrollHeight, content.getBoundingClientRect().height);
        const pagePadding = sheet.dataset.model === 'corporate' ? 48 : 92;
        const availableHeight = PAGE_HEIGHT_PX - pagePadding;
        const fitScale = naturalHeight > availableHeight ? availableHeight / naturalHeight : 1;
        content.style.transformOrigin = 'top left';
        content.style.transform = 'scale(' + fitScale.toFixed(4) + ')';
      }

      const canvas = await window.html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#f8f7f4',
        logging: false,
        width: PAGE_WIDTH_PX,
        height: PAGE_HEIGHT_PX,
        windowWidth: PAGE_WIDTH_PX,
        windowHeight: PAGE_HEIGHT_PX,
        scrollX: 0,
        scrollY: 0
      });

      const image = canvas.toDataURL('image/jpeg', 0.96);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      pdf.addImage(image, 'JPEG', 0, 0, PAGE_WIDTH_MM, PAGE_HEIGHT_MM, undefined, 'FAST');
      pdf.save(filename);
      return { pages: 1 };
    } finally {
      stage.remove();
    }
  }

  window.CVFlashPdf = { exportPdf };
})();
