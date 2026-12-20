const listType=document.querySelector('[data-client-data-type]').dataset.clientDataType;
const isSoftFiles=listType==='soft-files';
const progressType=listType.startsWith('progress-')?listType.slice('progress-'.length):null;
const progressFieldByType={album:'album_progress',video:'video_progress',cetakan:'percetakan_progress'};
const progressOutputFieldByType={album:'album_output',video:'video_output',cetakan:'percetakan_output'};
const progressOptions={
  album:['belum dikerjakan','processing','approve client','revisi','sedang dicetak','done'],
  video:['belum dikerjakan','processing','approve client','revisi','done'],
  cetakan:['belum dikerjakan','processing','revisi','dicetak','done']
};
const progressStatusColors={'belum dikerjakan':'red',processing:'yellow',revisi:'orange',dicetak:'blue','sedang dicetak':'blue',done:'green','approve client':'blue'};
const progressField=progressType?progressFieldByType[progressType]:null;
const endpoint=isSoftFiles?'/api/clients/soft-files':progressType?`/api/clients/progress/${progressType}`:'/api/clients/album';
const categories=['Wedding','Prewedding','Engagement','Siraman','Wisuda','Maternity','Produk','Event'];
const categoryFields={Wedding:'wedding',Prewedding:'prewedding',Engagement:'engagement',Siraman:'siraman',Wisuda:'wisuda',Maternity:'maternity',Produk:'produk',Event:'event'};
const baseColumns=[
  {label:'nama_cpp',key:'nama_cpp',source:'client'},
  {label:'nama_cpw',key:'nama_cpw',source:'client'},
  {label:'no_wa',key:'no_wa',source:'client'}
];
const albumColumns=[
  ...baseColumns,
  {label:'album_progress',key:'album_progress',source:'progress',type:'status-indicator'},
  {label:'percetakan_done',key:'percetakan_progress',source:'progress',type:'status-indicator'},
  {label:'video_progress',key:'video_progress',source:'progress',type:'status-indicator'}
];
const fileColumns=[
  {label:'wedding_softfile_foto',key:'wedding_softfile_foto'},
  {label:'wedding_softfile_video',key:'wedding_softfile_video'},
  {label:'prewedding_softfile_foto',key:'prewedding_softfile_foto'},
  {label:'prewedding_softfile_video',key:'prewedding_softfile_video'},
  {label:'engagement_softfile_foto',key:'engagement_softfile_foto'},
  {label:'engagement_softfile_video',key:'engagement_softfile_video'},
  {label:'siraman_softfile_foto',key:'siraman_softfile_foto'},
  {label:'siraman_softfile_video',key:'siraman_softfile_video'},
  {label:'maternity_softfile_foto',key:'maternity_softfile_foto'},
  {label:'maternity_softfile_video',key:'maternity_softfile_video'},
  {label:'produk_softfile_foto',key:'produk_softfile_foto'},
  {label:'produk_softfile_video',key:'produk_softfile_video'},
  {label:'wisuda_softfile_foto',key:'wisuda_softfile_foto'},
  {label:'wisuda_softfile_video',key:'wisuda_softfile_video'},
  {label:'event_softfile_foto',key:'event_softfile_foto'},
  {label:'event_softfile_video',key:'event_softfile_video'}
];
const columnsByCategory={
  Wedding:['wedding_softfile_foto','wedding_softfile_video'],
  Prewedding:['prewedding_softfile_foto','prewedding_softfile_video'],
  Engagement:['engagement_softfile_foto','engagement_softfile_video'],
  Siraman:['siraman_softfile_foto','siraman_softfile_video'],
  Wisuda:['wisuda_softfile_foto','wisuda_softfile_video'],
  Maternity:['maternity_softfile_foto','maternity_softfile_video'],
  Produk:['produk_softfile_foto','produk_softfile_video'],
  Event:['event_softfile_foto','event_softfile_video']
};
let clients=[];
let activeCategory=categories[0];
let loading=false;
let columns=[];
function escapeHtml(value=''){
  return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function renderLink(value,withCopy=false,edit=null){
  const raw=String(value??'').trim();
  const editButton=edit?'<button class="client-copy-link client-edit-link" type="button" data-edit-link data-client-no="'+escapeHtml(edit.no)+'" data-link-field="'+escapeHtml(edit.field)+'" data-link-label="'+escapeHtml(edit.label)+'" data-value-type="link" data-link-value="'+escapeHtml(raw)+'">Edit</button>':'';
  if(!/^https?:\/\//i.test(raw))return edit?'<span class="client-data-link-group">'+escapeHtml(value)+editButton+'</span>':escapeHtml(value);
  const link=`<a class="client-data-link" href="${escapeHtml(raw)}" target="_blank" rel="noopener noreferrer">LINK TERSEDIA</a>`;
  return withCopy?`<span class="client-data-link-group">${link}<button class="client-copy-link" type="button" data-copy-link="${escapeHtml(raw)}">Salin</button>${editButton}</span>`:link;
}
function categoryData(client){return client.data_category||{};}
function clientHasCategory(client,category){return categoryData(client)[categoryFields[category]]===true;}
function applyProgressStatusStyle(input){
  input.classList.remove('status-red','status-yellow','status-orange','status-blue','status-green','status-muted');
  input.classList.add('status-'+(progressStatusColors[input.value]||'muted'));
}
function renderTabs(){
  if(!isSoftFiles)return;
  const tabs=document.querySelector('#client-data-tabs');
  tabs.innerHTML=categories.map(category=>{
    const count=clients.filter(client=>clientHasCategory(client,category)).length;
    return `<button class="client-category-tab ${activeCategory===category?'active':''}" type="button" role="tab" aria-selected="${activeCategory===category}" data-category="${category}">${category} <span>${count}</span></button>`;
  }).join('');
  tabs.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{activeCategory=button.dataset.category;render();}));
}
function getColumns(){
  if(progressField){
    const columns=[...baseColumns];
    if(progressType==='album'){
      columns.push({label:'wedding_softfile_foto',key:'wedding_softfile_foto',source:'files',type:'link',editableLink:true,linkField:'wedding_softfile_foto'});
      columns.push({label:'foto_group',key:'foto_group',source:'files',type:'longtext',editableText:true,linkField:'foto_group'});
    }
    columns.push({label:progressField,key:progressField,source:'progress',editable:true,options:progressOptions[progressType]});
    if(progressType==='cetakan')columns.push({label:'album_progress',key:'album_progress',source:'progress',editable:true,options:progressOptions.album});
    else columns.push({label:'output',key:progressOutputFieldByType[progressType],source:'progress',type:'link',editableLink:true,linkField:'output'});
    return columns;
  }
  if(!isSoftFiles)return albumColumns;
  const selected=fileColumns.filter(column=>columnsByCategory[activeCategory]?.includes(column.key));
  return [...baseColumns,...selected.map(column=>({...column,source:'files',type:'link',editableLink:true,linkField:column.key}))];
}
function render(){
  renderTabs();
  columns=getColumns();
  document.querySelector('#client-data-head').innerHTML=columns.map(column=>`<th>${escapeHtml(column.label)}</th>`).join('');
  const search=document.querySelector('#client-data-search').value.trim().toLowerCase();
  const filtered=clients.filter(client=>{
    const matchesCategory=!isSoftFiles||clientHasCategory(client,activeCategory);
    const searchable=`${client.no||''} ${client.nama_cpp||''} ${client.nama_cpw||''} ${client.no_wa||''}`.toLowerCase();
    return matchesCategory&&searchable.includes(search);
  });
  const tbody=document.querySelector('#client-data-rows');
  if(!filtered.length){
    tbody.innerHTML=`<tr><td colspan="${columns.length}" class="empty-cell">${clients.length?'Tidak ada data pada kategori ini atau tidak cocok dengan pencarian.':'Belum ada data client.'}</td></tr>`;
    return;
  }
  tbody.innerHTML=filtered.map(client=>`<tr>${columns.map((column,index)=>{
    const source=column.source==='client'?client:column.source==='progress'?client.data_progress:client.data_data;
    const value=source?.[column.key];
    let cell='-';
    if(column.type==='status-indicator'){
      const status=value||'belum dikerjakan';
      const color=progressStatusColors[status]||'muted';
      cell='<span class="progress-status-indicator status-'+color+'" role="img" aria-label="'+escapeHtml(status)+'" title="'+escapeHtml(status)+'"></span>';
    }
    else if(column.type==='status'){
      const status=value||'belum dikerjakan';
      const color=progressStatusColors[status]||'muted';
      cell='<span class="progress-status-badge status-'+color+'">'+escapeHtml(status)+'</span>';
    }
    else if(column.type==='boolean')cell=value==null?'':`<span class="client-boolean-indicator ${value===true?'is-true':'is-false'}" role="img" aria-label="${value===true?'TRUE':'FALSE'}" title="${value===true?'TRUE':'FALSE'}"></span>`;
    else if(column.editable){
      const selected=value||'belum dikerjakan';
      const options=column.options.map(option=>`<option value="${escapeHtml(option)}" ${selected===option?'selected':''}>${escapeHtml(option)}</option>`).join('');
      cell=`<select class="field progress-edit-field" data-saved-value="${escapeHtml(selected)}" data-client-no="${escapeHtml(client.no)}" data-progress-field="${escapeHtml(column.key)}" aria-label="${escapeHtml(column.label)} untuk ${escapeHtml(client.nama_cpp||client.no)}">${options}</select>`;
    }
    else if(!isSoftFiles&&column.key==='no_wa'&&value)cell='<button class="client-wa-history-trigger" type="button" data-open-wa-history="'+escapeHtml(value)+'">'+escapeHtml(value)+'</button>';
    else if(column.type==='link'&&value!=null&&String(value).trim())cell=renderLink(value,true,column.editableLink?{no:client.no,field:column.linkField,label:column.label}:null);
    else if(column.type==='longtext'&&value!=null&&String(value).trim())cell='<span class="client-data-link-group"><button class="client-view-foto-group" type="button" data-view-foto-group="'+escapeHtml(client.no)+'">Lihat Foto Group</button><button class="client-copy-link" type="button" data-edit-foto-group="'+escapeHtml(client.no)+'" data-client-no="'+escapeHtml(client.no)+'" data-link-field="foto_group" data-link-label="Foto Group" data-value-type="text">Edit</button></span>';
    else if((column.type==='link'&&column.editableLink)||column.editableText)cell='<button class="client-add-link" type="button" data-add-link data-client-no="'+escapeHtml(client.no)+'" data-link-field="'+escapeHtml(column.linkField)+'" data-link-label="'+escapeHtml(column.editableText?'Foto Group':column.label)+'" data-value-type="'+(column.editableText?'text':'link')+'">'+(column.editableText?'Masukan Foto Group':'Masukan Link')+'</button>';
    else if(value!=null&&value!=='')cell=escapeHtml(value);
    if(index===0||index===1)cell=`<strong>${cell}</strong>`;
    return `<td>${cell}</td>`;
  }).join('')}</tr>`).join('');
  tbody.querySelectorAll('[data-progress-field]').forEach(input=>{applyProgressStatusStyle(input);input.addEventListener('change',()=>{applyProgressStatusStyle(input);saveProgress(input);});});
  tbody.querySelectorAll('[data-copy-link]').forEach(button=>button.addEventListener('click',()=>copyLink(button)));
  tbody.querySelectorAll('[data-edit-link]').forEach(button=>button.addEventListener('click',()=>openLinkModal(button,button.dataset.linkValue)));
  tbody.querySelectorAll('[data-add-link]').forEach(button=>button.addEventListener('click',()=>openLinkModal(button)));
  tbody.querySelectorAll('[data-view-foto-group]').forEach(button=>button.addEventListener('click',()=>openFotoGroup(button.dataset.viewFotoGroup)));
  tbody.querySelectorAll('[data-edit-foto-group]').forEach(button=>button.addEventListener('click',()=>openLinkModal(button,clients.find(item=>String(item.no)===button.dataset.clientNo)?.data_data?.foto_group||'')));
  tbody.querySelectorAll('[data-open-wa-history]').forEach(button=>button.addEventListener('click',()=>openWaHistory(button.dataset.openWaHistory)));
}
async function openWaHistory(rawPhone){
  let phone=String(rawPhone||'').replace(/\D/g,'');
  if(phone.startsWith('0'))phone='62'+phone.slice(1);
  const modal=document.querySelector('#wa-history-modal');
  const title=document.querySelector('#wa-history-title');
  const body=document.querySelector('#wa-history-messages');
  title.textContent='Riwayat chat · '+rawPhone;
  body.innerHTML='<p class="text-sm text-slate-500">Memuat riwayat...</p>';
  modal.hidden=false;
  try{
    const response=await fetch('/api/conversations/phone/'+encodeURIComponent(phone)+'/messages');
    const result=await response.json();
    if(response.status===401){location.assign('/login');return;}
    if(!response.ok)throw new Error(result.error||'Riwayat chat gagal dimuat.');
    const clientName=result.conversation?.sender_name||'Unknown';
    const messages=result.messages||[];
    body.innerHTML=messages.length?messages.map(message=>{
      const isReply=message.sender_name==='Chatbot'||message.sender_name==='Admin'||message.sender_name!==clientName;
      const side=isReply?'bot-reply-row':'client-message-row';
      return '<article class="message-row '+side+'"><div class="flex flex-wrap items-center justify-between gap-2"><strong>'+escapeHtml(message.sender_name||'Unknown')+'</strong><time class="text-xs text-slate-500">'+new Date(message.message_timestamp).toLocaleString('id-ID')+'</time></div><p class="mt-2 whitespace-pre-wrap text-slate-200">'+escapeHtml(message.message_body)+'</p></article>';
    }).join(''):'<p class="text-sm text-slate-500">Belum ada riwayat chat untuk nomor ini.</p>';
    body.scrollTop=body.scrollHeight;
  }catch(error){body.innerHTML='<p class="text-sm text-rose-400">'+escapeHtml(error.message||'Riwayat chat gagal dimuat.')+'</p>';}
}
function closeWaHistory(){document.querySelector('#wa-history-modal').hidden=true;}
async function copyLink(button){
  const value=button.dataset.copyLink;
  try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);
    else{
      const helper=document.createElement('textarea');
      helper.value=value;helper.setAttribute('readonly','');helper.style.position='fixed';helper.style.opacity='0';
      document.body.appendChild(helper);helper.select();
      const copied=document.execCommand('copy');helper.remove();
      if(!copied)throw new Error('Browser tidak dapat menyalin link.');
    }
    button.textContent='Tersalin';
    setTimeout(()=>{button.textContent='Salin';},1500);
  }catch(error){
    console.error(error);
    alert('Link gagal disalin. Silakan salin alamat link secara manual.');
  }
}
async function saveProgress(input){
  const oldValue=input.dataset.savedValue??'';
  const value=input.value;
  input.disabled=true;
  try{
    const endpoint=`/api/clients/progress/${encodeURIComponent(progressType)}/${encodeURIComponent(input.dataset.clientNo)}`;
    const response=await fetch(endpoint,{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({value:value||null,field:input.dataset.progressField})
    });
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Progress gagal disimpan.');
    input.dataset.savedValue=value;
    applyProgressStatusStyle(input);
  }catch(error){
    console.error(error);
    input.value=oldValue;
    applyProgressStatusStyle(input);
    alert(error.message||'Progress gagal disimpan.');
  }finally{input.disabled=false;}
}
let activeLinkButton=null;
function openLinkModal(button,currentValue=''){
  activeLinkButton=button;
  const isLongText=button.dataset.valueType==='text';
  const isEditing=button.hasAttribute('data-edit-link');
  document.querySelector('#client-link-modal-title').textContent=isLongText?(isEditing?'Edit Foto Group':'Masukan Foto Group'):(isEditing?'Edit Link ':'Masukan Link ')+(button.dataset.linkLabel||'');
  document.querySelector('#client-link-input').value=currentValue||button.dataset.linkValue||'';
  document.querySelector('#client-link-textarea').value='';
  document.querySelector('#client-link-input').hidden=isLongText;
  document.querySelector('#client-link-textarea').hidden=!isLongText;
  document.querySelector('#client-link-input').required=!isLongText;
  document.querySelector('#client-link-textarea').required=isLongText;
  document.querySelector('#client-link-input-label').textContent=isLongText?'Teks Foto Group':'URL Link';
  document.querySelector('#client-link-input-label').htmlFor=isLongText?'client-link-textarea':'client-link-input';
  document.querySelector('#client-link-error').textContent='';
  document.querySelector('#client-link-modal').hidden=false;
  document.querySelector(isLongText?'#client-link-textarea':'#client-link-input').focus();
}
function closeLinkModal(){
  document.querySelector('#client-link-modal').hidden=true;
  activeLinkButton=null;
}
function openFotoGroup(no){
  const client=clients.find(item=>String(item.no)===String(no));
  if(!client)return;
  const coupleName=[client.nama_cpp,client.nama_cpw].filter(value=>String(value||'').trim()).join(' ').trim()||String(client.no);
  document.querySelector('#foto-group-modal-title').textContent='Foto Group — '+coupleName;
  document.querySelector('#foto-group-modal-content').textContent=client.data_data?.foto_group||'';
  document.querySelector('#foto-group-modal').hidden=false;
}
function closeFotoGroup(){document.querySelector('#foto-group-modal').hidden=true;}
async function saveLink(event){
  event.preventDefault();
  if(!activeLinkButton)return;
  const button=document.querySelector('#client-link-save');
  const errorBox=document.querySelector('#client-link-error');
  const value=(activeLinkButton.dataset.valueType==='text'?document.querySelector('#client-link-textarea').value:document.querySelector('#client-link-input').value).trim();
  button.disabled=true;errorBox.textContent='';
  try{
    const no=activeLinkButton.dataset.clientNo;
    const field=activeLinkButton.dataset.linkField;
    const linkEndpoint=isSoftFiles
      ?'/api/clients/soft-files/'+encodeURIComponent(no)+'/link'
      :'/api/clients/progress/'+encodeURIComponent(progressType)+'/'+encodeURIComponent(no)+'/links';
    const response=await fetch(linkEndpoint,{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({field,value})
    });
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Link gagal disimpan.');
    const client=clients.find(item=>String(item.no)===String(no));
    if(client){
      if(isSoftFiles){
        client.data_data=client.data_data||{};
        client.data_data[field]=result.value;
    }else if(field==='output'){
        client.data_progress=client.data_progress||{};
        client.data_progress[progressOutputFieldByType[progressType]]=result.value;
      }else{
        client.data_data=client.data_data||{};
        client.data_data[field]=result.value;
      }
    }
    closeLinkModal();render();
  }catch(error){errorBox.textContent=error.message||'Link gagal disimpan.';}
  finally{button.disabled=false;}
}
async function refresh(){
  if(loading)return;
  loading=true;
  try{
    const response=await fetch(endpoint);
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Gagal memuat data.');
    clients=result.clients||[];
    render();
    document.querySelector('#client-data-sync').textContent=`Sinkronisasi ${new Date(result.syncedAt).toLocaleTimeString('id-ID')}`;
  }catch(error){
    console.error(error);
    document.querySelector('#client-data-rows').innerHTML=`<tr><td colspan="${columns.length||6}" class="empty-cell">Data gagal dimuat.</td></tr>`;
  }finally{loading=false;}
}
document.querySelector('#client-data-search').addEventListener('input',render);
document.querySelector('#client-link-modal-close')?.addEventListener('click',closeLinkModal);
document.querySelector('#client-link-modal-cancel')?.addEventListener('click',closeLinkModal);
document.querySelector('#client-link-modal')?.addEventListener('click',event=>{if(event.target.id==='client-link-modal')closeLinkModal();});
document.querySelector('#client-link-form')?.addEventListener('submit',saveLink);
document.querySelector('#foto-group-modal-close')?.addEventListener('click',closeFotoGroup);
document.querySelector('#foto-group-modal')?.addEventListener('click',event=>{if(event.target.id==='foto-group-modal')closeFotoGroup();});
document.querySelector('#wa-history-close')?.addEventListener('click',closeWaHistory);
document.querySelector('#wa-history-modal')?.addEventListener('click',event=>{if(event.target.id==='wa-history-modal')closeWaHistory();});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  if(document.querySelector('#foto-group-modal')&&!document.querySelector('#foto-group-modal').hidden)closeFotoGroup();
  else if(document.querySelector('#wa-history-modal')&&!document.querySelector('#wa-history-modal').hidden)closeWaHistory();
  else if(document.querySelector('#client-link-modal')&&!document.querySelector('#client-link-modal').hidden)closeLinkModal();
});
document.querySelector('#logout-button')?.addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST'});location.assign('/login');});
refresh();
setInterval(refresh,15000);
