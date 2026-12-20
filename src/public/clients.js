let clients=[];
let loading=false;
const isPitching=document.querySelector('[data-client-list-type]')?.dataset.clientListType==='pitching';
const clientStatus=isPitching?'pitching':'deal';
const clientsEndpoint=isPitching?'/api/clients/pitching':'/api/clients';
const categories=['Wedding','Prewedding','Engagement','Siraman','Wisuda','Maternity','Produk','Event'];
let activeCategory=categories[0];
const categoryFields={Wedding:'wedding',Prewedding:'prewedding',Engagement:'engagement',Siraman:'siraman',Wisuda:'wisuda',Maternity:'maternity',Produk:'produk',Event:'event'};
const categoryColumnMap={
  Wedding:['wedding','tgl_wedding','lokasi_wedding'],
  Prewedding:['prewedding','tgl_prewedding','lokasi_prewedding'],
  Engagement:['engagement','tgl_engagement','lokasi_engagement'],
  Siraman:['siraman','tgl_siraman','lokasi_siraman'],
  Wisuda:['wisuda','tgl_wisuda','lokasi_wisuda'],
  Maternity:['maternity','tgl_maternity','lokasi_maternity'],
  Produk:['produk','tgl_produk','lokasi_produk'],
  Event:['event','tgl_event','lokasi_event']
};
const categoryColumns=[
  ...Object.entries(categoryFields).map(([label,key])=>({label,key,type:'boolean'})),
  ...['wedding','prewedding','engagement','siraman','wisuda','maternity','produk','event'].map(key=>({label:`tgl_${key}`,key:`tgl_${key}`,type:'date'})),
  ...['wedding','prewedding','engagement','siraman','wisuda','maternity','produk','event'].map(key=>({label:`lokasi_${key}`,key:`lokasi_${key}`,type:'text'}))
];
function escapeHtml(value=''){
  return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function clientDashboardSlug(client){
  return [client.nama_cpp,client.nama_cpw].filter(value=>String(value||'').trim()).join('_')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
}
function formatLongDate(value){
  const [year,month,day]=String(value).slice(0,10).split('-').map(Number);
  const date=new Date(year,month-1,day);
  if(!year||!month||!day||Number.isNaN(date.getTime()))return escapeHtml(value);
  const weekday=new Intl.DateTimeFormat('id-ID',{weekday:'long'}).format(date);
  const capitalizedWeekday=weekday.charAt(0).toLocaleUpperCase('id-ID')+weekday.slice(1);
  return `${capitalizedWeekday}, ${String(day).padStart(2,'0')}/${String(month).padStart(2,'0')}/${year}`;
}
function getCategoryData(client){
  return Array.isArray(client.data_category)?client.data_category[0]:client.data_category;
}
function getClientCategories(client){
  if(isPitching)return client.client_category?[client.client_category]:[];
  const data=getCategoryData(client);
  return categories.filter(category=>data?.[categoryFields[category]]===true);
}
function renderTabs(){
  const container=document.querySelector('#client-category-tabs');
  container.innerHTML=categories.map(category=>{
    const count=clients.filter(client=>getClientCategories(client).includes(category)).length;
    return `<button class="client-category-tab ${activeCategory===category?'active':''}" type="button" role="tab" aria-selected="${activeCategory===category}" data-category="${escapeHtml(category)}">${escapeHtml(category)} <span>${count}</span></button>`;
  }).join('');
  container.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{activeCategory=button.dataset.category;renderClients();}));
}
function renderClients(){
  const head=document.querySelector('#clients-head');
  const baseColumns=[{label:'nama_cpp',key:'nama_cpp',type:'client'},{label:'nama_cpw',key:'nama_cpw',type:'client'},{label:'no_wa',key:'no_wa',type:'client'}];
  const selectedCategoryColumns=categoryColumns.filter(column=>categoryColumnMap[activeCategory]?.includes(column.key));
  const displayColumns=isPitching?[]:[...baseColumns,...selectedCategoryColumns];
  if(!isPitching){
    const locationIndex=displayColumns.findIndex(column=>column.key===`lokasi_${categoryFields[activeCategory]?.toLowerCase()}`);
    if(locationIndex>=0)displayColumns.splice(locationIndex+1,0,{label:'Link Dashboard Client',key:'client_dashboard',type:'dashboard-link'});
  }
  const columns=isPitching?['Nama client','Nomor WhatsApp','Kategori','Pesan terakhir','Terakhir diperbarui','']:displayColumns.map(column=>column.label);
  head.innerHTML=columns.map(column=>`<th>${escapeHtml(column)}</th>`).join('');
  renderTabs();
  const query=document.querySelector('#clients-search').value.trim().toLowerCase();
  const categoryClients=clients.filter(client=>getClientCategories(client).includes(activeCategory));
  const filtered=categoryClients.filter(client=>{
    const searchable=isPitching?`${client.sender_name||''} ${client.phone_number||''}`:`${client.nama_cpp||''} ${client.nama_cpw||''} ${client.no_wa||''} ${client.no||''}`;
    return searchable.toLowerCase().includes(query);
  });
  const tbody=document.querySelector('#clients-rows');
  document.querySelector('#clients-total').textContent=clients.length;
  if(!filtered.length){
    const description=clients.length?'Tidak ada client di kategori ini atau tidak cocok dengan pencarian.':`Belum ada client${isPitching?' berstatus pitching':''}.`;
    tbody.innerHTML=`<tr><td colspan="6" class="empty-cell">${description}</td></tr>`;
    return;
  }
  if(!isPitching){
    tbody.innerHTML=filtered.map(client=>{
      const categoryData=getCategoryData(client)||{};
      const values=displayColumns.map(column=>{
        const value=column.type==='client'?client[column.key]:categoryData[column.key];
        if(column.type==='dashboard-link'){
          const slug=clientDashboardSlug(client);
          if(!slug)return '-';
          const url=`${location.origin}/clients/template/${slug}`;
          return `<span class="client-data-link-group"><a class="client-data-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Buka Dashboard</a><button class="client-copy-link" type="button" data-copy-dashboard="${escapeHtml(url)}">Salin</button></span>`;
        }
        if(value==null)return '-';
        if(column.key==='rate_harga')return escapeHtml(Number(value).toLocaleString('id-ID'));
        if(column.type==='boolean')return `<span class="client-boolean-indicator ${value===true?'is-true':'is-false'}" role="img" aria-label="${value===true?'TRUE':'FALSE'}" title="${value===true?'TRUE':'FALSE'}"></span>`;
        if(column.type==='date')return formatLongDate(value);
        return escapeHtml(value);
      });
      return `<tr>${values.map((value,index)=>`<td>${index===0||index===1?`<strong>${value}</strong>`:value}</td>`).join('')}</tr>`;
    }).join('');
    tbody.querySelectorAll('[data-copy-dashboard]').forEach(button=>button.addEventListener('click',async()=>{
      const original=button.textContent;
      try{
        if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(button.dataset.copyDashboard);
        else{const input=document.createElement('textarea');input.value=button.dataset.copyDashboard;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();document.execCommand('copy');input.remove();}
        button.textContent='Tersalin';
      }catch(error){console.error(error);button.textContent='Gagal';}
      setTimeout(()=>{button.textContent=original;},1500);
    }));
    return;
  }
  tbody.innerHTML=filtered.map(client=>{
    const phone=String(client.phone_number||'');
    const waNumber=phone.replace(/\D/g,'');
    const body=String(client.last_message_body||'').replace(/\s+/g,' ').trim();
    const preview=body.length>120?`${body.slice(0,120).trimEnd()}...`:body;
    const updated=client.updated_at?new Date(client.updated_at).toLocaleString('id-ID'):'-';
    const options=categories.slice(1).filter(category=>category!=='Produk').map(category=>`<option value="${category}" ${client.client_category===category?'selected':''}>${category}</option>`).join('');
    return `<tr><td><strong>${escapeHtml(client.sender_name||'Unknown')}</strong></td><td>${escapeHtml(phone)}</td><td><select class="client-category-select" data-client-id="${escapeHtml(client.id)}" aria-label="Kategori ${escapeHtml(client.sender_name||phone)}"><option value="">Pilih kategori</option>${options}</select></td><td class="client-message-cell" title="${escapeHtml(body)}">${escapeHtml(preview||'Belum ada pesan')}</td><td>${updated}</td><td><a class="client-wa-link" href="https://wa.me/${escapeHtml(waNumber)}" target="_blank" rel="noopener noreferrer">Buka WhatsApp</a></td></tr>`;
  }).join('');
  tbody.querySelectorAll('.client-category-select').forEach(select=>select.addEventListener('change',()=>updateCategory(select)));
}
async function updateCategory(select){
  const previous=clients.find(client=>client.id===select.dataset.clientId)?.client_category||'';
  select.disabled=true;
  try{
    const response=await fetch(`/api/clients/${encodeURIComponent(select.dataset.clientId)}/category`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({category:select.value,status:clientStatus})});
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Kategori gagal disimpan.');
    const client=clients.find(item=>item.id===select.dataset.clientId);
    if(client)client.client_category=result.client.client_category;
    renderClients();
  }catch(error){
    console.error(error);
    select.value=previous;
    alert(error.message||'Kategori gagal disimpan. Pastikan migrasi database sudah dijalankan.');
  }finally{select.disabled=false;}
}
async function refreshClients(){
  if(loading)return;
  loading=true;
  try{
    const response=await fetch(clientsEndpoint);
    if(response.status===401){location.assign('/login');return;}
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Gagal memuat data client.');
    clients=result.clients||[];
    renderClients();
    document.querySelector('#clients-sync').textContent=`Sinkronisasi ${new Date(result.syncedAt).toLocaleTimeString('id-ID')}`;
  }catch(error){
    console.error(error);
    document.querySelector('#clients-rows').innerHTML='<tr><td colspan="6" class="empty-cell">Data client gagal dimuat.</td></tr>';
  }finally{loading=false;}
}
document.querySelector('#clients-search').addEventListener('input',renderClients);
document.querySelector('#logout-button')?.addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST'});location.assign('/login');});
refreshClients();
setInterval(refreshClients,15000);
