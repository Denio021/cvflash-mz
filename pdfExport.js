/* CVFLASH PDF engine adapted from Resumify's MIT-licensed pagination/export approach.
 * Each logical CV section is measured against an A4 sheet, packed as a whole,
 * then each rendered sheet is captured separately with html2canvas and jsPDF.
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

  async function waitForAssets(sheet) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    const images = Array.from(sheet.querySelectorAll('img'));
    await Promise.all(images.map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(resolve => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));
    await waitFrame();
  }

  function extractHeaderAndBlocks(source) {
    const content = source.querySelector('.preview-content');
    if (!content) throw new Error('Não foi encontrado o conteúdo do currículo.');
    const children = Array.from(content.children);
    const firstHeading = children.findIndex(node => node.tagName === 'H4');
    const headerNodes = firstHeading < 0 ? children : children.slice(0, firstHeading);
    const headerHtml = headerNodes.map(node => node.outerHTML).join('');
    const blocks = [];
    for (let i = Math.max(firstHeading, 0); i < children.length;) {
      const heading = children[i];
      if (heading.tagName !== 'H4') { i++; continue; }
      const paragraph = children[i + 1] && children[i + 1].tagName === 'P' ? children[i + 1] : null;
      blocks.push(heading.outerHTML + (paragraph ? paragraph.outerHTML : ''));
      i += paragraph ? 2 : 1;
    }
    return { headerHtml, blocks };
  }

  // Same greedy, whole-section pagination strategy used by Resumify.
  function paginateBlocks(probeContent, headerHtml, blocks, availableHeightPx) {
    const pages = [];
    let currentBlocks = [];
    const remaining = blocks.slice();
    let headerOnThisPage = true;

    while (remaining.length) {
      const candidate = currentBlocks.concat(remaining[0]);
      probeContent.innerHTML = (headerOnThisPage ? headerHtml : '') + candidate.join('');
      const measuredHeight = probeContent.scrollHeight;
      if (measuredHeight <= availableHeightPx || currentBlocks.length === 0) {
        currentBlocks = candidate;
        remaining.shift();
      } else {
        pages.push({ header: headerOnThisPage, blocks: currentBlocks });
        currentBlocks = [];
        headerOnThisPage = false;
      }
    }
    if (currentBlocks.length || pages.length === 0) {
      pages.push({ header: headerOnThisPage, blocks: currentBlocks });
    }
    return pages;
  }

  // Use spare A4 height to balance the page instead of leaving the CV crowded at the top.
  function fillVerticalSpace(sheet, availableHeightPx) {
    const content = sheet.querySelector('.preview-content');
    if (!content) return;
    const sectionParagraphs = Array.from(content.querySelectorAll('p[id^="p"]:not(#pContact)'))
      .filter(node => node.textContent.trim() && !node.hidden);
    if (!sectionParagraphs.length) return;

    content.style.minHeight = '0px';
    sectionParagraphs.forEach(node => { node.style.marginBottom = '0px'; });
    const naturalHeight = content.scrollHeight;
    const freeSpace = Math.max(0, availableHeightPx - naturalHeight);
    if (freeSpace < 18) return;

    const spacing = Math.min(42, freeSpace / sectionParagraphs.length);
    sectionParagraphs.forEach(node => { node.style.marginBottom = spacing.toFixed(1) + 'px'; });
  }

  function makeSheet(source, page, index, total, headerHtml) {
    const sheet = source.cloneNode(false);
    sheet.removeAttribute('id');
    sheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    if (index > 0) sheet.classList.add('cvflash-pdf-continuation');
    sheet.dataset.model = source.dataset.model || 'classic';
    sheet.style.width = PAGE_WIDTH_PX + 'px';
    sheet.style.maxWidth = 'none';
    sheet.style.height = PAGE_HEIGHT_PX + 'px';
    sheet.style.minHeight = PAGE_HEIGHT_PX + 'px';
    sheet.style.maxHeight = PAGE_HEIGHT_PX + 'px';
    sheet.style.margin = '0';
    sheet.style.boxSizing = 'border-box';
    sheet.style.overflow = 'hidden';

    const content = document.createElement('div');
    content.className = 'preview-content';
    content.innerHTML = (page.header ? headerHtml : '') + page.blocks.join('');
    sheet.appendChild(content);

    const pageNumber = document.createElement('div');
    pageNumber.className = 'cvflash-pdf-page-number';
    pageNumber.textContent = total > 1 ? (index + 1) + ' / ' + total : '';
    sheet.appendChild(pageNumber);
    return sheet;
  }

  async function exportPdf(source, filename) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('O motor PDF ainda está a carregar. Actualiza a página e tenta novamente.');
    }

    const extracted = extractHeaderAndBlocks(source);
    const stage = document.createElement('div');
    stage.className = 'cvflash-pdf-stage';
    const probeSheet = source.cloneNode(false);
    probeSheet.removeAttribute('id');
    probeSheet.classList.add('pdf-export', 'cvflash-pdf-sheet');
    probeSheet.dataset.model = source.dataset.model || 'classic';
    probeSheet.style.width = PAGE_WIDTH_PX + 'px';
    probeSheet.style.height = PAGE_HEIGHT_PX + 'px';
    probeSheet.style.minHeight = PAGE_HEIGHT_PX + 'px';
    probeSheet.style.maxHeight = PAGE_HEIGHT_PX + 'px';
    probeSheet.style.overflow = 'hidden';
    const probeContent = document.createElement('div');
    probeContent.className = 'preview-content';
    probeSheet.appendChild(probeContent);
    stage.appendChild(probeSheet);
    document.body.appendChild(stage);

    try {
      await waitForAssets(source);
      probeContent.innerHTML = extracted.headerHtml;
      await waitFrame();
      const probeStyle = getComputedStyle(probeSheet);
      const padTop = parseFloat(probeStyle.paddingTop) || 0;
      const padBottom = parseFloat(probeStyle.paddingBottom) || 0;
      const availableHeight = PAGE_HEIGHT_PX - padTop - padBottom;
      const contentHeight = Math.max(0, availableHeight - 28);
      const pages = paginateBlocks(probeContent, extracted.headerHtml, extracted.blocks, contentHeight);
      const sheets = pages.map((page, index) => makeSheet(source, page, index, pages.length, extracted.headerHtml));
      sheets.forEach(sheet => stage.appendChild(sheet));
      probeSheet.remove();
      for (const sheet of sheets) {
        await waitForAssets(sheet);
        fillVerticalSpace(sheet, contentHeight);
      }

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      for (let i = 0; i < sheets.length; i++) {
        const sheet = sheets[i];
        await waitForAssets(sheet);
        const canvas = await window.html2canvas(sheet, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          width: PAGE_WIDTH_PX,
          height: PAGE_HEIGHT_PX,
          windowWidth: PAGE_WIDTH_PX,
          windowHeight: PAGE_HEIGHT_PX,
          scrollX: 0,
          scrollY: 0
        });
        const image = canvas.toDataURL('image/jpeg', 0.94);
        const ratio = canvas.height / canvas.width;
        let renderWidth = PAGE_WIDTH_MM;
        let renderHeight = renderWidth * ratio;
        if (renderHeight > PAGE_HEIGHT_MM) {
          renderHeight = PAGE_HEIGHT_MM;
          renderWidth = renderHeight / ratio;
        }
        const x = (PAGE_WIDTH_MM - renderWidth) / 2;
        const y = (PAGE_HEIGHT_MM - renderHeight) / 2;
        if (i > 0) pdf.addPage();
        pdf.addImage(image, 'JPEG', x, y, renderWidth, renderHeight, undefined, 'FAST');
      }
      pdf.save(filename);
      return { pages: sheets.length };
    } finally {
      stage.remove();
    }
  }

  window.CVFlashPdf = { exportPdf };
})();