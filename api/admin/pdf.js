'use strict';

const { getAdminUser } = require('../../lib/admin-auth');

const ALLOWED_MODELS = new Set(['executive', 'corporate']);
const FIELD_LIMITS = {
  name: 180, role: 180, email: 254, phone: 60, location: 180,
  summary: 2500, experience: 4000, education: 3000, skills: 2500,
  languages: 1200, certificates: 1800
};

function isAllowedOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      (url.hostname === 'cvflash-mz.vercel.app' ||
       (url.hostname.startsWith('cvflash-mz-') && url.hostname.endsWith('.vercel.app')));
  } catch (_) {
    return false;
  }
}

function cleanFields(input) {
  const result = {};
  for (const [key, limit] of Object.entries(FIELD_LIMITS)) {
    const value = input && typeof input[key] === 'string' ? input[key] : '';
    const clean = Array.from(value).filter(char => {
      const code = char.charCodeAt(0);
      return !(code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127);
    }).join('').trim();
    if (clean.length > limit) throw new Error('FIELD_TOO_LONG');
    result[key] = clean;
  }
  return result;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await getAdminUser(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

  const origin = req.headers.origin || '';
  if (!isAllowedOrigin(origin)) {
    return res.status(400).json({ error: 'Origem não autorizada para gerar o PDF.' });
  }

  let browser;
  let stage = 'validar-pedido';
  try {
    const body = req.body || {};
    const model = String(body.model || '');
    if (!ALLOWED_MODELS.has(model)) {
      return res.status(400).json({ error: 'Este laboratório aceita apenas Executivo e Corporativo.' });
    }

    const fields = cleanFields(body.fields || {});
    const photoData = typeof body.photoData === 'string' ? body.photoData : '';
    if (photoData && (
      !photoData.startsWith('data:image/jpeg;base64,') ||
      !/^[A-Za-z0-9+/=]+$/.test(photoData.slice(23)) ||
      photoData.length > 1500000
    )) {
      return res.status(413).json({ error: 'A fotografia é inválida ou demasiado grande. Escolhe outra imagem.' });
    }

    if (!fields.name || !fields.role) {
      return res.status(400).json({ error: 'Preenche pelo menos o nome e a área profissional.' });
    }

    stage = 'carregar-dependencias';
    const chromium = (await import('@sparticuz/chromium')).default;
    const puppeteer = require('puppeteer-core');
    chromium.setGraphicsMode = false;
    stage = 'iniciar-chromium';
    browser = await puppeteer.launch({
      args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
      defaultViewport: { width: 794, height: 1123, deviceScaleFactor: 1 },
      executablePath: await chromium.executablePath(),
      headless: 'shell'
    });

    stage = 'abrir-pagina-cvflash';
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(30000);
    page.setDefaultTimeout(15000);
    await page.goto(origin + '/criar/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(
      () => typeof window.fillFormField === 'function' && typeof window.selectModel === 'function',
      { timeout: 30000 }
    );

    stage = 'montar-curriculo';
    await page.evaluate(({ fields, model, photoData }) => {
      if (typeof window.fillFormField !== 'function' || typeof window.selectModel !== 'function') {
        throw new Error('CV preview scripts did not initialize.');
      }
      for (const [key, value] of Object.entries(fields)) window.fillFormField(key, value);
      window.selectModel(model, false);
      if (typeof window.syncFormToPreview === 'function') window.syncFormToPreview();

      if (photoData) {
        const photo = document.getElementById('pPhoto');
        if (photo) {
          photo.src = photoData;
          photo.hidden = false;
        }
      }

      const source = document.getElementById('previewPaper');
      if (!source) throw new Error('CV preview not found.');
      const sheet = source.cloneNode(true);
      sheet.removeAttribute('id');
      sheet.querySelectorAll('.big-watermark').forEach(node => node.remove());
      sheet.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      document.body.className = 'create-page';
      document.body.innerHTML = '';
      document.body.appendChild(sheet);
      document.documentElement.style.cssText = 'margin:0;padding:0;width:210mm;background:#fff;';
      document.body.style.cssText = 'margin:0;padding:0;width:210mm;background:#fff;';
      sheet.style.setProperty('width', '210mm', 'important');
      sheet.style.setProperty('min-width', '210mm', 'important');
      sheet.style.setProperty('max-width', '210mm', 'important');
      sheet.style.setProperty('height', '297mm', 'important');
      sheet.style.setProperty('min-height', '297mm', 'important');
      sheet.style.setProperty('max-height', 'none', 'important');
      sheet.style.setProperty('aspect-ratio', 'auto', 'important');
      sheet.style.setProperty('overflow', 'visible', 'important');
      sheet.style.setProperty('box-sizing', 'border-box', 'important');
    }, { fields, model, photoData });

    stage = 'preparar-fontes-e-imagens';
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => undefined)));
    });
    await page.emulateMediaType('print');
    stage = 'converter-para-pdf';
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      scale: 1
    });

    const safeName = (fields.name || 'curriculo')
      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'curriculo';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="CVFLASH-' + safeName + '.pdf"');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(Buffer.from(pdf));
  } catch (error) {
    if (error.message === 'FIELD_TOO_LONG') {
      return res.status(413).json({ error: 'Um dos campos ultrapassa o limite permitido.' });
    }
    console.error('CVFLASH Chromium PDF error at stage ' + stage + ':', error);
    return res.status(500).json({
      error: 'Falha na etapa: ' + stage + '. ' + String(error && error.message || 'Erro desconhecido').slice(0, 240)
    });
  } finally {
    if (browser) {
      try { await browser.close(); } catch (_) {}
    }
  }
};

module.exports.config = { maxDuration: 60 };
