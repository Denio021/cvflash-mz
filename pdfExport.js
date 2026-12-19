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

  function findCleanPageBreak(canvas, idealY, minY) {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return idealY;
    // Only break on a truly blank raster row: this avoids cutting through glyphs.
    // Scan the whole printable width rather than sparse sample points.
    const left = Math.floor(canvas.width * 0.025);
    const width = Math.ceil(canvas.width * 0.95);
    for (let y = Math.min(idealY, canvas.height - 1); y >= Math.max(minY, 1); y -= 2) {
      const row = context.getImageData(left, y, width, 1).data;
      let hasInk = false;
      for (let i = 0; i < row.length; i += 4) {
        if (row[i] < 242 || row[i + 1] < 242 || row[i + 2] < 242) {
          hasInk = true;
          break;
        }
      }
      if (!hasInk) return y;
    }
    // No safe blank row was found near the ideal page end.
    // Use the exact A4 boundary rather than moving into a later section.
    return idealY;
  }

  function makePageCanvas(sourceCanvas, startY, endY, pageHeight) {
    const page = document.createElement('canvas');
    page.width = sourceCanvas.width;
    page.height = pageHeight;
    const context = page.getContext('2d');
    if (!context) throw new Error('Não foi possível preparar uma página do PDF.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, page.width, page.height);
    const sliceHeight = Math.max(0, Math.min(endY, sourceCanvas.height) - startY);
    if (sliceHeight > 0) {
      context.drawImage(sourceCanvas, 0, startY, sourceCanvas.width, sliceHeight, 0, 0, page.width, sliceHeight);
    }
    return page;
  }

  async function exportPdf(source, filename) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    const model = source.dataset.model || 'classic';
    const usesFixedA4Layout = model === 'executive' || model === 'corporate';
    // For Executive/Corporate, render at the same CSS width and viewport as the
    // live preview. Their typography uses fixed px values, so forcing 794px
    // changes line wrapping and makes the PDF content end much higher.
    const previewWidth = Math.max(1, Math.round(source.offsetWidth || source.getBoundingClientRect().width || PAGE_WIDTH_PX));
    const viewportWidth = Math.max(1, Math.round(window.innerWidth || previewWidth));
    const renderWidth = usesFixedA4Layout ? previewWidth : PAGE_WIDTH_PX;
    const renderScale = usesFixedA4Layout
      ? Math.max(2, (PAGE_WIDTH_PX / renderWidth) * 2)
      : 2;

    const stage = document.createElement('div');
    // Preserve the CSS scope used by the live preview for Executive and Corporate.
    stage.classList.add('create-page', 'pdf-export-stage');
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = `position:fixed!important;left:-10000px!important;top:0!important;width:${renderWidth}px!important;height:auto!important;overflow:visible!important;z-index:-1!important;pointer-events:none!important;opacity:1!important;background:#fff!important;`;
    const sheet = source.cloneNode(true);
    sheet.removeAttribute('id');
    sheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    sheet.dataset.model = source.dataset.model || 'classic';
    // Classic keeps its proven export path. Executive and Corporate keep the
    // live preview's responsive width and aspect ratio instead of being forced
    // into a wider 794px layout with different line wrapping.
    sheet.style.cssText += usesFixedA4Layout
      ? `;display:block!important;position:relative!important;width:${renderWidth}px!important;min-width:${renderWidth}px!important;max-width:${renderWidth}px!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;transform:none!important;`
      : ';display:block!important;position:relative!important;width:794px!important;min-width:794px!important;max-width:794px!important;height:auto!important;min-height:1123px!important;max-height:none!important;margin:0!important;box-sizing:border-box!important;overflow:visible!important;transform:none!important;';
    sheet.querySelectorAll('.big-watermark').forEach(node => node.remove());
    sheet.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    sheet.querySelectorAll('img').forEach(img => {
      img.removeAttribute('crossorigin');
      if (img.getAttribute('src')) img.style.visibility = 'visible';
    });
    const content = sheet.querySelector('.preview-content');
    if (content) {
      content.style.transform = 'none';
      if (usesFixedA4Layout) {
        // Match the live preview: the A4 sheet has a definite height and its
        // inner flex container fills that height, allowing the grid body to
        // distribute the available vertical space instead of collapsing up.
        content.style.setProperty('height', '100%', 'important');
        content.style.setProperty('min-height', '0', 'important');
        content.style.setProperty('max-height', 'none', 'important');
        content.style.setProperty('overflow', 'visible', 'important');
      } else {
        content.style.height = 'auto';
        content.style.maxHeight = 'none';
        content.style.overflow = 'visible';
      }
    }

    if (usesFixedA4Layout) {
      // Preserve pagination for genuinely long CVs: nested columns may extend
      // beyond the first A4 sheet and be measured by the existing page splitter.
      sheet.querySelectorAll('.cv-body, .cv-main, .cv-sidebar').forEach(node => {
        node.style.setProperty('overflow', 'visible', 'important');
      });
    }

    stage.appendChild(sheet);
    document.body.appendChild(stage);

    try {
      await waitForAssets(sheet);
      const fullHeight = getFullHeight(sheet);
      const canvas = await window.html2canvas(sheet, {
        scale: renderScale,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        width: renderWidth,
        height: fullHeight,
        windowWidth: usesFixedA4Layout ? viewportWidth : PAGE_WIDTH_PX,
        windowHeight: usesFixedA4Layout
          ? Math.max(1, Math.round(window.innerHeight || PAGE_HEIGHT_PX))
          : Math.max(PAGE_HEIGHT_PX, fullHeight),
        scrollX: 0,
        scrollY: 0
      });

      const pageHeightPx = Math.round(canvas.width * PAGE_HEIGHT_MM / PAGE_WIDTH_MM);
      const pageRanges = [];
      let pageStart = 0;
      while (pageStart < canvas.height) {
        const idealEnd = Math.min(pageStart + pageHeightPx, canvas.height);
        if (idealEnd >= canvas.height) { pageRanges.push([pageStart, canvas.height]); break; }
        const endY = findCleanPageBreak(
          canvas,
          idealEnd,
          Math.max(pageStart + Math.round(pageHeightPx * 0.82), idealEnd - 180)
        );
        pageRanges.push([pageStart, endY]);
        pageStart = endY;
      }
      const pageCount = Math.max(1, pageRanges.length);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

      for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
        if (pageIndex > 0) pdf.addPage('a4', 'portrait');
        const [startY, endY] = pageRanges[pageIndex];
        const pageCanvas = makePageCanvas(canvas, startY, endY, pageHeightPx);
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
