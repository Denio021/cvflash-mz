let selectedModel='classic', currentLanguage='pt', paymentMethod='';
// This flag must only be enabled by a server response that verifies a real payment.
const paymentVerified = false; // A versão atual não tem confirmação de pagamento no servidor.
const answers={name:'',role:'',email:'',phone:'',location:'',summary:'',experience:'',education:'',skills:''};
let cvPhotoData='';
let questionIndex=0, botBusy=false;
const botSteps={
 pt:[
  {key:'name',q:'Vamos começar pelo teu nome completo. Como te chamas?',hint:'Ex.: Ana Maria João'},
  {key:'role',q:'Qual é a área, profissão ou cargo que procuras?',hint:'Ex.: Assistente administrativa'},
  {key:'email',q:'Qual é o teu endereço de email? Se não tiveres, escreve “pular”.',hint:'Ex.: ana@email.com'},
  {key:'phone',q:'Qual é o teu número de telefone?',hint:'Ex.: +258 84 123 4567'},
  {key:'location',q:'Em que cidade ou província resides?',hint:'Ex.: Maputo, Moçambique'},
  {key:'summary',q:'Conta-me um pouco sobre ti, os teus pontos fortes e o tipo de oportunidade que procuras. Podes escrever livremente; vou organizar o texto.',hint:'Escreve com as tuas próprias palavras...'},
  {key:'experience',q:'Fala sobre a tua experiência profissional. Indica empresa, função, período e tarefas. Se nunca trabalhaste, escreve “Ainda não tenho experiência”.',hint:'Podes escrever tudo numa única mensagem...'},
  {key:'education',q:'Qual é a tua formação académica? Indica escola/instituição, nível ou curso e ano de conclusão.',hint:'Ex.: 12.ª classe, Escola X, 2022'},
  {key:'skills',q:'Quais são as tuas competências? Podes incluir informática, línguas e capacidades pessoais.',hint:'Ex.: Excel, comunicação, organização...'}
 ],
 en:[
  {key:'name',q:'Let’s start with your full name. What is your name?',hint:'e.g. Ana Maria João'},
  {key:'role',q:'What profession, field or position are you targeting?',hint:'e.g. Administrative Assistant'},
  {key:'email',q:'What is your email address? If you do not have one, type “skip”.',hint:'e.g. ana@email.com'},
  {key:'phone',q:'What is your phone number?',hint:'e.g. +258 84 123 4567'},
  {key:'location',q:'Which city or province do you live in?',hint:'e.g. Maputo, Mozambique'},
  {key:'summary',q:'Tell me about yourself, your strengths and the opportunity you are looking for. Write naturally; I will organize the text.',hint:'Write in your own words...'},
  {key:'experience',q:'Tell me about your work experience: employer, role, dates and duties. If you have never worked, type “No experience yet”.',hint:'You can write everything in one message...'},
  {key:'education',q:'What is your education? Include school, qualification/course and graduation year.',hint:'e.g. Grade 12, School X, 2022'},
  {key:'skills',q:'What skills do you have? Include computer skills, languages and personal strengths.',hint:'e.g. Excel, communication, organization...'}
 ]
};
const fieldLabels={pt:{name:'Nome completo',role:'Área/profissão',email:'Email',phone:'Telefone',location:'Localização',summary:'Resumo profissional',experience:'Experiência',education:'Formação',skills:'Competências'},en:{name:'Full name',role:'Profession/field',email:'Email',phone:'Phone',location:'Location',summary:'Professional summary',experience:'Experience',education:'Education',skills:'Skills'}};
function selectModel(model){selectedModel=model;document.querySelectorAll('.model-card').forEach(c=>{const active=c.dataset.model===model;c.classList.toggle('selected',active);c.setAttribute('aria-pressed',String(active));});const paper=document.getElementById('previewPaper');if(paper)paper.dataset.model=model;const label=document.getElementById('selectedModelLabel');if(label)label.textContent=({classic:'Clássico',executive:'Executivo',corporate:'Corporativo'})[model];updatePreview();const preview=document.getElementById('preview');if(preview)preview.scrollIntoView({behavior:'smooth',block:'start'});}
function setTab(tab){document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));document.querySelectorAll('.panel').forEach(x=>x.classList.remove('active'));document.getElementById(tab+'Panel').classList.add('active');}
function setLanguage(lang){if(!['pt','en'].includes(lang)||lang===currentLanguage)return;currentLanguage=lang;document.documentElement.lang=lang;document.querySelectorAll('.lang').forEach(x=>x.classList.toggle('active',x.dataset.lang===lang));const input=document.getElementById('chatInput');if(input)input.placeholder=lang==='pt'?'Escreve a tua resposta...':'Type your answer...';addMessage('bot',lang==='pt'?'Idioma alterado. As tuas respostas foram preservadas. Vamos continuar.':'Language changed. Your answers have been preserved. Let’s continue.');if(questionIndex<botSteps[currentLanguage].length)askCurrentQuestion();updatePreview();}
function addMessage(type,text){const el=document.createElement('div');el.className='message '+type;el.textContent=text;const box=document.getElementById('chatMessages');box.appendChild(el);box.scrollTop=box.scrollHeight;}
function fillFormField(key,value){if(!(key in answers)||typeof value!=='string')return;answers[key]=value.trim();const input=document.querySelector(`#cvForm [name="${key}"]`);if(input)input.value=value.trim();}
function syncFormToPreview(){Object.keys(answers).forEach(k=>{const el=document.querySelector(`#cvForm [name="${k}"]`);if(el)answers[k]=el.value.trim();});updatePreview();}
function resetBot(){questionIndex=0;Object.keys(answers).forEach(k=>fillFormField(k,''));const box=document.getElementById('chatMessages');box.innerHTML='';const intro=currentLanguage==='pt'?'Olá! Sou o bot do CVFLASH. Vou fazer-te algumas perguntas, uma de cada vez, para preencher o teu currículo. Podes responder com frases simples. No fim, organizo e corrijo os textos.':'Hello! I am the CVFLASH bot. I will ask a few questions, one at a time, to fill in your CV. You can answer in simple sentences. At the end, I will organize and proofread the text.';addMessage('bot',intro);askCurrentQuestion();updatePreview();}
function askCurrentQuestion(){const steps=botSteps[currentLanguage];if(questionIndex<steps.length){const step=steps[questionIndex];addMessage('bot',step.q);const input=document.getElementById('chatInput');input.placeholder=step.hint;}else finishBot();}
async function sendChat(){const input=document.getElementById('chatInput'),send=document.querySelector('.send-btn'),value=input.value.trim();if(!value||botBusy)return;addMessage('user',value);input.value='';const steps=botSteps[currentLanguage],step=steps[questionIndex];if(!step)return;
 const normalized=value.toLocaleLowerCase().trim().replace(/[.!?]+$/,'');
 const skipWords=currentLanguage==='pt'?['pular','passar','não se aplica','nao se aplica']:['skip','pass','not applicable'];
 // Respostas como 'não tenho experiência' são informação válida e não devem ser descartadas.
 if(!skipWords.includes(normalized))fillFormField(step.key,value);
 questionIndex++;updatePreview();if(questionIndex<steps.length){askCurrentQuestion();return;}await finishBot();}
async function finishBot(){
 if(botBusy)return;
 addMessage('bot',currentLanguage==='pt'?'Obrigado! Vou organizar as informações e corrigir a escrita.':'Thank you! I will organize the information and proofread the text.');
 await organizeCV('chat');
}
async function organizeCV(source='manual'){
 if(botBusy)return;
 readForm();
 const hasContent=Object.values(answers).some(value=>value.trim());
 if(!hasContent){alert(currentLanguage==='pt'?'Preenche primeiro alguns campos do currículo.':'Fill in some CV fields first.');return;}
 botBusy=true;
 const send=document.querySelector('.send-btn');
 const finishButton=document.getElementById('finishFormBtn');
 if(send)send.disabled=true;
 if(finishButton){finishButton.disabled=true;finishButton.textContent=currentLanguage==='pt'?'A organizar…':'Organizing…';}
 if(source==='chat')addMessage('bot',currentLanguage==='pt'?'A rever o teu currículo com IA…':'Reviewing your CV with AI…');
 try{
  const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'format',language:currentLanguage,model:selectedModel,fields:answers})});
  if(!response.ok)throw new Error('Gemini review unavailable');
  const data=await response.json();
  if(data.fields&&typeof data.fields==='object')Object.entries(data.fields).forEach(([k,v])=>{if(k in answers&&typeof v==='string')fillFormField(k,v);});
  const success=currentLanguage==='pt'?'Currículo organizado! Corrigi a escrita e melhorei a apresentação sem inventar informações. Revê os campos antes de continuar.':'CV organized! I corrected the writing and improved its presentation without inventing information. Review the fields before continuing.';
  if(source==='chat')addMessage('bot',success);else alert(success);
 }catch(error){
  const message=currentLanguage==='pt'?'Não foi possível ligar à IA. Confirma se a chave GEMINI_API_KEY está configurada na Vercel. Os teus dados continuam preenchidos e podes editá-los manualmente.':'Could not connect to the AI. Check whether GEMINI_API_KEY is configured in Vercel. Your details are still filled in and you can edit them manually.';
  if(source==='chat')addMessage('bot',message);else alert(message);
  console.error(error);
 }finally{
  syncFormToPreview();
  if(source==='chat')setTab('manual');
  document.getElementById('preview').scrollIntoView({behavior:'smooth',block:'nearest'});
  botBusy=false;
  if(send)send.disabled=false;
  if(finishButton){finishButton.disabled=false;finishButton.textContent=currentLanguage==='pt'?'Finalizar e organizar currículo →':'Finish and organize CV →';}
 }
}
function readForm(){const form=document.getElementById('cvForm');Object.keys(answers).forEach(k=>{const field=form.elements.namedItem(k);if(field&&field.type!=='file')answers[k]=String(field.value||'').trim();});}
function updatePreview(){readForm();const get=(k,placeholder)=>answers[k]||placeholder;const pt=currentLanguage==='pt';const paper=document.getElementById('previewPaper');if(paper)paper.dataset.model=selectedModel;document.getElementById('pName').textContent=get('name',pt?'O TEU NOME COMPLETO':'YOUR FULL NAME').toUpperCase();document.getElementById('pRole').textContent=get('role',pt?'A tua área profissional':'Your professional field');document.getElementById('pContact').textContent=[answers.email,answers.phone,answers.location].filter(Boolean).join(' · ')||(pt?'email · telefone · localização':'email · phone · location');document.getElementById('pSummary').textContent=get('summary',pt?'O teu resumo profissional aparecerá aqui.':'Your professional summary will appear here.');document.getElementById('pExperience').textContent=get('experience',pt?'Adiciona a tua experiência profissional.':'Add your work experience.');document.getElementById('pEducation').textContent=get('education',pt?'A tua formação académica aparecerá aqui.':'Your education will appear here.');document.getElementById('pSkills').textContent=get('skills',pt?'As tuas competências aparecerão aqui.':'Your skills will appear here.');const photo=document.getElementById('pPhoto');if(photo){photo.src=cvPhotoData||'';photo.hidden=!(cvPhotoData&&(selectedModel==='executive'||selectedModel==='corporate'));}}
function handlePhotoUpload(event){const file=event.target.files&&event.target.files[0];const status=document.getElementById('photoStatus');if(!file){cvPhotoData='';if(status)status.textContent='Escolhe uma fotografia nítida, de rosto e ombros.';updatePreview();return;}if(!/^image\/(jpeg|png|webp)$/.test(file.type)){event.target.value='';if(status)status.textContent='Formato não suportado. Usa JPG, PNG ou WEBP.';return;}if(file.size>5*1024*1024){event.target.value='';if(status)status.textContent='A imagem deve ter no máximo 5 MB.';return;}const reader=new FileReader();reader.onload=()=>{cvPhotoData=String(reader.result||'');if(status)status.textContent='Fotografia adicionada com sucesso.';updatePreview();};reader.onerror=()=>{if(status)status.textContent='Não foi possível ler a fotografia. Tenta novamente.';};reader.readAsDataURL(file);}
function openPayment(){updatePreview();document.getElementById('paymentModal').classList.add('show');document.getElementById('paymentModal').setAttribute('aria-hidden','false');}
function closePayment(){document.getElementById('paymentModal').classList.remove('show');document.getElementById('paymentModal').setAttribute('aria-hidden','true');}
function selectPayment(method,el){paymentMethod=method;document.querySelectorAll('.payment-option').forEach(x=>x.classList.remove('chosen'));el.classList.add('chosen');document.getElementById('payBtn').disabled=false;document.getElementById('payBtn').textContent='Continuar com '+method;}
function requestPayment(){const phone=document.getElementById('paymentPhone').value.trim();if(!phone){alert('Introduz o número usado no pagamento.');return;}alert('Demonstração: a integração de '+paymentMethod+' ainda não está configurada. Não foi iniciado nem confirmado qualquer pagamento. O PDF continuará bloqueado até existir confirmação real.');}

/**
 * Exporta exactamente o modelo seleccionado, removendo as camadas exclusivas da prévia.
 * A função só deve ser libertada depois de o servidor confirmar o pagamento.
 */
async function downloadCleanPDF(){
  if(!paymentVerified){
    alert('O download ainda está bloqueado. Primeiro é necessário confirmar o pagamento de 40 MT no servidor.');
    return;
  }
  if(typeof window.html2pdf!=='function'){
    alert('Não foi possível carregar o gerador de PDF. Verifica a ligação à internet e tenta novamente.');
    return;
  }
  updatePreview();
  const source=document.getElementById('previewPaper');
  const clone=source.cloneNode(true);
  clone.id='cvflashPdfExport';
  clone.classList.add('pdf-export');
  clone.dataset.model=selectedModel;
  clone.querySelectorAll('.big-watermark').forEach(node=>node.remove());
  clone.querySelectorAll('[data-preview-only]').forEach(node=>node.remove());
  const host=document.createElement('div');
  host.style.cssText='position:fixed;left:-10000px;top:0;width:794px;background:#fff;z-index:-1;';
  host.appendChild(clone);
  document.body.appendChild(host);
  const safeName=(answers.name||'curriculo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()||'curriculo';
  const button=document.getElementById('downloadPdfBtn');
  if(button){button.disabled=true;button.textContent='A preparar PDF…';}
  try{
    await document.fonts.ready;
    await window.html2pdf().set({
      margin:[8,8,8,8],
      filename:'CVFLASH-'+safeName+'.pdf',
      image:{type:'jpeg',quality:0.98},
      html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',logging:false,windowWidth:794},
      jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
      pagebreak:{mode:['css','legacy']}
    }).from(clone).save();
  }catch(error){
    console.error('PDF export failed:',error);
    alert('Ocorreu um erro ao gerar o PDF. Tenta novamente.');
  }finally{
    host.remove();
    if(button){button.disabled=false;button.textContent='Descarregar PDF sem marca de água ↓';}
  }
}

document.getElementById('paymentModal').addEventListener('click',e=>{if(e.target.id==='paymentModal')closePayment();});
document.addEventListener('DOMContentLoaded',()=>{selectModel('classic');resetBot();updatePreview();document.querySelectorAll('#cvForm input:not([type=file]),#cvForm textarea').forEach(el=>el.addEventListener('input',updatePreview));const photoInput=document.getElementById('cvPhoto');if(photoInput)photoInput.addEventListener('change',handlePhotoUpload);const chatPhoto=document.getElementById('chatPhoto');if(chatPhoto)chatPhoto.addEventListener('change',event=>{handlePhotoUpload(event);const status=document.getElementById('chatPhotoStatus');if(status)status.textContent=cvPhotoData?'Fotografia adicionada.':'Opcional · Executivo e Corporativo';const formPhoto=document.getElementById('cvPhoto');if(formPhoto&&event.target.files&&event.target.files[0]){try{const transfer=new DataTransfer();transfer.items.add(event.target.files[0]);formPhoto.files=transfer.files;}catch(_){}}});});
