'use strict';

let selectedModel = 'classic';
let currentLanguage = 'pt';
let paymentMethod = '';
// O download só é libertado depois de o servidor confirmar o pagamento na Kivora.
let paymentVerified = false;
let activePayment = null;
let activePaidAccess = null;
let paymentPollTimer = null;
let adminPdfLabEnabled = false;
let adminPdfAccessToken = '';
const FIELD_KEYS = ['name', 'role', 'email', 'phone', 'location', 'summary', 'experience', 'education', 'skills', 'languages', 'certificates'];
const REQUIRED_CHAT_FIELDS = ['name', 'email', 'phone', 'location', 'role', 'summary', 'education', 'experience', 'skills', 'languages', 'certificates'];
const REQUIRED_MANUAL_FIELDS = ['name', 'role', 'education', 'skills'];
const answers = Object.fromEntries(FIELD_KEYS.map(key => [key, '']));
let cvPhotoData = '';
let botBusy = false;
let chatHistory = [];

const I18N = {
  pt: {
    creatorBadge:'CRIADOR DE CURRÍCULOS', backHome:'← Voltar à página inicial', creatorEyebrow:'ÁREA DE CRIAÇÃO',
    creatorTitle:'Vamos construir o teu <em>currículo.</em>', creatorDescription:'Conversa com o assistente ou preenche os teus dados manualmente. Acompanha a pré-visualização e prepara o teu PDF.',
    builderBadge:'CRIADOR DE CURRÍCULOS', chooseModel:'1. Escolhe o modelo', changeModel:'Podes alterar a qualquer momento.', classic:'Clássico', classicDesc:'Tradicional', executive:'Executivo', executiveDesc:'Moderno', corporate:'Corporativo', corporateDesc:'Versátil',
    privacyLink:'Política de privacidade', assistantTab:'✧ Assistente IA', manualTab:'☷ Preencher manualmente', progressTitle:'Progresso do currículo', progressUnit:'etapas',
    assistantName:'Assistente IA CVFLASH', assistantSubtitle:'Conversa inteligente, guiada e focada no teu currículo.', chatPlaceholder:'Escreve a tua resposta...', addPhoto:'＋ Adicionar fotografia', photoOptional:'Opcional · Executivo e Corporativo', chatHint:'Podes responder naturalmente, pedir ajuda e corrigir informações. O assistente mantém a conversa focada no teu currículo.',
    fullName:'Nome completo', targetRole:'Área / profissão pretendida', emailLabel:'Email', phoneLabel:'Telefone', locationLabel:'Localização', photoLabel:'Fotografia profissional', photoHelp:'Opcional · disponível nos modelos Executivo e Corporativo', photoInstructions:'Escolhe uma fotografia nítida, de rosto e ombros.', summaryLabel:'Resumo profissional', experienceLabel:'Experiência profissional', experienceHelp:'Se procuras o primeiro emprego, marca a opção abaixo. Também podes indicar projectos, voluntariado ou estágios reais.', educationLabel:'Formação académica', skillsLabel:'Habilidades', languagesLabel:'Idiomas', certificatesLabel:'Certificados e cursos adicionais', formHint:'Revê os teus dados. A IA pode corrigir e organizar o texto sem inventar informações.', finishButton:'Finalizar e organizar currículo →',
    previewEyebrow:'2. PRÉ-VISUALIZAÇÃO', previewTitle:'O teu currículo em tempo real', previewTag:'PRÉVIA ·', watermarkLabel:'COM MARCA DE ÁGUA', profileHeading:'PERFIL PROFISSIONAL', experienceHeading:'EXPERIÊNCIA PROFISSIONAL', educationHeading:'FORMAÇÃO ACADÉMICA', skillsHeading:'COMPETÊNCIAS', languagesHeading:'IDIOMAS', certificatesHeading:'CERTIFICADOS E CURSOS', finalPdfTitle:'O teu PDF final, sem marca de água.', finalPdfDescription:'Confere os teus dados antes de avançar para a etapa de pagamento.', priceLabel:'Preço por currículo', unlockButton:'Desbloquear PDF · 40 MT', paymentNote:'M-Pesa disponível · confirmação de pagamento necessária', footerText:'© 2026 CVFLASH · Feito para Moçambique 🇲🇿', phName:'Ex.: Ana Maria João', phRole:'Ex.: Assistente administrativa', phEmail:'name@email.com', phPhone:'+258 8X XXX XXXX', phLocation:'Cidade, Moçambique', phSummary:'Fala brevemente sobre ti e os teus objectivos...', phExperience:'Empresa, cargo e responsabilidades; ou projectos, voluntariado e estágios relevantes...', phEducation:'Instituição, curso e ano...', phSkills:'Ex.: Comunicação, Excel, trabalho em equipa...', phLanguages:'Ex.: Português — fluente; Inglês — básico', phCertificates:'Indica apenas formações e certificados que concluíste.',
    intro:'Olá! Sou o assistente inteligente do CVFLASH. Vou ajudar-te a construir um currículo profissional, passo a passo. Podes responder com as tuas próprias palavras, pedir ajuda ou corrigir qualquer informação. Para começarmos, qual é o teu nome completo?',
    networkError:'Ocorreu um erro ao processar a tua mensagem. Por favor, volta a enviar a mesma mensagem. Mantive o texto na caixa para poderes tentar novamente.',
    reviewStart:'Já reunimos as informações principais. Vou agora rever e organizar o teu currículo.', reviewLoading:'A rever o teu currículo com IA…', reviewSuccess:'Currículo organizado! Corrigi a escrita e melhorei a apresentação sem inventar informações. Revê os campos antes de continuar.',
    reviewError:'Não foi possível ligar à IA. Confirma se a chave GEMINI_API_KEY está configurada na Vercel. Os teus dados continuam preenchidos e podes editá-los manualmente.',
    missingFields:'Para concluir o currículo, precisamos do nome, email (ou “Não informado”), telefone (ou “Não informado”), localização (ou “Não informado”), área pretendida, perfil profissional, formação, experiência, habilidades, idiomas e certificados.',
    noContent:'Preenche primeiro alguns campos do currículo.', organizing:'A organizar…', finishButtonIdle:'Finalizar e organizar currículo →', photoBadType:'Formato não suportado. Usa JPG, PNG ou WEBP.', photoTooLarge:'A imagem deve ter no máximo 5 MB.', photoReady:'Fotografia adicionada com sucesso.', photoReadError:'Não foi possível ler a fotografia. Tenta novamente.', photoDefault:'Escolhe uma fotografia nítida, de rosto e ombros.',
    previewName:'O TEU NOME COMPLETO', previewRole:'A tua área profissional', previewContact:'email · telefone · localização', previewSummary:'O teu resumo profissional aparecerá aqui.', previewExperience:'À procura da primeira oportunidade profissional.', previewEducation:'A tua formação académica aparecerá aqui.', previewSkills:'As tuas habilidades aparecerão aqui.', previewLanguages:'Os teus idiomas aparecerão aqui.', previewCertificates:'Os teus certificados aparecerão aqui.'
  },
  en: {
    creatorBadge:'CV CREATOR', backHome:'← Back to home page', creatorEyebrow:'CREATION AREA', creatorTitle:'Let’s build your <em>CV.</em>', creatorDescription:'Chat with the assistant or enter your details manually. Follow the live preview and prepare your PDF.',
    builderBadge:'CV CREATOR', chooseModel:'1. Choose a template', changeModel:'You can change it at any time.', classic:'Classic', classicDesc:'Traditional', executive:'Executive', executiveDesc:'Modern', corporate:'Corporate', corporateDesc:'Versatile',
    privacyLink:'Privacy policy', assistantTab:'✧ AI assistant', manualTab:'☷ Fill in manually', progressTitle:'CV progress', progressUnit:'steps',
    assistantName:'CVFLASH AI assistant', assistantSubtitle:'A guided, intelligent conversation focused on your CV.', chatPlaceholder:'Type your answer...', addPhoto:'＋ Add photograph', photoOptional:'Optional · Executive and Corporate', chatHint:'Answer naturally, ask for help and correct information. The assistant will keep the conversation focused on your CV.',
    fullName:'Full name', targetRole:'Target role / profession', emailLabel:'Email', phoneLabel:'Phone', locationLabel:'Location', photoLabel:'Professional photograph', photoHelp:'Optional · available in Executive and Corporate templates', photoInstructions:'Choose a clear head-and-shoulders photograph.', summaryLabel:'Professional summary', experienceLabel:'Work experience', experienceHelp:'If you are seeking your first job, select the option below. You can also add real projects, volunteering or internships.', educationLabel:'Education', skillsLabel:'Skills', languagesLabel:'Languages', certificatesLabel:'Certificates and additional courses', formHint:'Review your details. AI can correct and organize the text without inventing information.', finishButton:'Finish and organize CV →',
    previewEyebrow:'2. LIVE PREVIEW', previewTitle:'Your CV in real time', previewTag:'PREVIEW ·', watermarkLabel:'WITH WATERMARK', profileHeading:'PROFESSIONAL PROFILE', experienceHeading:'WORK EXPERIENCE', educationHeading:'EDUCATION', skillsHeading:'SKILLS', languagesHeading:'LANGUAGES', certificatesHeading:'CERTIFICATES AND COURSES', finalPdfTitle:'Your final PDF, without a watermark.', finalPdfDescription:'Check your details before moving to the payment step.', priceLabel:'Price per CV', unlockButton:'Unlock PDF · 40 MT', paymentNote:'M-Pesa available · payment confirmation required', footerText:'© 2026 CVFLASH · Made for Mozambique 🇲🇿', phName:'e.g. Ana Maria João', phRole:'e.g. Administrative assistant', phEmail:'name@email.com', phPhone:'+258 8X XXX XXXX', phLocation:'City, Mozambique', phSummary:'Briefly describe yourself and your career goals...', phExperience:'Company, role and responsibilities; or relevant projects, volunteering and internships...', phEducation:'Institution, course and year...', phSkills:'e.g. Communication, Excel, teamwork...', phLanguages:'e.g. Portuguese — fluent; English — basic', phCertificates:'List only courses and certificates you have completed.',
    intro:'Hello! I am the CVFLASH smart assistant. I will help you build a professional CV step by step. Answer in your own words, ask for help or correct any information. To begin, what is your full name?',
    networkError:'Something went wrong while processing your message. Please send the same message again. I have kept it in the text box so you can retry.',
    reviewStart:'We have collected the main information. I will now review and organize your CV.', reviewLoading:'Reviewing your CV with AI…', reviewSuccess:'CV organized! I corrected the writing and improved its presentation without inventing information. Review the fields before continuing.',
    reviewError:'Could not connect to the AI. Check whether GEMINI_API_KEY is configured in Vercel. Your details are still filled in and can be edited manually.',
    missingFields:'To complete your CV, provide your name, email (or “Not provided”), phone (or “Not provided”), location (or “Not provided”), target role, professional profile, education, experience, skills, languages and certificates.',
    noContent:'Fill in some CV fields first.', organizing:'Organizing…', finishButtonIdle:'Finish and organize CV →', photoBadType:'Unsupported format. Use JPG, PNG or WEBP.', photoTooLarge:'The image must be no larger than 5 MB.', photoReady:'Photograph added successfully.', photoReadError:'Could not read the photograph. Please try again.', photoDefault:'Choose a clear head-and-shoulders photograph.',
    previewName:'YOUR FULL NAME', previewRole:'Your professional field', previewContact:'email · phone · location', previewSummary:'Your professional summary will appear here.', previewExperience:'Seeking a first professional opportunity.', previewEducation:'Your education will appear here.', previewSkills:'Your skills will appear here.', previewLanguages:'Your languages will appear here.', previewCertificates:'Your certificates will appear here.'
  }
};


function trackAnalyticsEvent(eventName) {
  const allowed = ['page_view', 'buy_click', 'payment_started'];
  if (!allowed.includes(eventName)) return;
  try {
    let visitorId = localStorage.getItem('cvflash_analytics_visitor');
    if (!/^[0-9a-f-]{36}$/i.test(visitorId || '')) {
      visitorId = crypto.randomUUID();
      localStorage.setItem('cvflash_analytics_visitor', visitorId);
    }
    let sessionId = sessionStorage.getItem('cvflash_analytics_session');
    if (!/^[0-9a-f-]{36}$/i.test(sessionId || '')) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem('cvflash_analytics_session', sessionId);
    }
    const ua = navigator.userAgent || '';
    const device = /ipad|tablet|playbook|silk/i.test(ua) ? 'tablet' : (/mobile|android|iphone|ipod/i.test(ua) ? 'mobile' : 'desktop');
    fetch('/api/track-analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: eventName, visitorId, sessionId, device, page: location.pathname.slice(0, 120) }),
      keepalive: true
    }).catch(() => {});
  } catch (_) {}
}

function t(key) { return (I18N[currentLanguage] && I18N[currentLanguage][key]) || I18N.pt[key] || key; }
function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach(element => {
    const key = element.dataset.i18n;
    if (key === 'creatorTitle') element.innerHTML = t(key);
    else element.textContent = t(key);
  });
  const input = document.getElementById('chatInput');
  if (input) input.placeholder = t('chatPlaceholder');
  document.querySelectorAll('[data-i18n-placeholder]').forEach(element => { element.placeholder = t(element.dataset.i18nPlaceholder); });
  document.querySelectorAll('.lang').forEach(button => {
    const active = button.dataset.lang === currentLanguage;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const modelLabel = document.getElementById('selectedModelLabel');
  if (modelLabel) modelLabel.textContent = t(selectedModel);
  updatePreview();
}

function selectModel(model, scroll = true) {
  if (!['classic', 'executive', 'corporate'].includes(model)) return;
  selectedModel = model;
  if (!adminPdfLabEnabled) { paymentVerified = false; activePaidAccess = null; }
  document.querySelectorAll('.model-card,.create-model-option').forEach(card => {
    const active = card.dataset.model === model;
    card.classList.toggle('selected', active);
    card.setAttribute('aria-pressed', String(active));
  });
  const paper = document.getElementById('previewPaper');
  if (paper) paper.dataset.model = model;
  const label = document.getElementById('selectedModelLabel');
  if (label) label.textContent = t(model);
  updatePreview();
  const preview = document.getElementById('preview');
  if (scroll && preview) preview.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setTab(tab) {
  if (!['assistant', 'manual'].includes(tab)) return;
  document.querySelectorAll('.tab').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.panel').forEach(panel => panel.classList.toggle('active', panel.id === tab + 'Panel'));
}

function setLanguage(language) {
  if (!['pt', 'en'].includes(language) || language === currentLanguage) return;
  currentLanguage = language;
  document.documentElement.lang = language;
  applyTranslations();
  addMessage('bot', language === 'pt' ? 'Idioma alterado. Continuamos a construir o teu currículo.' : 'Language changed. Let’s continue building your CV.');
}

function addMessage(type, text) {
  const box = document.getElementById('chatMessages');
  if (!box) return null;
  const element = document.createElement('div');
  element.className = 'message ' + type;
  element.textContent = String(text || '');
  box.appendChild(element);
  box.scrollTop = box.scrollHeight;
  return element;
}

function fillFormField(key, value) {
  if (!FIELD_KEYS.includes(key) || typeof value !== 'string') return;
  answers[key] = value.trim();
  const input = document.querySelector(`#cvForm [name="${key}"]`);
  if (input) input.value = value.trim();
  updateProgress();
}

function syncFormToPreview() {
  const form = document.getElementById('cvForm');
  FIELD_KEYS.forEach(key => {
    const element = form && form.elements.namedItem(key);
    if (element) answers[key] = String(element.value || '').trim();
  });
  updatePreview();
  updateProgress();
}

function resetBot() {
  chatHistory = [];
  FIELD_KEYS.forEach(key => fillFormField(key, ''));
  const box = document.getElementById('chatMessages');
  if (box) box.innerHTML = '';
  const openingMessage = t('intro');
  addMessage('bot', openingMessage);
  chatHistory.push({ role: 'assistant', content: openingMessage });
  updatePreview();
  updateProgress();
}


function updateProgress() {
  const completed = REQUIRED_CHAT_FIELDS.filter(key => Boolean(String(answers[key] || '').trim())).length;
  const label = document.getElementById('progressLabel');
  const bar = document.getElementById('progressBar');
  if (label) label.textContent = currentLanguage === 'pt' ? `${completed} de ${REQUIRED_CHAT_FIELDS.length} etapas` : `${completed} of ${REQUIRED_CHAT_FIELDS.length} steps`;
  if (bar) bar.style.width = `${completed / REQUIRED_CHAT_FIELDS.length * 100}%`;
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const send = document.querySelector('.send-btn');
  const value = input ? input.value.trim() : '';
  if (!value || botBusy) return;
  const userMessage = addMessage('user', value);
  chatHistory.push({ role: 'user', content: value });
  if (input) input.value = '';
  botBusy = true;
  if (send) send.disabled = true;
  if (input) input.disabled = true;
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assistant', language: currentLanguage, model: selectedModel, message: value, history: chatHistory.slice(-16), fields: answers })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Assistant unavailable');
    if (data.fields && typeof data.fields === 'object') {
      FIELD_KEYS.forEach(key => {
        const valueFromAI = data.fields[key];
        if (typeof valueFromAI === 'string' && valueFromAI.trim()) fillFormField(key, valueFromAI);
      });
    }
    const reply = typeof data.reply === 'string' && data.reply.trim() ? data.reply.trim() : (currentLanguage === 'pt' ? 'Obrigado. Vamos continuar a completar o teu currículo.' : 'Thank you. Let’s continue completing your CV.');
    addMessage('bot', reply);
    chatHistory.push({ role: 'assistant', content: reply });
    updatePreview();
    if (data.ready === true) {
      addMessage('bot', t('reviewStart'));
      botBusy = false;
      if (input) input.disabled = false;
      if (send) send.disabled = false;
      await organizeCV('chat');
    }
  } catch (error) {
    console.error('CVFLASH assistant error:', error);
    if (userMessage) userMessage.remove();
    if (chatHistory.length && chatHistory[chatHistory.length - 1].role === 'user') chatHistory.pop();
    if (input) input.value = value;
    addMessage('bot', t('networkError'));
  } finally {
    botBusy = false;
    if (send) send.disabled = false;
    if (input) { input.disabled = false; input.focus(); }
  }
}

async function finishBot() { await organizeCV('chat'); }

async function organizeCV(source = 'manual') {
  if (botBusy) return;
  readForm();
  if (!Object.values(answers).some(value => value.trim())) {
    alert(t('noContent'));
    return;
  }
  const requiredForSource = source === 'chat' ? REQUIRED_CHAT_FIELDS : REQUIRED_MANUAL_FIELDS;
  const missing = requiredForSource.filter(key => !answers[key].trim());
  if (missing.length) {
    alert(t('missingFields'));
    return;
  }

  botBusy = true;
  const send = document.querySelector('.send-btn');
  const finishButton = document.getElementById('finishFormBtn');
  if (send) send.disabled = true;
  if (finishButton) { finishButton.disabled = true; finishButton.textContent = t('organizing'); }
  if (source === 'chat') addMessage('bot', t('reviewLoading'));

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'format', language: currentLanguage, model: selectedModel, fields: answers })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Gemini review unavailable');
    if (data.fields && typeof data.fields === 'object') {
      FIELD_KEYS.forEach(key => {
        if (typeof data.fields[key] === 'string' && data.fields[key].trim()) fillFormField(key, data.fields[key]);
      });
    }
    if (source === 'chat') addMessage('bot', t('reviewSuccess'));
    else alert(t('reviewSuccess'));
  } catch (error) {
    console.error('CVFLASH review error:', error);
    if (source === 'chat') addMessage('bot', t('reviewError'));
    else alert(t('reviewError'));
  } finally {
    syncFormToPreview();
    const preview = document.getElementById('preview');
    if (preview) preview.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    botBusy = false;
    if (send) send.disabled = false;
    if (finishButton) { finishButton.disabled = false; finishButton.textContent = t('finishButtonIdle'); }
  }
}

function readForm() {
  const form = document.getElementById('cvForm');
  FIELD_KEYS.forEach(key => {
    const field = form && form.elements.namedItem(key);
    if (field && field.type !== 'file') answers[key] = String(field.value || '').trim();
  });
}

function updatePreview() {
  readForm();
  const get = (key, placeholder) => answers[key] || placeholder;
  const paper = document.getElementById('previewPaper');
  if (paper) paper.dataset.model = selectedModel;
  const text = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
  text('pName', get('name', t('previewName')).toUpperCase());
  text('pRole', get('role', t('previewRole')));
  text('pContact', [answers.email, answers.phone, answers.location].filter(value => value && !/^(não informado|not provided)$/i.test(value.trim())).join(' · ') || t('previewContact'));
  text('pSummary', get('summary', t('previewSummary')));
  const experienceText = String(answers.experience || '').trim();
  const noProfessionalExperience = /^(sem experiência profissional|no professional experience)$/i.test(experienceText);
  const experienceHeading = document.querySelector('[data-i18n="experienceHeading"]');
  if (experienceHeading) {
    experienceHeading.textContent = noProfessionalExperience
      ? (currentLanguage === 'pt' ? 'PRIMEIRO EMPREGO' : 'FIRST JOB')
      : t('experienceHeading');
  }
  const experienceDisplay = noProfessionalExperience
    ? (currentLanguage === 'pt'
        ? 'À procura da primeira oportunidade profissional na área de ' + (answers.role || 'interesse') + '.'
        : 'Seeking a first professional opportunity in ' + (answers.role || 'the chosen field') + '.')
    : get('experience', t('previewExperience'));
  text('pExperience', experienceDisplay);
  text('pEducation', get('education', t('previewEducation')));
  text('pSkills', get('skills', t('previewSkills')));
  text('pLanguages', get('languages', t('previewLanguages')));
  text('pCertificates', get('certificates', t('previewCertificates')));
  const photo = document.getElementById('pPhoto');
  if (photo) {
    if (cvPhotoData && (selectedModel === 'executive' || selectedModel === 'corporate')) {
      photo.src = cvPhotoData;
      photo.hidden = false;
    } else {
      photo.removeAttribute('src');
      photo.hidden = true;
    }
  }
}

function handlePhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  const status = document.getElementById(event.target.id === 'chatPhoto' ? 'chatPhotoStatus' : 'photoStatus');
  if (!file) {
    cvPhotoData = '';
    if (status) status.textContent = t('photoDefault');
    updatePreview();
    return;
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    event.target.value = '';
    if (status) status.textContent = t('photoBadType');
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    event.target.value = '';
    if (status) status.textContent = t('photoTooLarge');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const maxWidth = 900;
      const maxHeight = 1100;
      const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        cvPhotoData = String(reader.result || '');
      } else {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        cvPhotoData = canvas.toDataURL('image/jpeg', 0.86);
      }
      if (status) status.textContent = t('photoReady');
      updatePreview();
    };
    image.onerror = () => { if (status) status.textContent = t('photoReadError'); };
    image.src = String(reader.result || '');
  };
  reader.onerror = () => { if (status) status.textContent = t('photoReadError'); };
  reader.readAsDataURL(file);
}

// O bloco de pagamento é mantido como demonstração até à última fase do projecto.
function openPayment() {
  trackAnalyticsEvent('buy_click');
  updatePreview();
  const modal = document.getElementById('paymentModal');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  const download = document.getElementById('downloadPdfBtn');
  if (download) download.hidden = true;
  const payButton = document.getElementById('payBtn');
  if (payButton) payButton.hidden = false;
  verifyStoredModelAccess(selectedModel).then(valid => {
    if (!modal.classList.contains('show')) return;
    if (valid === true) {
      if (download) download.hidden = false;
      if (payButton) payButton.hidden = true;
      setPaymentMessage('Este modelo já foi pago e continua disponível para descarregar dentro do prazo de 3 dias.');
    } else if (valid === null) {
      if (download) download.hidden = true;
      if (payButton) payButton.hidden = true;
      setPaymentMessage('Não foi possível validar o acesso neste momento. Tenta novamente mais tarde e não efectues outro pagamento enquanto a validação estiver indisponível.');
    } else {
      if (download) download.hidden = true;
      if (payButton) payButton.hidden = false;
      if (payButton) {
        payButton.disabled = !paymentMethod;
        payButton.textContent = paymentMethod ? 'Continuar com ' + paymentMethod : 'Selecciona um método';
      }
    }
  });
}
function closePayment() {
  const modal = document.getElementById('paymentModal');
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}
function selectPayment(method, element) {
  paymentMethod = method;
  document.querySelectorAll('.payment-option').forEach(option => option.classList.remove('chosen'));
  element.classList.add('chosen');
  const button = document.getElementById('payBtn');
  button.disabled = false;
  button.textContent = 'Continuar com ' + method;
}
function setPaymentMessage(message) {
  const notice = document.querySelector('.payment-notice');
  if (notice) notice.textContent = message;
}
function saveActivePayment() {
  try {
    if (activePayment) localStorage.setItem('cvflash_active_payment', JSON.stringify(activePayment));
    else localStorage.removeItem('cvflash_active_payment');
  } catch (error) {
    console.warn('Could not persist CVFLASH payment session:', error);
  }
}
function restoreActivePayment() {
  try {
    const saved = JSON.parse(localStorage.getItem('cvflash_active_payment') || 'null');
    if (saved && /^CVF-[0-9a-f-]{36}$/i.test(saved.reference || '') && /^[0-9a-f]{64}$/i.test(saved.token || '') && typeof saved.phone === 'string' && ['classic','executive','corporate'].includes(saved.model)) {
      activePayment = saved;
      if (selectedModel !== saved.model) selectModel(saved.model, false);
      const button = document.getElementById('payBtn');
      if (button) {
        button.disabled = false;
        button.textContent = saved.created ? 'Verificar novamente' : 'Retomar pagamento';
      }
      setPaymentMessage('Existe um pedido de pagamento em aberto. Não inicies outro pagamento; podes retomar a verificação deste pedido.');
    }
  } catch (error) {
    console.warn('Could not restore CVFLASH payment session:', error);
  }
}
async function requestPayment() {
  const phone = document.getElementById('paymentPhone').value.trim();
  const button = document.getElementById('payBtn');
  if (activePayment && activePayment.created) {
    startPaymentPolling();
    button.disabled = true;
    button.textContent = 'A verificar pagamento…';
    setPaymentMessage('A verificar o mesmo pedido. Não será criada uma nova cobrança.');
    return;
  }
  if (!paymentMethod) { alert('Selecciona M-Pesa ou e-Mola.'); return; }
  if (!phone && !activePayment) { alert('Introduz o número usado no pagamento.'); return; }

  if (!activePayment) {
    activePayment = {
      reference: 'CVF-' + crypto.randomUUID(),
      token: Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join(''),
      phone,
      method: paymentMethod,
      model: selectedModel,
      created: false
    };
    saveActivePayment();
  }

  trackAnalyticsEvent('payment_started');
  trackAnalyticsEvent('payment_started');
  button.disabled = true;
  button.textContent = 'A iniciar pagamento…';
  setPaymentMessage('A contactar a Kivora. O mesmo pedido será reutilizado se for necessário tentar novamente.');
  try {
    const response = await fetch('/api/create-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: activePayment.phone, reference: activePayment.reference, token: activePayment.token, model: activePayment.model })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível iniciar o pagamento.');
    activePayment.created = true;
    saveActivePayment();
    if (data.status === 'paid') {
      confirmPaymentSuccess();
      return;
    }
    button.textContent = 'A aguardar autorização…';
    setPaymentMessage('Pedido enviado. Confirma a operação de 40 MT no telemóvel. Esta página verificará automaticamente a confirmação.');
    startPaymentPolling();
  } catch (error) {
    console.error('CVFLASH payment request failed:', error);
    setPaymentMessage(error.message || 'Não foi possível iniciar o pagamento. Não repitas a cobrança; tenta retomar este pedido.');
    button.disabled = false;
    button.textContent = 'Retomar pagamento';
    saveActivePayment();
  }
}
function startPaymentPolling() {
  if (!activePayment || !activePayment.created) return;
  if (paymentPollTimer) clearInterval(paymentPollTimer);
  let attempts = 0;
  paymentPollTimer = setInterval(async () => {
    if (!activePayment) {
      clearInterval(paymentPollTimer);
      paymentPollTimer = null;
      return;
    }
    attempts += 1;
    try {
      const query = new URLSearchParams({ reference: activePayment.reference, token: activePayment.token });
      const response = await fetch('/api/payment-status?' + query.toString(), { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Falha ao verificar o pagamento.');
      if (data.status === 'paid') {
        clearInterval(paymentPollTimer);
        paymentPollTimer = null;
        confirmPaymentSuccess();
      } else if (data.status === 'failed') {
        clearInterval(paymentPollTimer);
        paymentPollTimer = null;
        activePayment = null;
        saveActivePayment();
        const button = document.getElementById('payBtn');
        button.disabled = false;
        button.textContent = 'Tentar novamente';
        setPaymentMessage('O pagamento não foi concluído. Confirma o saldo e inicia um novo pedido.');
      } else if (attempts >= 45) {
        clearInterval(paymentPollTimer);
        paymentPollTimer = null;
        const button = document.getElementById('payBtn');
        button.disabled = false;
        button.textContent = 'Verificar novamente';
        setPaymentMessage('Ainda não recebemos confirmação. Podes verificar novamente o mesmo pedido. Não faças outro pagamento enquanto estiver pendente.');
      }
    } catch (error) {
      console.error('CVFLASH payment polling error:', error);
      if (attempts >= 45) {
        clearInterval(paymentPollTimer);
        paymentPollTimer = null;
        const button = document.getElementById('payBtn');
        button.disabled = false;
        button.textContent = 'Verificar novamente';
        setPaymentMessage('Não foi possível confirmar o estado agora. Tenta verificar novamente o mesmo pedido, sem repetir a cobrança.');
      }
    }
  }, 4000);
}
function accessStorageKey(model) { return 'cvflash_paid_access_' + model; }
function getSavedAccess(model) {
  try { return JSON.parse(localStorage.getItem(accessStorageKey(model)) || 'null'); }
  catch (_) { return null; }
}
function savePaidAccess(access) {
  try { localStorage.setItem(accessStorageKey(access.model), JSON.stringify(access)); }
  catch (error) { console.warn('Could not save CVFLASH access:', error); }
}
async function verifyStoredModelAccess(model) {
  const access = getSavedAccess(model);
  if (!access || access.model !== model || !access.expiresAt) return false;
  const valid = Date.now() < new Date(access.expiresAt).getTime();
  paymentVerified = valid;
  activePaidAccess = valid ? access : null;
  if (!valid) {
    try {
      const db = await openPdfDatabase();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('pdfs', 'readwrite');
        tx.objectStore('pdfs').delete(access.reference);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      localStorage.removeItem(accessStorageKey(model));
    } catch (error) { console.warn('Could not clear expired local CV:', error); }
  }
  return valid;
}
function openPdfDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cvflash-pdf-access', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('pdfs')) db.createObjectStore('pdfs', { keyPath: 'reference' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Não foi possível abrir o armazenamento local.'));
  });
}
async function storePaidPdf(reference, model, blob, filename, expiresAt) {
  const db = await openPdfDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('pdfs', 'readwrite');
      tx.objectStore('pdfs').put({ reference, model, blob, filename, expiresAt });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
async function readPaidPdf(reference) {
  const db = await openPdfDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('pdfs', 'readonly').objectStore('pdfs').get(reference);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
function triggerPdfDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function confirmPaymentSuccess() {
  if (!activePayment) return;
  const paid = { ...activePayment };
  if (selectedModel !== paid.model) selectModel(paid.model, false);
  const button = document.getElementById('payBtn');
  if (button) { button.disabled = true; button.textContent = 'Pagamento confirmado ✓'; }
  setPaymentMessage('Pagamento confirmado. A preparar e guardar o PDF deste modelo…');
  const source = document.getElementById('previewPaper');
  const safeName = (answers.name || 'curriculo').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'curriculo';
  const filename = 'CVFLASH-' + safeName + '.pdf';
  try {
    // A confirmação de pagamento já foi validada pela Kivora no servidor.
    // O PDF e a validade de 72 horas ficam guardados apenas neste navegador.
    updatePreview();
    const result = await window.CVFlashPdf.exportPdf(source, filename, { download: false });
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    await storePaidPdf(paid.reference, paid.model, result.blob, filename, expiresAt);
    activePaidAccess = { reference: paid.reference, token: paid.token, model: paid.model, expiresAt };
    savePaidAccess(activePaidAccess);
    paymentVerified = true;
    activePayment = null;
    saveActivePayment();
    const download = document.getElementById('downloadPdfBtn');
    if (download) download.hidden = false;
    const payButton = document.getElementById('payBtn');
    if (payButton) payButton.hidden = true;
    setPaymentMessage('Pagamento confirmado. O PDF ficará disponível para novos downloads durante 3 dias.');
  } catch (error) {
    console.error('Could not prepare paid CV PDF:', error);
    setPaymentMessage('Pagamento confirmado, mas não foi possível guardar o PDF neste dispositivo. Mantém esta página aberta e tenta novamente ou contacta o suporte.');
  }
}

async function downloadCleanPDF() {
  if (adminPdfLabEnabled) {
    updatePreview();
    const source = document.getElementById('previewPaper');
    const safeName = (answers.name || 'curriculo').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'curriculo';
    const result = await window.CVFlashPdf.exportPdf(source, 'CVFLASH-' + safeName + '.pdf');
    console.info('CVFLASH PDF generated:', result.pages, 'A4 page(s).');
    return;
  }
  const model = selectedModel;
  const access = getSavedAccess(model);
  if (!access || !await verifyStoredModelAccess(model)) {
    alert('O acesso a este modelo não está activo. Confirma o pagamento ou inicia um novo pedido.');
    return;
  }
  try {
    const savedPdf = await readPaidPdf(access.reference);
    if (!savedPdf || savedPdf.model !== model || !savedPdf.blob) {
      alert('O ficheiro PDF guardado neste dispositivo não foi encontrado. Por segurança, não vamos gerar outro currículo diferente do que foi pago.');
      return;
    }
    triggerPdfDownload(savedPdf.blob, savedPdf.filename || 'CVFLASH-curriculo.pdf');
    fetch('/api/track-download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: access.reference, token: access.token, model }) }).catch(error => console.warn('Download tracking unavailable:', error));
  } catch (error) {
    console.error('PDF download failed:', error);
    alert('Não foi possível recuperar o PDF guardado neste dispositivo. Tenta novamente.');
  }
}

async function initializeAdminPdfLab() {
  const params = new URLSearchParams(location.search);
  if (params.get('adminPdfLab') !== '1') return;
  const panel = document.getElementById('adminPdfLabPanel');
  const customerPanel = document.getElementById('customerPdfPanel');
  try {
    const cfg = await fetch('/api/admin/config').then(r => r.json());
    if (!cfg.configured || !window.supabase) throw new Error('A autenticação administrativa ainda não está configurada.');
    const client = window.supabase.createClient(cfg.url, cfg.anonKey);
    const { data: { session } } = await client.auth.getSession();
    if (!session) { location.href = '/admin/'; return; }
    const check = await fetch('/api/admin/verify', { headers: { Authorization: 'Bearer ' + session.access_token } });
    if (!check.ok) { await client.auth.signOut(); location.href = '/admin/'; return; }
    adminPdfAccessToken = session.access_token;
    adminPdfLabEnabled = true;
    const requestedModel = params.get('model');
    if (['classic', 'executive', 'corporate'].includes(requestedModel)) selectModel(requestedModel, false);
    if (!answers.name) {
      const sample = {
        name: 'Ana Maria João', role: 'Assistente Administrativa', email: 'ana.exemplo@email.com', phone: '+258 84 123 4567', location: 'Maputo, Moçambique',
        summary: 'Profissional organizada e comunicativa, com formação na área administrativa e interesse em contribuir para a eficiência das operações de uma organização.',
        experience: '2023–2025 | Assistente Administrativa — Empresa de Exemplo\nApoio à organização de documentos, atendimento e arquivo.',
        education: '2020–2023 | Curso de Administração — Instituto de Exemplo',
        skills: 'Comunicação; organização; atendimento; Microsoft Word; trabalho em equipa',
        languages: 'Português — Fluente; Inglês — Básico', certificates: '2024 | Informática na óptica do utilizador — Curso de demonstração'
      };
      Object.entries(sample).forEach(([key, value]) => fillFormField(key, value));
      syncFormToPreview();
    }
    if (panel) panel.hidden = false;
    if (customerPanel) customerPanel.hidden = true;
    const tag = document.querySelector('.preview-tag');
    if (tag) tag.innerHTML = '<span>LABORATÓRIO ·</span> <b id="selectedModelLabel">Teste autorizado</b>';
    const heading = document.querySelector('.create-heading h1');
    if (heading) heading.textContent = 'Laboratório de PDF — CVFLASH';
    const desc = document.querySelector('.create-heading p');
    if (desc) desc.textContent = 'Dados de demonstração para testar os três modelos. Podes editar os campos e gerar PDFs sem pagamento.';
  } catch (error) {
    console.error('Admin PDF lab verification failed:', error);
    alert(error.message || 'Não foi possível validar o acesso administrativo.');
    location.href = '/admin/';
  }
}

function initializePhotoInputs() {
  const manualPhoto = document.getElementById('cvPhoto');
  const chatPhoto = document.getElementById('chatPhoto');
  if (manualPhoto) manualPhoto.addEventListener('change', handlePhotoUpload);
  if (chatPhoto) chatPhoto.addEventListener('change', event => {
    handlePhotoUpload(event);
    const manual = document.getElementById('cvPhoto');
    if (manual && event.target.files && event.target.files[0]) {
      try { const transfer = new DataTransfer(); transfer.items.add(event.target.files[0]); manual.files = transfer.files; } catch (_) { /* Preview still works if file transfer is unavailable. */ }
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  trackAnalyticsEvent('page_view');
  applyTranslations();
  selectModel('classic', false);
  resetBot();
  updatePreview();
  updateProgress();
  const form = document.getElementById('cvForm');
  if (form) form.querySelectorAll('input:not([type=file]),textarea').forEach(element => element.addEventListener('input', () => { syncFormToPreview(); }));
  const firstJobCheck = document.getElementById('firstJobCheck');
  const experienceInput = form && form.elements.namedItem('experience');
  if (firstJobCheck && experienceInput) {
    firstJobCheck.addEventListener('change', () => {
      if (firstJobCheck.checked && !experienceInput.value.trim()) experienceInput.value = 'Sem experiência profissional';
      if (!firstJobCheck.checked && /^Sem experiência profissional$/i.test(experienceInput.value.trim())) experienceInput.value = '';
      syncFormToPreview();
    });
  }
  initializePhotoInputs();
  restoreActivePayment();
  initializeAdminPdfLab();
  const modal = document.getElementById('paymentModal');
  if (modal) modal.addEventListener('click', event => { if (event.target.id === 'paymentModal') closePayment(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closePayment(); });
});
