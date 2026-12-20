const sidebar = document.querySelector('#app-sidebar');
const sidebarToggle = document.querySelector('#sidebar-toggle');
const backdrop = document.querySelector('#sidebar-backdrop');
const collapseButton = document.querySelector('#sidebar-collapse');
function setCollapsed(collapsed){
  sidebar?.classList.toggle('is-collapsed',collapsed);
  document.body.classList.toggle('sidebar-collapsed',collapsed);
  collapseButton?.setAttribute('aria-expanded',String(!collapsed));
  collapseButton?.setAttribute('aria-label',collapsed?'Tampilkan menu':'Sembunyikan menu');
  if(collapseButton)collapseButton.title=collapsed?'Tampilkan menu':'Sembunyikan menu';
  try{localStorage.setItem('dashboard-sidebar-collapsed',String(collapsed));}catch{}
}
try{setCollapsed(localStorage.getItem('dashboard-sidebar-collapsed')==='true');}catch{setCollapsed(false);}
collapseButton?.addEventListener('click',()=>setCollapsed(!sidebar?.classList.contains('is-collapsed')));
function closeSidebar(){sidebar?.classList.remove('is-open');backdrop?.classList.add('hidden');sidebarToggle?.setAttribute('aria-expanded','false');document.body.classList.remove('overflow-hidden');}
function openSidebar(){sidebar?.classList.add('is-open');backdrop?.classList.remove('hidden');sidebarToggle?.setAttribute('aria-expanded','true');document.body.classList.add('overflow-hidden');}
sidebarToggle?.addEventListener('click',()=>sidebar?.classList.contains('is-open')?closeSidebar():openSidebar());
backdrop?.addEventListener('click',closeSidebar);
sidebar?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{if(window.matchMedia('(max-width: 767px)').matches)closeSidebar();}));
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeSidebar();});
