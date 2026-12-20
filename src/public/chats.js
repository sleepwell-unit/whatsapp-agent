const labels={new:'Baru',ongoing:'Berlangsung',pitching:'Pitching',pricelist:'Pricelist',booked:'Booking',deal:'Deal',completed:'Selesai'};
let chatsBusy=false;
let conversations=[];
let activeConversation=null;
let historyById={};
function esc(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function fetchJson(url,options={}){
  const response=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});
  if(response.status===401){location.assign('/login');throw new Error('Sesi berakhir.');}
  const body=await response.text();
  let data;
  try{data=JSON.parse(body);}catch{
    if(response.status===404||body.trimStart().startsWith('<!DOCTYPE')||body.trimStart().startsWith('<html')){
      throw new Error('Endpoint chat belum aktif. Restart aplikasi WhatsApp Agent (npm run dev atau npm start), lalu coba lagi.');
    }
    throw new Error('Server mengirim respons yang tidak valid.');
  }
  if(!response.ok)throw new Error(data.error||'Permintaan gagal.');return data;
}
function messageCard(message){
  const isBot=message.sender_name==='Chatbot';
  const isAdmin=message.sender_name!=='Chatbot'&&message.sender_name!==(activeConversation?.sender_name||'Unknown');
  return `<article class="message-row ${isBot||isAdmin?'bot-reply-row':'client-message-row'}"><div class="flex flex-wrap items-center justify-between gap-2"><strong>${esc(message.sender_name||'Unknown')}</strong><time class="text-xs text-slate-500">${new Date(message.message_timestamp).toLocaleString('id-ID')}</time></div><p class="mt-2 whitespace-pre-wrap text-slate-200">${esc(message.message_body)}</p></article>`;
}
function getConversations(data){
  if(Array.isArray(data.conversations))return data.conversations;
  const grouped=new Map();
  for(const message of data.messages||[]){
    const id=message.conversation_id||message.phone_number;
    if(!id||grouped.has(id))continue;
    const meta=Array.isArray(message.conversations)?message.conversations[0]:message.conversations;
    grouped.set(id,{
      id,phone_number:message.phone_number,
      sender_name:message.sender_name==='Chatbot'?meta?.sender_name||message.phone_number:message.sender_name,
      status:meta?.status||'new',is_pricelist_inquiry:message.is_pricelist_inquiry,
      last_message_body:message.message_body,last_message_timestamp:message.message_timestamp,
      chatbot_enabled:meta?.chatbot_enabled??true
    });
  }
  return [...grouped.values()];
}
function renderChats(){
  const list=document.querySelector('#chat-list');
  list.innerHTML=conversations.length?conversations.map(conversation=>{
    const id=esc(conversation.id);
    return `<article class="conversation-card conversation-open-card" data-open-chat="${id}" tabindex="0" role="button" aria-label="Buka chat ${esc(conversation.sender_name||conversation.phone_number)}"><div class="conversation-summary"><div class="conversation-heading"><div class="conversation-phone"><strong>${esc(conversation.sender_name||'Unknown')}</strong><span>${esc(conversation.phone_number)}</span></div><time>${conversation.last_message_timestamp?new Date(conversation.last_message_timestamp).toLocaleString('id-ID'):'-'}</time></div><p class="conversation-preview">${esc(conversation.last_message_body||'Belum ada pesan')}</p><div class="conversation-actions"><span class="badge ${conversation.is_pricelist_inquiry?'badge-yellow':'badge-green'}">${conversation.is_pricelist_inquiry?'Menanyakan pricelist':'Status: '+esc(labels[conversation.status]||conversation.status||'baru')}</span><button class="chatbot-number-toggle ${conversation.chatbot_enabled?'enabled':''}" type="button" data-toggle-chatbot="${esc(conversation.phone_number)}" aria-pressed="${conversation.chatbot_enabled}">${conversation.chatbot_enabled?'Matikan chatbot':'Nyalakan chatbot'}</button></div></div></article>`;
  }).join(''):'<p class="text-sm text-slate-500">Belum ada chat yang cocok.</p>';
  list.querySelectorAll('[data-open-chat]').forEach(card=>{
    card.addEventListener('click',event=>{if(!event.target.closest('[data-toggle-chatbot]'))openChat(card.dataset.openChat);});
    card.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.target.closest('[data-toggle-chatbot]')){event.preventDefault();openChat(card.dataset.openChat);}});
  });
  list.querySelectorAll('[data-toggle-chatbot]').forEach(button=>button.addEventListener('click',()=>toggleChatbot(button.dataset.toggleChatbot)));
}
async function openChat(id){
  activeConversation=conversations.find(item=>String(item.id)===String(id));
  if(!activeConversation)return;
  document.querySelector('#chat-modal-title').textContent=activeConversation.sender_name||'Chat';
  document.querySelector('#chat-modal-phone').textContent=activeConversation.phone_number||'';
  document.querySelector('#chat-modal').hidden=false;
  document.body.classList.add('chat-modal-open');
  const body=document.querySelector('#chat-modal-messages');
  body.innerHTML='<p class="text-sm text-slate-500">Memuat riwayat…</p>';
  try{
    if(historyById[id]===undefined)historyById[id]=(await fetchJson(`/api/conversations/${encodeURIComponent(id)}/messages`)).messages||[];
    renderModalMessages();
  }catch(error){console.error(error);body.innerHTML=`<p class="text-sm text-rose-400">${esc(error.message||'Riwayat chat gagal dimuat.')}</p>`;}
  document.querySelector('#chat-reply-input').focus();
}
function renderModalMessages(){
  if(!activeConversation)return;
  const body=document.querySelector('#chat-modal-messages');
  const messages=historyById[activeConversation.id]||[];
  body.innerHTML=messages.length?messages.map(messageCard).join(''):'<p class="text-sm text-slate-500">Belum ada riwayat pesan.</p>';
  body.scrollTop=body.scrollHeight;
}
function closeChat(){
  document.querySelector('#chat-modal').hidden=true;
  document.body.classList.remove('chat-modal-open');
  activeConversation=null;
}
async function toggleChatbot(id){
  const conversation=conversations.find(item=>item.phone_number===id);if(!conversation)return;
  try{const result=await fetchJson(`/api/conversations/${encodeURIComponent(id)}/chatbot`,{method:'PATCH',body:JSON.stringify({enabled:!conversation.chatbot_enabled})});conversation.chatbot_enabled=result.conversation.chatbot_enabled;renderChats();}
  catch(error){console.error(error);alert(error.message);}
}
async function sendReply(event){
  event.preventDefault();
  if(!activeConversation)return;
  const input=document.querySelector('#chat-reply-input');
  const button=document.querySelector('#chat-reply-send');
  const error=document.querySelector('#chat-reply-error');
  const message=input.value.trim();
  if(!message)return;
  button.disabled=true;error.textContent='';
  try{
    const result=await fetchJson(`/api/conversations/${encodeURIComponent(activeConversation.id)}/messages`,{method:'POST',body:JSON.stringify({message})});
    historyById[activeConversation.id]=[...(historyById[activeConversation.id]||[]),result.message];
    input.value='';renderModalMessages();refreshChats();
  }catch(err){error.textContent=err.message||'Pesan gagal dikirim.';}
  finally{button.disabled=false;input.focus();}
}
async function refreshChats(){
  if(chatsBusy)return;chatsBusy=true;
  try{const search=document.querySelector('#chat-search').value.trim();const data=await fetchJson(`/api/chats${search?`?search=${encodeURIComponent(search)}`:''}`);conversations=getConversations(data);renderChats();document.querySelector('#sync-time').textContent=`Sinkronisasi ${new Date(data.syncedAt).toLocaleTimeString('id-ID')}`;}
  catch(error){console.error(error);document.querySelector('#chat-list').innerHTML=`<p class="text-sm text-rose-400">${esc(error.message||'Daftar chat gagal dimuat.')}</p>`;}finally{chatsBusy=false;}
}
document.querySelector('#chat-search').addEventListener('input',()=>{clearTimeout(window.searchTimer);window.searchTimer=setTimeout(refreshChats,250);});
document.querySelector('#chat-modal-close').addEventListener('click',closeChat);
document.querySelector('#chat-modal').addEventListener('click',event=>{if(event.target.id==='chat-modal')closeChat();});
document.querySelector('#chat-reply-form').addEventListener('submit',sendReply);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('#chat-modal').hidden)closeChat();});
document.querySelector('#logout-button')?.addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST'});location.assign('/login');});
async function updateConnectionBadge(){try{const status=await fetchJson('/api/whatsapp/status');const badge=document.querySelector('#connection-badge');badge.textContent=status.status==='connected'?'Connected':status.status==='waiting_qr'?'Waiting QR Scan':'Disconnected';badge.className=`badge ${status.status==='connected'?'badge-green':status.status==='waiting_qr'?'badge-yellow':'badge-muted'}`;}catch(error){console.error(error);}}
refreshChats();updateConnectionBadge();setInterval(refreshChats,5000);setInterval(updateConnectionBadge,5000);
