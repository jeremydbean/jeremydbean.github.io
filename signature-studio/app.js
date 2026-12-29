const DEFAULTS = {mode:'generate',layout:'classic',color:'#4154c9',fullName:'Avery Morgan',jobTitle:'Product Designer',company:'Northstar Studio',email:'avery@northstar.studio',phone:'+1 (555) 014-2080',website:'northstar.studio',linkedin:'',pastedHtml:'',image:null};
const FIELD_IDS = ['fullName','jobTitle','company','email','phone','website','linkedin'];
const UPLOAD_ENDPOINT = window.SIGNATURE_STUDIO_UPLOAD_API_URL !== undefined ? window.SIGNATURE_STUDIO_UPLOAD_API_URL : (['localhost','127.0.0.1'].includes(location.hostname)?'/api/upload':'');
const MAX_UPLOAD_BYTES = window.SIGNATURE_STUDIO_MAX_UPLOAD_BYTES || 5*1024*1024;
let state = {...DEFAULTS};
let toastTimer;

function el(id){return document.getElementById(id)}
function escapeHtml(value){return String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function safeHttpUrl(value){try{const input=String(value || '').trim();if(!input)return '';const url=new URL(/^https?:\/\//i.test(input)?input:'https://'+input);return ['http:','https:'].includes(url.protocol)?url.href:''}catch{return ''}}
function safeExistingUrl(value){try{const url=new URL(value);return ['http:','https:','mailto:','tel:'].includes(url.protocol)?url.href:''}catch{return ''}}
function save(){try{localStorage.setItem('signature-studio-state-v1',JSON.stringify(state))}catch{}}
function notify(message){const toast=el('toast');toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),3000)}
function setPasteStatus(message,tone=''){const status=el('pasteStatus');status.textContent=message;status.className='paste-status'+(tone?' '+tone:'')}

function sanitizeHtml(html){
  const source=new DOMParser().parseFromString(html,'text/html').body;
  const allowed=new Set(['B','STRONG','I','EM','U','S','SPAN','DIV','P','BR','A','IMG','TABLE','TBODY','THEAD','TFOOT','TR','TD','TH','UL','OL','LI','SMALL','SUP','SUB','FONT']);
  const discard=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','FORM','INPUT','BUTTON','META','LINK']);
  const cssAllowed=new Set(['color','background-color','font-family','font-size','font-weight','font-style','text-decoration','text-align','line-height','vertical-align','padding','padding-top','padding-right','padding-bottom','padding-left','margin','margin-top','margin-right','margin-bottom','margin-left','border','border-top','border-right','border-bottom','border-left','border-collapse','width','height','max-width']);
  function clean(node){
    if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.textContent);
    if(node.nodeType!==Node.ELEMENT_NODE || discard.has(node.tagName))return document.createDocumentFragment();
    const output=allowed.has(node.tagName)?document.createElement(node.tagName==='FONT'?'span':node.tagName.toLowerCase()):document.createDocumentFragment();
    if(output.nodeType===Node.ELEMENT_NODE){
      if(node.tagName==='A'){const href=safeExistingUrl(node.getAttribute('href'));if(href){output.setAttribute('href',href);output.setAttribute('target','_blank');output.setAttribute('rel','noopener noreferrer')}}
      if(node.tagName==='IMG'){const src=safeExistingUrl(node.getAttribute('src'));if(!src.startsWith('http'))return document.createDocumentFragment();output.setAttribute('src',src);output.setAttribute('alt',node.getAttribute('alt')||'Signature image');for(const dimension of ['width','height']){const value=parseInt(node.getAttribute(dimension),10);if(value>0&&value<=600)output.setAttribute(dimension,String(value))}}
      if(node.tagName==='FONT'){const color=node.getAttribute('color');if(color&&CSS.supports('color',color))output.style.color=color;const face=node.getAttribute('face');if(face&&/^[\w\s,'"-]{1,80}$/.test(face))output.style.fontFamily=face;const sizes=[0,10,13,16,18,24,32,48];const size=parseInt(node.getAttribute('size'),10);if(size>=1&&size<=7)output.style.fontSize=sizes[size]+'px'}
      if(node.tagName==='TABLE'){for(const attribute of ['cellpadding','cellspacing','border']){const value=parseInt(node.getAttribute(attribute),10);if(value>=0&&value<=40)output.setAttribute(attribute,String(value))}}
      if(['TD','TH'].includes(node.tagName)){for(const attribute of ['colspan','rowspan']){const value=parseInt(node.getAttribute(attribute),10);if(value>1&&value<=10)output.setAttribute(attribute,String(value))}const align=node.getAttribute('align');if(['left','center','right'].includes(align))output.style.textAlign=align;const valign=node.getAttribute('valign');if(['top','middle','bottom'].includes(valign))output.style.verticalAlign=valign;const bgcolor=node.getAttribute('bgcolor');if(bgcolor&&CSS.supports('color',bgcolor))output.style.backgroundColor=bgcolor}
      for(const property of node.style){const value=node.style.getPropertyValue(property).trim();if(cssAllowed.has(property)&&value.length<=150&&!/url\s*\(|expression\s*\(|[<>\\]/i.test(value))output.style.setProperty(property,value)}
    }
    for(const child of node.childNodes)output.appendChild(clean(child));
    return output;
  }
  const container=document.createElement('div');for(const child of source.childNodes)container.appendChild(clean(child));return container.innerHTML;
}

function link(href,label,color){return `<a href="${escapeHtml(href)}" style="color:${color};text-decoration:none;">${escapeHtml(label)}</a>`}
function contactHtml(color){
  const parts=[];
  const email=state.email.trim();if(email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))parts.push(link('mailto:'+email,email,color));
  const phone=state.phone.trim();if(phone)parts.push(link('tel:'+phone.replace(/[^+\d]/g,''),phone,color));
  const website=safeHttpUrl(state.website);if(website)parts.push(link(website,state.website.trim().replace(/^https?:\/\//i,'').replace(/\/$/,''),color));
  const linkedin=safeHttpUrl(state.linkedin);if(linkedin)parts.push(link(linkedin,'LinkedIn',color));
  return parts;
}
function imageHtml(){if(!state.image?.url)return '';const url=safeHttpUrl(state.image.url);if(!url)return '';return `<img src="${escapeHtml(url)}" alt="${escapeHtml(state.company||'Signature image')}" width="68" style="display:block;width:68px;max-width:68px;height:auto;border:0;">`}
function initials(){return (state.fullName.trim().split(/\s+/).slice(0,2).map(word=>word[0]||'').join('')||'SS').toUpperCase()}
function buildSignatureHtml(){
  const color=/^#[0-9a-f]{6}$/i.test(state.color)?state.color:DEFAULTS.color;
  const name=escapeHtml(state.fullName.trim()||'Your name');
  const role=escapeHtml([state.jobTitle.trim(),state.company.trim()].filter(Boolean).join(' · '));
  const contacts=contactHtml(color);
  const font='Arial,Helvetica,sans-serif';
  const img=imageHtml();
  if(state.layout==='compact'){
    const inlineContacts=contacts.join(`<span style="color:#a9b0bf;padding:0 7px;">|</span>`);
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:${font};font-size:12px;color:#283449;"><tbody><tr>${img?`<td style="padding:0 11px 0 0;vertical-align:top;">${img}</td>`:''}<td style="vertical-align:top;"><div style="font-size:14px;font-weight:bold;color:#253047;line-height:20px;">${name}${role?` <span style="font-weight:normal;color:#aeb6c3;">·</span> <span style="font-size:12px;font-weight:normal;color:#5d687c;">${role}</span>`:''}</div>${inlineContacts?`<div style="padding-top:5px;font-size:11px;line-height:18px;">${inlineContacts}</div>`:''}</td></tr></tbody></table>`;
  }
  const contactRows=contacts.map(item=>`<div style="padding-top:4px;font-size:11px;line-height:15px;">${item}</div>`).join('');
  if(state.layout==='modern'){
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:${font};color:#283449;"><tbody><tr><td colspan="2" style="border-top:3px solid ${color};padding-top:12px;"></td></tr><tr>${img?`<td style="padding:0 16px 0 0;vertical-align:top;">${img}</td>`:''}<td style="vertical-align:top;"><div style="font-size:18px;line-height:23px;font-weight:bold;color:#253047;">${name}</div>${role?`<div style="font-size:11px;line-height:16px;color:${color};font-weight:bold;padding-top:2px;">${role}</div>`:''}<div style="padding-top:8px;">${contactRows}</div></td></tr></tbody></table>`;
  }
  const mark=img||`<div style="width:56px;height:56px;line-height:56px;text-align:center;background:${color};border-radius:6px;color:#fff;font-size:19px;font-weight:bold;">${escapeHtml(initials())}</div>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:${font};color:#283449;"><tbody><tr><td style="padding:0 14px 0 0;vertical-align:top;">${mark}</td><td style="padding:0 0 0 14px;border-left:3px solid ${color};vertical-align:top;"><div style="font-size:16px;line-height:21px;font-weight:bold;color:#253047;">${name}</div>${role?`<div style="font-size:11px;line-height:17px;color:#6a7486;padding-top:2px;">${role}</div>`:''}<div style="padding-top:6px;">${contactRows}</div></td></tr></tbody></table>`;
}
function currentHtml(){return state.mode==='generate'?buildSignatureHtml():sanitizeHtml(state.pastedHtml)}
function render(){
  const html=currentHtml();
  el('avatarInitials').textContent=state.mode==='generate'?initials():'✦';
  el('signaturePreview').innerHTML=html||'<span style="color:#a3adba;font-size:11px">Your pasted signature will appear here.</span>';
  el('htmlSource').textContent=html||'<!-- Paste a signature to see its HTML here. -->';
  el('generate-panel').hidden=state.mode!=='generate';el('paste-panel').hidden=state.mode!=='paste';
  for(const [mode,button] of [['generate',el('tab-generate')],['paste',el('tab-paste')]]){button.classList.toggle('active',state.mode===mode);button.setAttribute('aria-selected',String(state.mode===mode))}
  document.querySelectorAll('.layout-option').forEach(button=>{const selected=button.dataset.layout===state.layout;button.classList.toggle('selected',selected);button.setAttribute('aria-checked',String(selected))});
  document.querySelectorAll('.swatch').forEach(button=>{const selected=button.dataset.color===state.color;button.classList.toggle('selected',selected);button.setAttribute('aria-checked',String(selected))});
  el('customColor').value=state.color;
  const hasImage=!!state.image?.url;el('uploadedAsset').hidden=!hasImage;el('assetLinks').hidden=!hasImage;
  if(hasImage){el('assetThumb').src=state.image.url;el('assetName').textContent=state.image.name;el('imageUrl').value=state.image.url;el('imageTag').value=`<img src="${escapeHtml(state.image.url)}" alt="Signature image" width="150">`;const local=/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(state.image.url);el('hostingNote').textContent=local?'This is a local demo URL. Use a public HTTPS host before emailing this image to others.':'This image URL is ready to embed in your signature.'}
}
async function copyText(value){try{await navigator.clipboard.writeText(value);return true}catch{const input=document.createElement('textarea');input.value=value;document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();return ok}}
async function copyRich(){
  const html=currentHtml();if(!html){notify('Add a signature first');return}
  const plain=el('signaturePreview').innerText;
  try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);notify('Formatted signature copied');return}catch{}
  const selection=window.getSelection();const saved=selection.rangeCount?selection.getRangeAt(0).cloneRange():null;const range=document.createRange();range.selectNodeContents(el('signaturePreview'));selection.removeAllRanges();selection.addRange(range);const ok=document.execCommand('copy');selection.removeAllRanges();if(saved)selection.addRange(saved);notify(ok?'Formatted signature copied':'Copy failed — try Copy HTML');
}
async function uploadAsset(file){
  if(!UPLOAD_ENDPOINT)throw new Error('Image uploads need a connected storage service');
  if(!['image/png','image/jpeg','image/gif','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPG, GIF, or WebP image');
  if(file.size>MAX_UPLOAD_BYTES)throw new Error(`Image must be ${Math.round(MAX_UPLOAD_BYTES/1024)} KB or smaller`);
  const response=await fetch(UPLOAD_ENDPOINT,{method:'POST',headers:{'Content-Type':file.type,'X-File-Name':encodeURIComponent(file.name)},body:file});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Upload failed');return data.url;
}
async function upload(file){
  if(!file)return;
  notify('Uploading image…');
  try{const url=await uploadAsset(file);state.image={url,name:file.name};save();render();notify('Image uploaded and link ready')}
  catch(error){notify(error.message||'Upload failed. Start the local server first.')}
}
function fileFromDataUrl(url,index){
  const match=/^data:(image\/(?:png|jpeg|gif|webp));base64,([a-z0-9+/=]+)$/i.exec(url);
  if(!match)return null;
  const bytes=atob(match[2]);if(bytes.length>5*1024*1024)throw new Error('Pasted image is larger than 5 MB');
  const data=Uint8Array.from(bytes,char=>char.charCodeAt(0));
  const type=match[1].toLowerCase();
  const extension=type==='image/jpeg'?'jpg':type.split('/')[1];
  return new File([data],`pasted-image-${index}.${extension}`,{type});
}
async function pasteFromClipboard(event){
  const rich=event.clipboardData?.getData('text/html')||'';
  const files=Array.from(event.clipboardData?.files||[]).filter(file=>file.type.startsWith('image/'));
  if(!rich&&!files.length)return;
  event.preventDefault();
  const editor=el('pasteEditor');
  const selection=window.getSelection();
  const savedRange=selection.rangeCount&&editor.contains(selection.anchorNode)?selection.getRangeAt(0).cloneRange():null;
  const documentHtml=new DOMParser().parseFromString(rich,'text/html');
  const images=Array.from(documentHtml.body.querySelectorAll('img'));
  let imported=0,missing=0,fileIndex=0;
  if(images.length||files.length)setPasteStatus('Importing signature images…');
  for(const image of images){
    const src=image.getAttribute('src')||'';
    if(safeExistingUrl(src).startsWith('http'))continue;
    let file=null;
    try{file=fileFromDataUrl(src,imported+1)||files[fileIndex++];if(!file)throw new Error('Image unavailable');const url=await uploadAsset(file);image.setAttribute('src',url);image.removeAttribute('srcset');state.image={url,name:file.name};imported++}
    catch{image.remove();missing++}
  }
  if(!rich&&files.length){for(const file of files){try{const url=await uploadAsset(file);const image=documentHtml.createElement('img');image.setAttribute('src',url);image.setAttribute('alt','Pasted signature image');image.setAttribute('width','150');documentHtml.body.appendChild(image);state.image={url,name:file.name};imported++}catch{missing++}}}
  const safe=sanitizeHtml(documentHtml.body.innerHTML);
  editor.focus();if(savedRange){selection.removeAllRanges();selection.addRange(savedRange)}
  document.execCommand('insertHTML',false,safe);
  state.pastedHtml=editor.innerHTML;save();render();
  if(missing)setPasteStatus(UPLOAD_ENDPOINT?`${missing} image${missing===1?'':'s'} could not be imported. Upload it below, then use “Uploaded image” to insert it.`:`${missing} image${missing===1?'':'s'} could not be imported. Add a public image URL below, then use “Uploaded image” to insert it.`, 'warning');
  else if(imported)setPasteStatus(`Formatted signature pasted. ${imported} image${imported===1?'':'s'} uploaded and linked.`, 'success');
  else setPasteStatus('Formatted signature pasted. Styling, links, and layout are ready to preview.', 'success');
}
function insertAtCursor(html){el('pasteEditor').focus();document.execCommand('insertHTML',false,html);state.pastedHtml=el('pasteEditor').innerHTML;save();render()}
function initialize(){
  try{const stored=JSON.parse(localStorage.getItem('signature-studio-state-v1')||'null');if(stored&&typeof stored==='object')state={...DEFAULTS,...stored}}catch{}
  for(const id of FIELD_IDS){el(id).value=state[id]||'';el(id).addEventListener('input',event=>{state[id]=event.target.value;save();render()})}
  el('pasteEditor').innerHTML=sanitizeHtml(state.pastedHtml||'');
  if(!UPLOAD_ENDPOINT){el('dropzone').hidden=true;el('uploadAvailability').hidden=false;el('paste-panel').querySelector('.field-hint').textContent='The preview updates as you edit. Add a public image URL below if an image from Outlook cannot be imported.'}
  else if(!['localhost','127.0.0.1'].includes(location.hostname)){el('publicUploadNote').hidden=false;el('uploadSizeNote').textContent=`Up to ${Math.round(MAX_UPLOAD_BYTES/1024)} KB. We’ll give you a direct image URL and HTML tag.`}
  el('pasteEditor').addEventListener('paste',pasteFromClipboard);
  el('pasteEditor').addEventListener('input',event=>{state.pastedHtml=event.currentTarget.innerHTML;save();render();if(!event.currentTarget.textContent.trim()&&!event.currentTarget.querySelector('img'))setPasteStatus('Ready for a formatted signature from Outlook or another email app.')});
  el('tab-generate').addEventListener('click',()=>{state.mode='generate';save();render()});el('tab-paste').addEventListener('click',()=>{state.mode='paste';save();render()});
  document.querySelectorAll('.layout-option').forEach(button=>button.addEventListener('click',()=>{state.layout=button.dataset.layout;save();render()}));
  document.querySelectorAll('.swatch').forEach(button=>button.addEventListener('click',()=>{state.color=button.dataset.color;save();render()}));
  el('customColor').addEventListener('input',event=>{state.color=event.target.value;save();render()});
  document.querySelectorAll('.nav-item').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.nav-item').forEach(item=>item.classList.remove('active'));button.classList.add('active');el(button.dataset.target).scrollIntoView({behavior:'smooth',block:'start'})}));
  el('jumpExport').addEventListener('click',()=>el('export-section').scrollIntoView({behavior:'smooth',block:'start'}));
  const dropzone=el('dropzone');dropzone.addEventListener('click',()=>el('imageFile').click());dropzone.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();el('imageFile').click()}});el('imageFile').addEventListener('change',event=>{upload(event.target.files[0]);event.target.value=''});
  el('useImageUrl').addEventListener('click',()=>{const url=safeHttpUrl(el('hostedImageInput').value);if(!url||!url.startsWith('https://')){notify('Enter a public HTTPS image URL');return}state.image={url,name:new URL(url).pathname.split('/').pop()||'Hosted image'};save();render();notify('Image link added to signature')});
  for(const type of ['dragenter','dragover'])dropzone.addEventListener(type,event=>{event.preventDefault();dropzone.classList.add('dragging')});for(const type of ['dragleave','drop'])dropzone.addEventListener(type,event=>{event.preventDefault();dropzone.classList.remove('dragging')});dropzone.addEventListener('drop',event=>upload(event.dataTransfer.files[0]));
  el('removeImage').addEventListener('click',()=>{state.image=null;save();render();notify('Image removed from signature')});
  document.querySelectorAll('.mini-copy').forEach(button=>button.addEventListener('click',async()=>{const value=button.dataset.copy==='url'?el('imageUrl').value:el('imageTag').value;notify(await copyText(value)?'Copied to clipboard':'Copy failed')}));
  document.querySelectorAll('[data-command]').forEach(button=>button.addEventListener('click',()=>{el('pasteEditor').focus();document.execCommand(button.dataset.command,false);state.pastedHtml=el('pasteEditor').innerHTML;save();render()}));
  el('addLink').addEventListener('click',()=>{const url=prompt('Enter a link URL');if(!url)return;const safe=safeHttpUrl(url);if(!safe){notify('Enter a valid web URL');return}el('pasteEditor').focus();document.execCommand('createLink',false,safe);state.pastedHtml=el('pasteEditor').innerHTML;save();render()});
  el('insertImage').addEventListener('click',()=>{if(!state.image?.url){notify('Upload an image below first');el('assets-section').scrollIntoView({behavior:'smooth'});return}insertAtCursor(`<img src="${escapeHtml(state.image.url)}" alt="Signature image" width="150" style="width:150px;height:auto;">`)});
  el('copySignature').addEventListener('click',copyRich);
  el('copyHtml').addEventListener('click',async()=>notify(await copyText(currentHtml())?'HTML copied to clipboard':'Copy failed'));
  el('downloadHtml').addEventListener('click',()=>{const html=currentHtml();if(!html){notify('Add a signature first');return}const documentHtml=`<!doctype html><html><head><meta charset="utf-8"><title>Email signature</title></head><body>${html}</body></html>`;const url=URL.createObjectURL(new Blob([documentHtml],{type:'text/html'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='email-signature.html';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
  render();
}
document.addEventListener('DOMContentLoaded',initialize);
