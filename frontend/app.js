/* EcoRed Circular: demostración educativa. Solo la sesión es simulada. */
const $ = id => document.getElementById(id);
const SESSION = 'ecored_demo_user';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const user = () => { try { return JSON.parse(localStorage.getItem(SESSION)); } catch { return null; } };
const path = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'home';
const field = (label,name,placeholder='',required=true,type='text',extra='') => `<label class="field">${label}<input name="${name}" type="${type}" placeholder="${placeholder}" ${required?'required':''} ${extra}></label>`;
const formData = form => Object.fromEntries(new FormData(form));
async function api(url, data) {
  const response = await fetch(url, data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Error al consultar el servidor.');
  return result;
}
function login() {
  $('app').innerHTML = `<section class="login-wrap"><form class="card login-card" id="loginForm"><h2>Iniciar sesión</h2><p class="subtitle">Acceso de demostración</p>${field('Correo electrónico','email','correo@ejemplo.com',false,'email')}${field('Contraseña','password','********',false,'password')}<button class="button" type="submit">Ingresar con correo y contraseña</button><div class="or">o</div><button class="button outline" id="googleDemo" type="button">Ingresar con Google</button><p class="note">Simulación: no se verifican credenciales ni se contacta a Google. No uses contraseñas reales.</p></form></section>`;
  function enter(email) {localStorage.setItem(SESSION, JSON.stringify({name:email.split('@')[0],email})); location.hash='#/'; render();}
  $('loginForm').onsubmit = e => {e.preventDefault(); enter(formData(e.currentTarget).email.trim() || 'demo@ecored.local');};
  $('googleDemo').onclick = () => enter('demo@ecored.local');
}
function homePage() {
  const u = user();
  $('app').innerHTML = `<section class="container"><h1>Inicio</h1><p class="subtitle">Selecciona el módulo al que deseas ingresar.</p><div class="card center identity"><h2>Usuario de demostración</h2><p><strong>Nombre:</strong> ${esc(u.name)}</p><p><strong>Correo:</strong> ${esc(u.email)}</p></div><div class="modules"><div class="card module"><h2>Empresas</h2><p>Registra empresas y consulta la información almacenada en Oracle.</p><a class="button" href="#/empresas">Ir a Empresas</a></div><div class="card module"><h2>Materiales</h2><p>Consulta y registra publicaciones relacionadas con las empresas disponibles.</p><a class="button green" href="#/materiales">Ir a Materiales</a></div></div></section>`;
}
function feedback(id,message,error=false) {const el=$(id); if(el){el.textContent=message;el.classList.toggle('error',error);}}
async function companiesPage() {
  $('app').innerHTML = `<section class="container"><h1>Empresas</h1><p class="subtitle">Registra la información básica de una empresa.</p><form id="companyForm" class="card form-card">${field('Nombre','name','Nombre de la empresa')}${field('NIT','nit','Número de identificación tributaria')}${field('Ciudad','city','Ciudad principal')}${field('Sector','sector','Sector económico')}<button class="button" type="submit">Guardar empresa</button><p id="companyFeedback" aria-live="polite"></p></form><div class="card"><h2>Empresas registradas</h2><div id="companyList">Consultando...</div></div></section>`;
  const form=$('companyForm');
  async function refresh() {
    try { const list=await api('/api/empresas'); if(!form.isConnected) return; $('companyList').innerHTML=list.length?list.map(c=>`<article class="entry"><strong>${esc(c.name)}</strong><p>NIT: ${esc(c.nit)} · ${esc(c.city)} · ${esc(c.sector)}</p></article>`).join(''):'<p class="empty">No hay empresas registradas.</p>'; }
    catch(e){if(form.isConnected) feedback('companyList',e.message,true);}
  }
  form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{await api('/api/empresas',formData(form));if(!form.isConnected)return;form.reset();feedback('companyFeedback','Empresa guardada correctamente en Oracle.');await refresh();}catch(e){if(form.isConnected)feedback('companyFeedback',e.message,true);}finally{button.disabled=false;}};
  await refresh();
}
async function materialsPage(success=false) {
  $('app').innerHTML='<section class="container"><h1>Materiales</h1><p>Consultando publicaciones...</p></section>';
  try {
    const [companies,materials]=await Promise.all([api('/api/empresas'),api('/api/materiales')]);
    if(!user()||path()!=='materiales')return;
    $('app').innerHTML=`<section class="container"><h1>Materiales</h1><p class="subtitle">Registra y consulta publicaciones asociadas a una empresa.</p>${success?'<div class="notice" role="status">Publicación creada correctamente.</div>':''}<div class="materials-grid"><form class="card" id="materialForm"><h2>Nueva publicación</h2><label class="field">Empresa<select name="company" required><option value="">Seleccione empresa</option>${companies.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>${field('Tipo de material','type','Ej. Cartón, plástico, vidrio')}<div class="two">${field('Cantidad','quantity','Ej. 80',true,'number','step="any"')}${field('Unidad','unit','kg, toneladas, unidades')}</div>${field('Ubicación','location','Ej. Recepción')}<button type="submit" class="button green" ${companies.length?'':'disabled'}>Guardar publicación</button>${companies.length?'':'<p class="note">Primero registra una empresa en el módulo Empresas.</p>'}<p id="materialFeedback" aria-live="polite"></p></form><div class="card"><h2>Publicaciones registradas</h2>${materials.length?materials.map(m=>`<article class="entry"><strong>${esc(m.type)}</strong><p>Cantidad: ${esc(m.quantity)} ${esc(m.unit)}</p><small>Ubicación: ${esc(m.location)}</small><p><small>Empresa: ${esc(companies.find(c=>c.id===m.company)?.name||'Empresa no disponible')}</small></p></article>`).join(''):'<p class="empty">Todavía no hay publicaciones.</p>'}</div></div></section>`;
    const form=$('materialForm');
    form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;const data=formData(form);data.quantity=Number(data.quantity);try{await api('/api/materiales',data);if(form.isConnected)await materialsPage(true);}catch(e){if(form.isConnected)feedback('materialFeedback',e.message,true);}finally{button.disabled=false;}};
  } catch(e) { if(user()&&path()==='materiales') $('app').innerHTML=`<section class="container"><h1>Materiales</h1><p class="error">${esc(e.message)}</p><button id="retry" class="button">Reintentar</button></section>`; if($('retry'))$('retry').onclick=()=>materialsPage(); }
}
function render() {const auth=user(); $('topbar').hidden=!auth; if(!auth){login();return;} $('userEmail').textContent=auth.email; const page=path();document.querySelectorAll('[data-page]').forEach(a=>a.classList.toggle('active',a.dataset.page===page)); if(page==='empresas')companiesPage();else if(page==='materiales')materialsPage();else homePage();}
$('logout').onclick=()=>{localStorage.removeItem(SESSION);location.hash='#/';render();};
window.addEventListener('hashchange',render);render();
