/* CVFLASH legacy PDF generator restored: html2pdf.js + html2canvas + jsPDF bundle. */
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

  async function exportPdf(source, filename) {
    if (typeof window.html2pdf !== 'function') {
      throw new Error('O gerador PDF não carregou. Actualiza a página e tenta novamente.');
    }
    if (!source) throw new Error('Não foi encontrada a pré-visualização do currículo.');

    const model = source.dataset.model || 'classic';
    const clone = source.cloneNode(true);
    clone.removeAttribute('id');
    clone.classList.add('pdf-export');
    clone.dataset.model = model;
    clone.querySelectorAll('.big-watermark,[data-preview-only]').forEach(node => node.remove());
    clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    clone.querySelectorAll('img').forEach(img => {
      img.removeAttribute('crossorigin');
      if (img.getAttribute('src')) img.style.visibility = 'visible';
    });

    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:auto;overflow:visible;background:#fff;pointer-events:none;z-index:-1;';
    clone.style.width = '794px';
    clone.style.minWidth = '794px';
    clone.style.maxWidth = '794px';
    clone.style.height = '1122px';
    clone.style.minHeight = '1122px';
    clone.style.maxHeight = '1122px';
    clone.style.overflow = 'hidden';
    clone.style.margin = '0';
    clone.style.boxSizing = 'border-box';

    const content = clone.querySelector('.preview-content');
    if (content) {
      content.style.transform = 'none';
      content.style.width = '100%';
      content.style.minHeight = '0';
      content.style.maxHeight = 'none';
      content.style.overflow = 'visible';
    }

    host.appendChild(clone);
    document.body.appendChild(host);

    try {
      await waitForAssets(clone);
      if (content) {
        const availableHeight = model === 'corporate' ? 1025 : 1035;
        const naturalHeight = Math.max(content.scrollHeight, content.getBoundingClientRect().height);
        const scale = Math.min(1, availableHeight / Math.max(1, naturalHeight));
        content.style.transformOrigin = 'top left';
        content.style.transform = 'scale(' + scale.toFixed(4) + ')';
        content.style.width = (100 / scale).toFixed(3) + '%';
        await nextPaint();
      }

      await window.html2pdf().set({
        margin: 0,
        filename,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#ffffff',
          logging: false,
          width: 794,
          height: 1122,
          windowWidth: 794,
          windowHeight: 1122,
          scrollX: 0,
          scrollY: 0
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: [] }
      }).from(clone).save();

      return { pages: 1 };
    } finally {
      host.remove();
    }
  }

  window.CVFlashPdf = { exportPdf };
})();
