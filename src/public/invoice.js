let rows=[];
let fields=[];
const packageOptions=[
  'Wedding - Basic','Wedding - Pro','Wedding - Max',
  'Prewedding - Basic','Prewedding - Pro','Prewedding - Max',
  'Engagement - Basic','Engagement - Pro',
  'Bundling Package - Basic','Bundling Package - Pro','Bundling Package - Max',
  'Siraman','Maternity','Wisuda','Event','Customize Package'
];
function escapeHtml(value=''){
  return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function render(){
  const query=document.querySelector('#invoice-search').value.trim().toLowerCase();
  const visible=rows.filter(row=>JSON.stringify([row.no,row.client?.nama_cpp,row.client?.nama_cpw,row.client?.no_wa,...fields.map(field=>row[field])]).toLowerCase().includes(query));
  const columns=['Client','no_wa',...fields,'Aksi'];
  document.querySelector('#invoice-head').innerHTML=columns.map((label,index)=>`<th class="${index===0?'invoice-client-column':index===1?'invoice-phone-column':''}">${escapeHtml(label)}</th>`).join('');
  const body=document.querySelector('#invoice-rows');
  if(!visible.length){body.innerHTML=`<tr><td colspan="${Math.max(columns.length,1)}" class="empty-cell">${rows.length?'Tidak ada data yang cocok.':'Belum ada data invoice.'}</td></tr>`;return;}
  body.innerHTML=visible.map(row=>`<tr><td class="invoice-client-column"><strong title="${escapeHtml([row.client?.nama_cpp,row.client?.nama_cpw].filter(Boolean).join(' ')||`Client #${row.no}`)}">${escapeHtml([row.client?.nama_cpp,row.client?.nama_cpw].filter(Boolean).join(' ')||`Client #${row.no}`)}</strong></td><td class="invoice-phone-column">${row.client?.no_wa?`<button class="client-wa-history-trigger" type="button" data-open-wa-history="${escapeHtml(row.client.no_wa)}">${escapeHtml(row.client.no_wa)}</button>`:'-'}</td>${fields.map(field=>{
    const value=row[field];
    if(typeof value==='boolean')return `<td><label class="inline-flex items-center gap-2"><input type="checkbox" data-invoice-field="${escapeHtml(field)}" data-invoice-no="${escapeHtml(row.no)}" ${value?'checked':''}><span>${value?'Ya':'Tidak'}</span></label></td>`;
    if(field==='package'){
      const current=String(value??'');
      const options=[...new Set([...packageOptions,...(current&&!packageOptions.includes(current)?[current]:[])])];
      return `<td class="invoice-package-column"><select class="field" data-invoice-field="package" data-invoice-no="${escapeHtml(row.no)}" aria-label="Package untuk ${escapeHtml(row.client?.nama_cpp||row.no)}"><option value="">Pilih package</option>${options.map(option=>`<option value="${escapeHtml(option)}" ${current===option?'selected':''}>${escapeHtml(option)}</option>`).join('')}</select></td>`;
    }
    const type=typeof value==='number'?'number':(/(^|_)(date|tanggal)(_|$)/i.test(field)?'date':'text');
    return `<td class="${field==='created_date'?'invoice-date-column':''}"><span class="invoice-edit-cell"><input class="field" type="${type}" value="${escapeHtml(value??'')}" data-invoice-field="${escapeHtml(field)}" data-invoice-no="${escapeHtml(row.no)}" aria-label="${escapeHtml(field)}"></span></td>`;
  }).join('')}<td class="invoice-actions-column"><button class="client-copy-link" type="button" data-save-row="${escapeHtml(row.no)}" disabled>Simpan</button></td></tr>`).join('');
  body.querySelectorAll('[data-invoice-field]').forEach(control=>{
    const mark=()=>markRowChanged(control.closest('tr'));
    control.addEventListener('input',mark);
    control.addEventListener('change',mark);
  });
  body.querySelectorAll('[data-save-row]').forEach(button=>button.addEventListener('click',()=>saveRow(button)));
  body.querySelectorAll('[data-open-wa-history]').forEach(button=>button.addEventListener('click',()=>openWaHistory(button.dataset.openWaHistory)));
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
    body.innerHTML=(result.messages||[]).map(message=>{
      const isReply=message.sender_name==='Chatbot'||message.sender_name==='Admin'||message.sender_name!==clientName;
      const side=isReply?'bot-reply-row':'client-message-row';
      return '<article class="message-row '+side+'"><div class="flex flex-wrap items-center justify-between gap-2"><strong>'+escapeHtml(message.sender_name||'Unknown')+'</strong><time class="text-xs text-slate-500">'+new Date(message.message_timestamp).toLocaleString('id-ID')+'</time></div><p class="mt-2 whitespace-pre-wrap text-slate-200">'+escapeHtml(message.message_body)+'</p></article>';
    }).join('')||'<p class="text-sm text-slate-500">Belum ada riwayat chat untuk nomor ini.</p>';
    body.scrollTop=body.scrollHeight;
  }catch(error){body.innerHTML='<p class="text-sm text-rose-400">'+escapeHtml(error.message||'Riwayat chat gagal dimuat.')+'</p>';}
}
function closeWaHistory(){document.querySelector('#wa-history-modal').hidden=true;}
function controlValue(control){
  if(control.type==='checkbox')return control.checked;
  if(control.value==='')return null;
  return control.type==='number'?Number(control.value):control.value;
}
function markRowChanged(tr){
  if(!tr)return;
  const button=tr.querySelector('[data-save-row]');
  const row=rows.find(item=>String(item.no)===button?.dataset.saveRow);
  if(!button||!row)return;
  const changed=[...tr.querySelectorAll('[data-invoice-field]')].some(control=>{
    const value=controlValue(control),saved=row[control.dataset.invoiceField]??null;
    return value!==saved;
  });
  tr.querySelectorAll('input[type="checkbox"][data-invoice-field]').forEach(control=>{const text=control.parentElement.querySelector('span');if(text)text.textContent=control.checked?'Ya':'Tidak';});
  button.disabled=!changed;
}
async function saveRow(button){
  const tr=button.closest('tr');
  const no=button.dataset.saveRow;
  const row=rows.find(item=>String(item.no)===no);
  const controls=[...tr.querySelectorAll('[data-invoice-field]')];
  const fieldsToSave=Object.fromEntries(controls.filter(control=>controlValue(control)!==(row[control.dataset.invoiceField]??null)).map(control=>[control.dataset.invoiceField,controlValue(control)]));
  if(!Object.keys(fieldsToSave).length)return;
  button.disabled=true;button.textContent='Menyimpan...';
  controls.forEach(control=>control.disabled=true);
  try{
    const response=await fetch(`/api/clients/invoice-payment/${encodeURIComponent(no)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:fieldsToSave})});
    const result=await response.json();
    if(response.status===401){location.assign('/login');return;}
    if(!response.ok)throw new Error(result.error||'Data invoice gagal disimpan.');
    Object.assign(row,result.row);
    render();
  }catch(error){
    controls.forEach(control=>control.disabled=false);
    button.disabled=false;button.textContent='Simpan';
    alert(error.message||'Data invoice gagal disimpan.');
  }
}
async function refresh(){
  try{
    const response=await fetch('/api/clients/invoice-payment');
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Data invoice gagal dimuat.');
    rows=result.rows||[];
    fields=[...new Set(result.fields||rows.flatMap(row=>Object.keys(row).filter(key=>key!=='client'&&key!=='no')))];
    if(fields.includes('package')){
      fields=fields.filter(field=>field!=='package');
      const createdDateIndex=fields.indexOf('created_date');
      fields.splice(createdDateIndex<0?0:createdDateIndex,0,'package');
    }
    render();
    document.querySelector('#invoice-sync').textContent=`Sinkronisasi ${new Date(result.syncedAt).toLocaleTimeString('id-ID')}`;
  }catch(error){
    console.error(error);
    document.querySelector('#invoice-rows').innerHTML='<tr><td class="empty-cell">Data invoice gagal dimuat.</td></tr>';
    document.querySelector('#invoice-sync').textContent=error.message||'Gagal memuat data';
  }
}
document.querySelector('#invoice-search').addEventListener('input',render);
document.querySelector('#wa-history-close')?.addEventListener('click',closeWaHistory);
document.querySelector('#wa-history-modal')?.addEventListener('click',event=>{if(event.target.id==='wa-history-modal')closeWaHistory();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('#wa-history-modal').hidden)closeWaHistory();});
document.querySelector('#logout-button')?.addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST'});location.assign('/login');});
refresh();
