const THEME_KEY='whatsapp-dashboard-theme';
function applyTheme(theme){
  const selected=theme==='light'?'light':'dark';
  document.documentElement.dataset.theme=selected;
  try{localStorage.setItem(THEME_KEY,selected);}catch(error){console.warn('Theme preference could not be saved.',error);}
  document.querySelectorAll('[data-theme-toggle]').forEach(button=>{
    const label=button.querySelector('.theme-label');
    if(label)label.textContent=selected==='dark'?'Bright mode':'Dark mode';
    button.setAttribute('aria-label',selected==='dark'?'Aktifkan mode terang':'Aktifkan mode gelap');
    button.setAttribute('aria-pressed',String(selected==='light'));
    button.title=selected==='dark'?'Aktifkan mode terang':'Aktifkan mode gelap';
  });
  window.dispatchEvent(new CustomEvent('dashboard-theme-change',{detail:{theme:selected}}));
}
document.querySelectorAll('[data-theme-toggle]').forEach(button=>button.addEventListener('click',()=>{
  applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
}));
applyTheme(document.documentElement.dataset.theme||'dark');
