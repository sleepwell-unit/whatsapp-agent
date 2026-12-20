const clientMetricKeys = ['pitching', 'dealsThisMonth', 'completed'];
const statusOptions = ['new','ongoing','pitching','pricelist','booked','deal','completed'];
let chart;
let questionsChart;

function applyChartTheme(){
  const light=document.documentElement.dataset.theme==='light';
  const tick=light?'#64748b':'#94a3b8';
  const grid=light?'#e2e8f0':'#1e293b';
  for(const instance of [chart,questionsChart]){
    if(!instance)continue;
    for(const axis of ['x','y']){
      instance.options.scales[axis].grid.color=grid;
      instance.options.scales[axis].ticks.color=tick;
    }
    instance.update('none');
  }
}

function renderQuestionsChart(trend){
  if(!window.Chart||!trend)return;
  const colors=['#f59e0b','#34d399','#38bdf8','#a78bfa','#f472b6','#fb7185'];
  const datasets=trend.datasets.map((dataset,index)=>({label:dataset.label,data:dataset.data,borderColor:colors[index%colors.length],backgroundColor:colors[index%colors.length],tension:.3,pointRadius:2,pointHoverRadius:5,borderWidth:2}));
  if(!questionsChart){
    questionsChart=new Chart(document.querySelector('#questions-chart'),{type:'line',data:{labels:trend.labels,datasets},options:{responsive:true,maintainAspectRatio:true,interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom',labels:{usePointStyle:true,boxWidth:8}},tooltip:{callbacks:{label:context=>` ${context.dataset.label}: ${context.raw} pertanyaan`}}},scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true}},y:{beginAtZero:true,ticks:{precision:0},title:{display:true,text:'Jumlah pertanyaan'}}}}});
    applyChartTheme();
  }else{
    questionsChart.data.labels=trend.labels;
    questionsChart.data.datasets=datasets;
    questionsChart.update('none');
  }
}

function escapeHtml(value=''){
  return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function previewText(value='',limit=140){
  const text=String(value).replace(/\s+/g,' ').trim();
  return text.length>limit?`${text.slice(0,limit).trimEnd()}…`:text;
}

async function api(url,options={}){
  const response=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});
  if(response.status===401){location.assign('/login');throw new Error('Sesi berakhir.');}
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'Permintaan gagal.');
  return data;
}

function renderRecent(rows){
  const list=document.querySelector('#recent-list');
  if(!rows.length){list.innerHTML='<p class="text-sm text-slate-500">Belum ada percakapan.</p>';return;}
  list.innerHTML=rows.map(row=>{const fullMessage=String(row.last_message_body||'');return `<div class="recent-conversation-row flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3"><div class="recent-conversation-copy min-w-0"><p class="font-medium">${escapeHtml(row.sender_name)} <span class="text-xs text-slate-500">${escapeHtml(row.phone_number)}</span></p><p class="recent-message-preview mt-1 text-sm text-slate-400" title="${escapeHtml(fullMessage)}">${escapeHtml(previewText(fullMessage))}</p></div><select class="status-select" data-id="${escapeHtml(row.id)}">${statusOptions.map(s=>`<option ${s===row.status?'selected':''} value="${s}">${s}</option>`).join('')}</select></div>`;}).join('');
  list.querySelectorAll('select').forEach(select=>select.addEventListener('change',async event=>{
    try{await api(`/api/conversations/${encodeURIComponent(event.target.dataset.id)}/status`,{method:'PATCH',body:JSON.stringify({status:event.target.value})});}
    catch(error){alert(error.message);}
  }));
}

function renderClientChart(metrics){
  if(!window.Chart)return;
  const labels=['Client Pitching','Client berjalan','Client selesai'];
  const values=clientMetricKeys.map(key=>metrics[key]||0);
  if(!chart){
    chart=new Chart(document.querySelector('#clients-chart'),{
      type:'bar',
      data:{labels,datasets:[{label:'Jumlah client',data:values,backgroundColor:['#34d399','#818cf8','#38bdf8'],borderRadius:7,maxBarThickness:64}]},
      options:{responsive:true,maintainAspectRatio:true,layout:{padding:{top:16}},plugins:{legend:{display:false},tooltip:{callbacks:{label:context=>` ${context.raw} client`}}},scales:{x:{ticks:{color:'#cbd5e1'},grid:{display:false}},y:{beginAtZero:true,ticks:{precision:0,color:'#94a3b8'},grid:{color:'#334155'}}}},
      plugins:[{id:'clientValueLabels',afterDatasetsDraw(instance){
        const {ctx}=instance;
        ctx.save();
        ctx.fillStyle=document.documentElement.dataset.theme==='light'?'#334155':'#e2e8f0';
        ctx.font='600 12px sans-serif';
        ctx.textAlign='center';
        ctx.textBaseline='bottom';
        instance.getDatasetMeta(0).data.forEach((bar,index)=>ctx.fillText(String(instance.data.datasets[0].data[index]),bar.x,bar.y-5));
        ctx.restore();
      }}]
    });
    applyChartTheme();
  }else{
    chart.data.datasets[0].data=values;
    chart.update('none');
  }
}

async function refresh(){
  try{
    const data=await api('/api/dashboard/summary');
    renderQuestionsChart(data.questionTrend);
    renderClientChart(data.metrics);
    renderRecent(data.recent);
  }catch(error){console.error(error);}
}

document.querySelector('#logout-button')?.addEventListener('click',async()=>{
  await fetch('/api/auth/logout',{method:'POST'});
  location.assign('/login');
});

async function updateBadge(){
  try{
    const data=await api('/api/whatsapp/status');
    const badge=document.querySelector('#connection-badge');
    badge.textContent=data.status==='connected'?'Connected':data.status==='waiting_qr'?'Waiting QR Scan':'Disconnected';
    badge.className=`badge ${data.status==='connected'?'badge-green':data.status==='waiting_qr'?'badge-yellow':'badge-muted'}`;
  }catch{}
}

window.addEventListener('dashboard-theme-change',applyChartTheme);
refresh();
updateBadge();
setInterval(refresh,5000);
setInterval(updateBadge,5000);
