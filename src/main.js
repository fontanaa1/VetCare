import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

const $ = (s) => document.querySelector(s);
const authScreen = $('#auth-screen');
const appScreen = $('#app-screen');
const pageContent = $('#page-content');
const dialog = $('#record-dialog');
const form = $('#record-form');
let supabase;
let currentUser;
let currentPage = 'dashboard';
let authMode = 'login';
let cache = { tutors: [], pets: [], appointments: [] };
let editingId = null;
let toastTimer;

const labels = { dashboard: 'Visão geral', tutors: 'Tutores', pets: 'Pets', appointments: 'Agendamentos' };
const esc = (v='') => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateBR = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('pt-BR') : '—';
const dateTimeBR = (d,t) => d ? `${dateBR(d)}${t ? ` às ${String(t).slice(0,5)}` : ''}` : '—';
const initials = (name='V') => name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const refreshIcons = () => window.lucide?.createIcons({ attrs: { 'stroke-width': 1.8 } });

function notify(message, type='success') {
  const el = $('#toast'); el.textContent = message; el.className = `toast show ${type}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>el.className='toast', 3500);
}
function showAuthMessage(message, type='') {
  const el = $('#auth-message-box'); el.textContent = message; el.className = `notice ${type}`;
}
function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === 'signup';
  $('#auth-eyebrow').textContent = signup ? 'COMECE AGORA' : 'BEM-VINDA DE VOLTA';
  $('#auth-title').textContent = signup ? 'Crie sua conta' : 'Acesse sua conta';
  $('#auth-subtitle').textContent = signup ? 'Cadastre o acesso da sua clínica.' : 'Entre para gerenciar sua clínica.';
  $('#name-wrap').classList.toggle('hidden', !signup);
  $('#auth-name').required = signup;
  $('#auth-password').autocomplete = signup ? 'new-password' : 'current-password';
  $('#auth-submit').textContent = signup ? 'Criar minha conta' : 'Entrar na plataforma';
  $('#auth-switch-copy').textContent = signup ? 'Já possui uma conta?' : 'Ainda não tem uma conta?';
  $('#auth-switch').textContent = signup ? 'Fazer login' : 'Criar conta';
  showAuthMessage('');
}
$('#auth-switch').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'signup' : 'login'));

async function init() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || SUPABASE_URL.includes('COLE_') || SUPABASE_ANON_KEY.includes('COLE_')) {
    showAuthMessage('Configure a URL e a chave anon do Supabase no arquivo src/supabase-config.js para começar.', 'error');
    return;
  }
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: { session } } = await supabase.auth.getSession();
  if (session) await enterApp(session.user);
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user && authScreen.classList.contains('hidden')) return;
    if (!session) showAuth();
  });
}
function showAuth() {
  currentUser = null; appScreen.classList.add('hidden'); authScreen.classList.remove('hidden');
}
async function enterApp(user) {
  currentUser = user;
  authScreen.classList.add('hidden'); appScreen.classList.remove('hidden');
  const displayName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Usuário';
  $('#user-name').textContent = displayName;
  $('#user-email').textContent = user.email || '';
  $('#user-avatar').textContent = initials(displayName);
  await navigate('dashboard');
}
$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!supabase) return;
  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  $('#auth-submit').disabled = true;
  try {
    if (authMode === 'signup') {
      const full_name = $('#auth-name').value.trim();
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name } } });
      if (error) throw error;
      if (data.session) await enterApp(data.user);
      else showAuthMessage('Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.', 'success');
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await enterApp(data.user);
    }
  } catch (err) { showAuthMessage(friendlyError(err.message), 'error'); }
  finally { $('#auth-submit').disabled = false; }
});
$('#logout-btn').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) notify(error.message, 'error'); else { showAuth(); notify('Você saiu da sua conta.'); }
});
document.querySelectorAll('.nav-link').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.page)));

async function navigate(page) {
  currentPage = page;
  document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $('#page-title').textContent = labels[page];
  $('#breadcrumb').textContent = labels[page].toUpperCase();
  await loadData(page);
  renderPage();
}
async function loadData(page) {
  try {
    if (page === 'dashboard' || page === 'tutors' || page === 'pets' || page === 'appointments') {
      const [tutorsRes, petsRes, apptRes] = await Promise.all([
        supabase.rpc('list_tutors'),
        supabase.from('pets').select('id,name,species,breed,sex,birth_date,tutor_id,photo_path,created_at,tutors(name)').order('name'),
        supabase.from('appointments').select('id,title,appointment_date,appointment_time,status,notes,pet_id,tutor_id,pets(name,species),tutors(name)').order('appointment_date', { ascending: true })
      ]);
      if (tutorsRes.error) throw tutorsRes.error;
      if (petsRes.error) throw petsRes.error;
      if (apptRes.error) throw apptRes.error;
      const pets = petsRes.data || [];
      await Promise.all(pets.map(async pet => {
        if (pet.photo_path) {
          const { data } = await supabase.storage.from('pet-photos').createSignedUrl(pet.photo_path, 3600);
          pet.photo_url = data?.signedUrl || '';
        }
      }));
      cache = { tutors: tutorsRes.data || [], pets, appointments: apptRes.data || [] };
    }
  } catch (err) { notify(friendlyError(err.message), 'error'); }
}
function renderPage() {
  if (currentPage === 'dashboard') renderDashboard();
  if (currentPage === 'tutors') renderTutors();
  if (currentPage === 'pets') renderPets();
  if (currentPage === 'appointments') renderAppointments();
  refreshIcons();
}
function renderDashboard() {
  const upcoming = cache.appointments.filter(a => a.appointment_date >= new Date().toISOString().slice(0,10)).slice(0,5);
  const firstName = currentUser.user_metadata?.full_name?.split(' ')[0] || 'bem-vinda';
  pageContent.innerHTML = `
    <div class="welcome-row">
      <div><span class="eyebrow">RESUMO DA OPERAÇÃO</span><h2>Olá, ${esc(firstName)}.</h2><p class="muted">Acompanhe a rotina da sua clínica em um só lugar.</p></div>
      <button class="btn btn-primary" data-action="new-appointment"><i data-lucide="calendar-plus"></i> Novo agendamento</button>
    </div>
    <section class="dashboard-hero">
      <div class="dashboard-hero-copy">
        <span class="hero-kicker"><i data-lucide="heart-pulse"></i> CUIDADO EM CADA DETALHE</span>
        <h3>Uma gestão mais leve.<br><span>Um cuidado ainda melhor.</span></h3>
        <p>Organize tutores, acompanhe os pets e mantenha todos os atendimentos sob controle.</p>
        <button class="hero-link" data-page="pets">Conhecer pets cadastrados <i data-lucide="arrow-up-right"></i></button>
      </div>
      <div class="dashboard-hero-photo">
        <img src="https://i.pinimg.com/474x/b7/37/90/b73790bf5789bc123ed0be07567b685f.jpg" alt="Cachorro em um retrato delicado" loading="eager">
        <div class="photo-caption"><span class="photo-caption-icon"><i data-lucide="paw-print"></i></span><span><strong>Bem-estar animal</strong><small>Nosso propósito em primeiro lugar</small></span></div>
      </div>
    </section>
    <div class="section-overline">INDICADORES DA CLÍNICA</div>
    <div class="stats-grid">
      <article class="stat-card"><span class="stat-icon blue"><i data-lucide="users"></i></span><div class="stat-copy"><span class="stat-label">Tutores cadastrados</span><strong>${cache.tutors.length}</strong><small>Base de responsáveis</small></div><span class="stat-trend"><i data-lucide="user-round-check"></i></span></article>
      <article class="stat-card"><span class="stat-icon mint"><i data-lucide="paw-print"></i></span><div class="stat-copy"><span class="stat-label">Pets cadastrados</span><strong>${cache.pets.length}</strong><small>Animais vinculados</small></div><span class="stat-trend"><i data-lucide="heart"></i></span></article>
      <article class="stat-card"><span class="stat-icon lilac"><i data-lucide="calendar-days"></i></span><div class="stat-copy"><span class="stat-label">Agendamentos</span><strong>${cache.appointments.length}</strong><small>Registros no sistema</small></div><span class="stat-trend"><i data-lucide="calendar-check"></i></span></article>
    </div>
    <section class="content-card agenda-card">
      <div class="section-heading"><div><span class="eyebrow">AGENDA</span><h3>Próximos atendimentos</h3><p class="section-description">Visualize os compromissos que estão por vir.</p></div>
      <button class="text-button" data-page="appointments">Ver agenda completa <i data-lucide="arrow-right"></i></button></div>
      ${upcoming.length ? appointmentTable(upcoming, false) : emptyState('calendar-days','Nenhum atendimento futuro','Cadastre um agendamento para começar a organizar a agenda.')}
    </section>
    <div class="tip-card"><span class="tip-icon"><i data-lucide="lightbulb"></i></span><div><strong>Uma rotina organizada começa aqui</strong><p>Cadastre os tutores primeiro. Depois, associe cada pet ao seu responsável e organize os atendimentos.</p></div><span class="tip-decoration"><i data-lucide="arrow-up-right"></i></span></div>`;
}
function renderTutors() {
  pageContent.innerHTML = `<div class="toolbar"><div><p class="muted">Cadastre, pesquise e mantenha os dados dos responsáveis atualizados.</p></div><button class="btn btn-primary" data-action="new-tutor"><i data-lucide="plus"></i> Novo tutor</button></div>
    <section class="content-card"><div class="list-toolbar"><div class="search-wrap"><i data-lucide="search"></i> <input id="search-input" placeholder="Buscar por nome, CPF ou e-mail..." /></div><span class="result-count">${cache.tutors.length} registro(s)</span></div><div id="filtered-list">${tutorList(cache.tutors)}</div></section>`;
  $('#search-input').addEventListener('input', e => {
    const q = e.target.value.toLowerCase();
    const filtered = cache.tutors.filter(t => [t.name,t.cpf,t.email,t.phone].some(v => String(v||'').toLowerCase().includes(q)));
    $('#filtered-list').innerHTML = tutorList(filtered); refreshIcons();
  });
}
function tutorList(list) {
  if (!list.length) return emptyState('users','Nenhum tutor encontrado','Cadastre o primeiro tutor ou ajuste sua pesquisa.');
  return `<div class="table-scroll"><table><thead><tr><th>Nome</th><th>CPF</th><th>Contato</th><th>E-mail</th><th class="align-right">Ações</th></tr></thead><tbody>${list.map(t=>`<tr><td><strong>${esc(t.name)}</strong></td><td>${esc(maskCPF(t.cpf))}</td><td>${esc(t.phone||'—')}</td><td>${esc(t.email||'—')}</td><td class="align-right"><button class="mini-btn" data-action="edit-tutor" data-id="${t.id}"><i data-lucide="pencil"></i> Editar</button><button class="mini-btn danger" data-action="delete-tutor" data-id="${t.id}"><i data-lucide="trash-2"></i> Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
}
function renderPetsLegacy() {
  pageContent.innerHTML = `<div class="toolbar"><p class="muted">Cada pet deve estar associado a um tutor cadastrado.</p><button class="btn btn-primary" data-action="new-pet"><i data-lucide="plus"></i> Novo pet</button></div><section class="content-card"><div class="list-toolbar"><div class="search-wrap"><i data-lucide="search"></i> <input id="search-input" placeholder="Buscar pet, espécie ou tutor..." /></div><span class="result-count">${cache.pets.length} registro(s)</span></div><div id="filtered-list">${petList(cache.pets)}</div></section>`;
  $('#search-input').addEventListener('input', e=>{const q=e.target.value.toLowerCase();$('#filtered-list').innerHTML=petList(cache.pets.filter(p=>[p.name,p.species,p.breed,p.tutors?.name].some(v=>String(v||'').toLowerCase().includes(q)))); refreshIcons();});
}
function petList(list) {
  if (!list.length) return emptyState('paw-print','Nenhum pet cadastrado','Cadastre um tutor e depois adicione o pet.');
  return `<div class="table-scroll"><table><thead><tr><th>Pet</th><th>Espécie / raça</th><th>Tutor responsável</th><th>Sexo</th><th class="align-right">Ações</th></tr></thead><tbody>${list.map(p=>`<tr><td><strong class="pet-name"><i data-lucide="paw-print"></i>${esc(p.name)}</strong></td><td>${esc(p.species)}${p.breed?` / ${esc(p.breed)}`:''}</td><td>${esc(p.tutors?.name||'—')}</td><td>${esc(p.sex||'—')}</td><td class="align-right"><button class="mini-btn" data-action="edit-pet" data-id="${p.id}"><i data-lucide="pencil"></i> Editar</button><button class="mini-btn danger" data-action="delete-pet" data-id="${p.id}"><i data-lucide="trash-2"></i> Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
}
function renderAppointmentsLegacy() {
  pageContent.innerHTML = `<div class="toolbar"><p class="muted">A agenda é organizada por data de atendimento.</p><button class="btn btn-primary" data-action="new-appointment"><i data-lucide="plus"></i> Novo agendamento</button></div><section class="content-card"><div class="list-toolbar"><div class="search-wrap"><i data-lucide="search"></i> <input id="search-input" placeholder="Buscar por pet, tutor ou atendimento..." /></div><span class="result-count">${cache.appointments.length} registro(s)</span></div><div id="filtered-list">${appointmentTable(cache.appointments, true)}</div></section>`;
  $('#search-input').addEventListener('input', e=>{const q=e.target.value.toLowerCase();$('#filtered-list').innerHTML=appointmentTable(cache.appointments.filter(a=>[a.title,a.pets?.name,a.tutors?.name,a.status].some(v=>String(v||'').toLowerCase().includes(q))),true); refreshIcons();});
}
function appointmentTable(list, actions=true) {
  if (!list.length) return emptyState('calendar-days','Nenhum agendamento encontrado','Adicione um atendimento para visualizar a agenda.');
  return `<div class="table-scroll"><table><thead><tr><th>Data e horário</th><th>Atendimento</th><th>Pet</th><th>Tutor</th><th>Status</th>${actions?'<th class="align-right">Ações</th>':''}</tr></thead><tbody>${list.map(a=>`<tr><td><strong>${dateTimeBR(a.appointment_date,a.appointment_time)}</strong></td><td>${esc(a.title)}</td><td>${esc(a.pets?.name||'—')}</td><td>${esc(a.tutors?.name||'—')}</td><td><span class="status ${a.status==='Concluído'?'done':a.status==='Cancelado'?'cancelled':'scheduled'}">${esc(a.status)}</span></td>${actions?`<td class="align-right"><button class="mini-btn" data-action="edit-appointment" data-id="${a.id}"><i data-lucide="pencil"></i> Editar</button><button class="mini-btn danger" data-action="delete-appointment" data-id="${a.id}"><i data-lucide="trash-2"></i> Excluir</button></td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
function emptyState(icon,title,desc) { return `<div class="empty-state"><span class="empty-icon"><i data-lucide="${icon}"></i></span><strong>${title}</strong><p>${desc}</p></div>`; }
function maskCPF(v='') { const n=String(v).replace(/\D/g,''); return n.length===11?n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):v||'—'; }

function field(name,label,type='text',value='',required=true,extra='') {
  const val = value ?? '';
  if (type === 'select') return `<label class="field">${label}<select name="${name}" ${required?'required':''}>${extra}</select></label>`;
  if (type === 'textarea') return `<label class="field field-full">${label}<textarea name="${name}" rows="3" ${required?'required':''}>${esc(val)}</textarea></label>`;
  return `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(val)}" ${required?'required':''} ${type==='date'?'':''} ${name==='cpf'?'maxlength="14" inputmode="numeric"':''} /></label>`;
}
function __vetcareOriginalOpenDialog(kind, record=null) {
  editingId = record?.id || null;
  const edit = Boolean(record);
  const titles = { tutor:'tutor', pet:'pet', appointment:'agendamento' };
  $('#dialog-eyebrow').textContent = edit ? 'EDIÇÃO DE REGISTRO' : 'NOVO CADASTRO';
  $('#dialog-title').textContent = `${edit?'Editar':'Novo'} ${titles[kind]}`;
  let html = '';
  if (kind==='tutor') html = field('name','Nome completo','text',record?.name)+field('cpf','CPF','text',record?.cpf)+field('phone','Telefone','tel',record?.phone,false)+field('email','E-mail','email',record?.email,false);
  if (kind==='pet') {
    const options = cache.tutors.map(t=>`<option value="${t.id}" ${record?.tutor_id===t.id?'selected':''}>${esc(t.name)}</option>`).join('');
    html = field('name','Nome do pet','text',record?.name)+field('species','Espécie','select',record?.species,true,`<option value="">Selecione</option>${['Cão','Gato','Ave','Roedor','Réptil','Outro'].map(x=>`<option ${record?.species===x?'selected':''}>${x}</option>`).join('')}`)+field('breed','Raça','text',record?.breed,false)+field('sex','Sexo','select',record?.sex,false,`<option value="">Não informado</option><option ${record?.sex==='Macho'?'selected':''}>Macho</option><option ${record?.sex==='Fêmea'?'selected':''}>Fêmea</option>`)+field('birth_date','Data de nascimento','date',record?.birth_date,false)+`<label class="field field-full">Foto do pet (máximo 5 MB)<input name="pet_photo" type="file" accept="image/*" /><small class="muted">${record?.photo_path?'Uma foto já está cadastrada. Envie outra para substituí-la.':'Adicione uma foto para personalizar a ficha.'}</small></label>`+field('tutor_id','Tutor responsável','select',record?.tutor_id,true,`<option value="">Selecione um tutor</option>${options}`);
  }
  if (kind==='appointment') {
    const petOptions = cache.pets.map(p=>`<option value="${p.id}" data-tutor="${p.tutor_id}" ${record?.pet_id===p.id?'selected':''}>${esc(p.name)} — ${esc(p.tutors?.name||'')}</option>`).join('');
    html = field('title','Tipo de atendimento','text',record?.title||'Consulta')+field('pet_id','Pet','select',record?.pet_id,true,`<option value="">Selecione um pet</option>${petOptions}`)+field('appointment_date','Data','date',record?.appointment_date)+field('appointment_time','Horário','time',record?.appointment_time||'09:00')+field('status','Status','select',record?.status||'Agendado',true,`<option ${record?.status==='Agendado'||!record?'selected':''}>Agendado</option><option ${record?.status==='Concluído'?'selected':''}>Concluído</option><option ${record?.status==='Cancelado'?'selected':''}>Cancelado</option>`)+field('notes','Observações','textarea',record?.notes,false);
  }
  $('#dialog-fields').innerHTML = html;
  $('#dialog-save').textContent = edit ? 'Salvar alterações' : 'Salvar registro';
  dialog.dataset.kind = kind;
  dialog.showModal(); refreshIcons();
}
function closeDialog(){dialog.close();editingId=null;}
$('#dialog-close').addEventListener('click',closeDialog);
$('#dialog-cancel').addEventListener('click',closeDialog);
form.addEventListener('submit', async e=>{
  e.preventDefault();
  const kind=dialog.dataset.kind; const values=Object.fromEntries(new FormData(form).entries());
  const button=$('#dialog-save'); button.disabled=true;
  try {
    if(kind==='tutor') {
      const cpf=values.cpf.replace(/\D/g,'');
      if(cpf.length!==11) throw new Error('Informe um CPF com 11 números.');
      const {error}=await supabase.rpc(editingId?'update_tutor':'create_tutor', editingId?{p_id:editingId,p_name:values.name,p_cpf:cpf,p_phone:values.phone||null,p_email:values.email||null}:{p_name:values.name,p_cpf:cpf,p_phone:values.phone||null,p_email:values.email||null});
      if(error) throw error;
    }
    if(kind==='pet') {
      const payload={name:values.name,species:values.species,breed:values.breed||null,sex:values.sex||null,birth_date:values.birth_date||null,tutor_id:values.tutor_id,user_id:currentUser.id};
      let petId=editingId;
      if (!petId) {
        const created=await supabase.from('pets').insert(payload).select('id').single();
        if(created.error) throw created.error; petId=created.data.id;
      } else {
        const updated=await supabase.from('pets').update(payload).eq('id',petId);
        if(updated.error) throw updated.error;
      }
      const photo=values.pet_photo;
      if(photo && photo.size) {
        if(photo.size>5*1024*1024) throw new Error('A foto deve ter no máximo 5 MB.');
        if(!photo.type.startsWith('image/')) throw new Error('Selecione um arquivo de imagem válido.');
        const path=`${currentUser.id}/${petId}/${Date.now()}-${photo.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
        const uploaded=await supabase.storage.from('pet-photos').upload(path,photo,{upsert:true,contentType:photo.type});
        if(uploaded.error) throw uploaded.error;
        const saved=await supabase.from('pets').update({photo_path:path}).eq('id',petId);
        if(saved.error) throw saved.error;
      }
    }
    if(kind==='vaccine') {
      const result=await supabase.from('pet_vaccinations').insert({user_id:currentUser.id,pet_id:values.pet_id,name:values.name,dose_date:values.dose_date,next_dose_date:values.next_dose_date||null,notes:values.notes||null});
      if(result.error) throw result.error;
    }
    if(kind==='weight') {
      const result=await supabase.from('pet_weights').insert({user_id:currentUser.id,pet_id:values.pet_id,weight_kg:Number(values.weight_kg),measured_at:values.measured_at,notes:values.notes||null});
      if(result.error) throw result.error;
    }
    if(kind==='appointment') {
      const pet=cache.pets.find(p=>p.id===values.pet_id); if(!pet) throw new Error('Selecione um pet válido.');
      const payload={title:values.title,pet_id:values.pet_id,tutor_id:pet.tutor_id,appointment_date:values.appointment_date,appointment_time:values.appointment_time,status:values.status,notes:values.notes||null,user_id:currentUser.id};
      const result=editingId?await supabase.from('appointments').update(payload).eq('id',editingId):await supabase.from('appointments').insert(payload);
      if(result.error) throw result.error;
    }
    const savedKind=kind; const profilePetId=currentPetProfile?.id; closeDialog(); notify(editingId?'Registro atualizado com sucesso.':'Registro cadastrado com sucesso.'); await loadData(currentPage); if((savedKind==='vaccine'||savedKind==='weight')&&profilePetId){await showPetProfile(profilePetId);}else{renderPage();}
  } catch(err) { notify(friendlyError(err.message),'error'); }
  finally {button.disabled=false;}
});

document.addEventListener('click', async e=>{
  const pageBtn=e.target.closest('[data-page]'); if(pageBtn && !pageBtn.classList.contains('nav-link')) {navigate(pageBtn.dataset.page);return;}
  const btn=e.target.closest('[data-action]'); if(!btn)return;
  const action=btn.dataset.action, id=btn.dataset.id;
  if(action==='new-tutor') openDialog('tutor');
  if(action==='new-pet') {if(!cache.tutors.length)return notify('Cadastre um tutor antes de cadastrar pets.','error');openDialog('pet');}
  if(action==='new-appointment') {if(!cache.pets.length)return notify('Cadastre um pet antes de criar agendamentos.','error');openDialog('appointment');}
  if(action==='edit-tutor') {const {data,error}=await supabase.rpc('list_tutors');if(error)return notify(error.message,'error');openDialog('tutor',data.find(x=>x.id===id));}
  if(action==='edit-pet') openDialog('pet',cache.pets.find(x=>x.id===id));
  if(action==='edit-appointment') openDialog('appointment',cache.appointments.find(x=>x.id===id));
  const deletes={ 'delete-tutor':['tutors','tutor'], 'delete-pet':['pets','pet'], 'delete-appointment':['appointments','agendamento'] };
  if(deletes[action]) {
    const [table,label]=deletes[action];
    if(!confirm(`Deseja realmente excluir este ${label}?`))return;
    const {error}=await supabase.from(table).delete().eq('id',id);
    if(error) notify(friendlyError(error.message),'error'); else {notify('Registro excluído.');await loadData(currentPage);renderPage();}
  }
});

function friendlyError(message='') {
  if(message.includes('CPF_KEY_NOT_CONFIGURED')) return 'A chave de criptografia do CPF ainda não foi configurada. Siga a etapa de segurança no README e execute o SQL.';
  if(message.toLowerCase().includes('foreign key')) return 'Não é possível excluir este tutor porque existem pets vinculados a ele. Exclua ou reassocie os pets primeiro.';
  if(message.toLowerCase().includes('duplicate key')) return 'Já existe um registro com esses dados.';
  if(message.toLowerCase().includes('invalid login')) return 'E-mail ou senha inválidos.';
  if(message.toLowerCase().includes('row-level security')) return 'Acesso não autorizado. Entre novamente e confira as políticas RLS do banco.';
  return message;
}
refreshIcons();
init();

// ===== Recursos avançados VetCare =====
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let activeAppointmentStatus = 'Todos';
let currentPetProfile = null;

function petAge(birth) {
  if (!birth) return 'Idade não informada';
  const d=new Date(`${birth}T00:00:00`), now=new Date();
  let years=now.getFullYear()-d.getFullYear(), months=now.getMonth()-d.getMonth();
  if(now.getDate()<d.getDate()) months--;
  if(months<0){years--;months+=12;}
  if(years>0) return `${years} ${years===1?'ano':'anos'}${months>0?` e ${months} ${months===1?'mês':'meses'}`:''}`;
  return `${Math.max(0,months)} ${months===1?'mês':'meses'}`;
}
function renderPets() {
  pageContent.innerHTML = `<div class="toolbar"><p class="muted">Conheça os pacientes da clínica e acesse a ficha completa de cada animal.</p><button class="btn btn-primary" data-action="new-pet"><i data-lucide="plus"></i> Novo pet</button></div>
  <div class="pet-card-grid">${cache.pets.map(p=>`<article class="pet-card">
    <div class="pet-card-photo">${p.photo_url?`<img src="${esc(p.photo_url)}" alt="Foto de ${esc(p.name)}">`:`<span><i data-lucide="paw-print"></i></span>`}</div>
    <div class="pet-card-body"><div class="pet-card-title"><div><h3>${esc(p.name)}</h3><p>${esc(p.species)}${p.breed?` · ${esc(p.breed)}`:''}</p></div><span class="pet-pill">${esc(p.sex||'Pet')}</span></div>
    <div class="pet-card-meta"><span><i data-lucide="cake"></i>${esc(petAge(p.birth_date))}</span><span><i data-lucide="user-round"></i>${esc(p.tutors?.name||'Tutor')}</span></div>
    <div class="pet-card-actions"><button class="btn btn-primary" data-action="pet-profile" data-id="${p.id}"><i data-lucide="file-text"></i> Ficha</button><button class="mini-btn" data-action="edit-pet" data-id="${p.id}" aria-label="Editar"><i data-lucide="pencil"></i></button></div></div></article>`).join('')||emptyState('paw-print','Nenhum pet cadastrado','Cadastre um tutor e depois adicione o primeiro pet.')}</div>`;
  refreshIcons();
}
function renderAppointments() {
  const statuses=['Todos','Agendado','Concluído','Cancelado'];
  const counts=Object.fromEntries(statuses.map(s=>[s,s==='Todos'?cache.appointments.length:cache.appointments.filter(a=>a.status===s).length]));
  pageContent.innerHTML=`<div class="toolbar"><p class="muted">Gerencie consultas e acompanhe os compromissos da clínica.</p><button class="btn btn-primary" data-action="new-appointment"><i data-lucide="plus"></i> Novo agendamento</button></div>
  <section class="content-card"><div class="appointment-tools"><div class="status-filters">${statuses.map(s=>`<button class="filter-chip ${activeAppointmentStatus===s?'active':''}" data-status-filter="${s}">${s} <b>${counts[s]}</b></button>`).join('')}</div><div class="view-switch"><button class="filter-chip ${window.vetcareView!=='calendar'?'active':''}" data-view="list">Lista</button><button class="filter-chip ${window.vetcareView==='calendar'?'active':''}" data-view="calendar">Calendário</button></div></div>
  <div id="appointment-view">${window.vetcareView==='calendar'?calendarMarkup():appointmentTable(filteredAppointments(),true)}</div></section>`;
  refreshIcons();
}
function filteredAppointments() {
 return cache.appointments.filter(a=>(activeAppointmentStatus==='Todos'||a.status===activeAppointmentStatus));
}
function calendarMarkup() {
 const year=calendarMonth.getFullYear(), month=calendarMonth.getMonth();
 const first=new Date(year,month,1), start=new Date(year,month,1-first.getDay());
 const days=Array.from({length:42},(_,i)=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+i));
 const monthName=calendarMonth.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
 return `<div class="calendar-head"><button class="mini-btn" data-month="-1"><i data-lucide="chevron-left"></i></button><strong>${monthName}</strong><button class="mini-btn" data-month="1"><i data-lucide="chevron-right"></i></button></div>
 <div class="calendar-grid">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=>`<div class="calendar-weekday">${d}</div>`).join('')}
 ${days.map(d=>{const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');const appts=filteredAppointments().filter(a=>a.appointment_date===key);return `<div class="calendar-day ${d.getMonth()!==month?'outside':''}"><span>${d.getDate()}</span>${appts.map(a=>`<div class="calendar-event ${a.status==='Concluído'?'done':a.status==='Cancelado'?'cancelled':'scheduled'}" title="${esc(a.title)}">${esc(a.appointment_time?.slice(0,5)||'')} ${esc(a.pets?.name||a.title)}</div>`).join('')}</div>`}).join('')}</div>`;
}
async function showPetProfile(id) {
 const pet=cache.pets.find(p=>p.id===id); if(!pet)return;
 currentPetProfile=pet;
 const [v,w,h]=await Promise.all([
  supabase.from('pet_vaccinations').select('*').eq('pet_id',id).order('dose_date',{ascending:false}),
  supabase.from('pet_weights').select('*').eq('pet_id',id).order('measured_at',{ascending:true}),
  supabase.from('appointments').select('*').eq('pet_id',id).order('appointment_date',{ascending:false})
 ]);
 for(const r of [v,w,h])if(r.error){notify(friendlyError(r.error.message),'error');return;}
 const max=Math.max(1,...(w.data||[]).map(x=>Number(x.weight_kg)));
 const points=(w.data||[]).map((x,i)=>({x:35+i*55,y:115-(Number(x.weight_kg)/max)*85,record:x}));
 const poly=points.map(p=>`${p.x},${p.y}`).join(' ');
 const today=new Date().toISOString().slice(0,10);
 pageContent.innerHTML=`<div class="profile-back"><button class="text-button" data-page="pets"><i data-lucide="arrow-left"></i> Voltar aos pets</button><button class="btn btn-primary" data-page="appointments"><i data-lucide="calendar"></i> Agenda</button></div>
 <section class="pet-profile-hero"><div class="profile-photo">${pet.photo_url?`<img src="${esc(pet.photo_url)}" alt="${esc(pet.name)}">`:`<i data-lucide="paw-print"></i>`}</div><div class="profile-info"><span class="eyebrow">FICHA DO PACIENTE</span><h2>${esc(pet.name)}</h2><p>${esc(pet.species)}${pet.breed?` · ${esc(pet.breed)}`:''} · ${esc(petAge(pet.birth_date))}</p><div class="profile-tags"><span><i data-lucide="user"></i>${esc(pet.tutors?.name||'Tutor não informado')}</span><span><i data-lucide="calendar"></i>${esc(pet.birth_date?dateBR(pet.birth_date):'Nascimento não informado')}</span></div><button class="mini-btn" data-action="edit-pet" data-id="${pet.id}"><i data-lucide="pencil"></i> Editar cadastro</button></div></section>
 <div class="profile-grid"><section class="content-card"><div class="section-heading"><div><span class="eyebrow">PREVENÇÃO</span><h3>Vacinas</h3></div><button class="btn btn-primary" data-action="new-vaccine" data-id="${id}"><i data-lucide="plus"></i> Registrar</button></div>
 ${(v.data||[]).length?(v.data||[]).map(x=>`<div class="record-row"><span class="record-icon"><i data-lucide="syringe"></i></span><div><strong>${esc(x.name)}</strong><small>Aplicada em ${dateBR(x.dose_date)}${x.next_dose_date?` · Próxima dose: ${dateBR(x.next_dose_date)}`:''}</small></div>${x.next_dose_date&&x.next_dose_date<today?'<span class="status cancelled">Atrasada</span>':'<span class="status done">Em dia</span>'}</div>`).join(''):emptyState('syringe','Nenhuma vacina registrada','Adicione o histórico de vacinação.')}</section>
 <section class="content-card"><div class="section-heading"><div><span class="eyebrow">ACOMPANHAMENTO</span><h3>Peso e crescimento</h3></div><button class="btn btn-primary" data-action="new-weight" data-id="${id}"><i data-lucide="plus"></i> Pesagem</button></div>
 ${(w.data||[]).length?`<div class="weight-chart"><svg viewBox="0 0 360 140" role="img" aria-label="Gráfico de evolução do peso"><line x1="25" y1="115" x2="340" y2="115" stroke="#dce7e5"/>${points.length>1?`<polyline points="${poly}" fill="none" stroke="#167d73" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:''}${points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#167d73"><title>${p.record.weight_kg} kg</title></circle>`).join('')}</svg><div class="weight-labels">${(w.data||[]).map(x=>`<span>${dateBR(x.measured_at)}<b>${x.weight_kg} kg</b></span>`).join('')}</div></div>`:emptyState('chart-line','Sem pesagens','Registre o peso para acompanhar a evolução.')}</section></div>
 <section class="content-card history-card"><div class="section-heading"><div><span class="eyebrow">HISTÓRICO</span><h3>Consultas e atendimentos</h3></div></div>${(h.data||[]).length?appointmentTable((h.data||[]).map(a=>({...a,pets:{name:pet.name},tutors:{name:pet.tutors?.name}})),false):emptyState('calendar-days','Nenhuma consulta registrada','Os agendamentos deste pet aparecerão aqui.')}</section>`;
 refreshIcons();
}
function openDialog(kind,record=null) {
 if(kind==='vaccine'||kind==='weight') {
  editingId=null; $('#dialog-eyebrow').textContent='FICHA DO PACIENTE';$('#dialog-title').textContent=kind==='vaccine'?'Registrar vacina':'Registrar pesagem';
  const petId=record?.pet_id||currentPetProfile?.id;
  $('#dialog-fields').innerHTML=kind==='vaccine'
   ? field('pet_id','Pet','select',petId,true,`<option value="${petId}">${esc(currentPetProfile?.name||'Pet selecionado')}</option>`)+field('name','Nome da vacina','text')+field('dose_date','Data da aplicação','date',new Date().toISOString().slice(0,10))+field('next_dose_date','Data da próxima dose','date','',false)+field('notes','Observações','textarea','',false)
   : field('pet_id','Pet','select',petId,true,`<option value="${petId}">${esc(currentPetProfile?.name||'Pet selecionado')}</option>`)+field('weight_kg','Peso (kg)','number','',true,'')+field('measured_at','Data da pesagem','date',new Date().toISOString().slice(0,10))+field('notes','Observações','textarea','',false);
  $('#dialog-save').textContent='Salvar';dialog.dataset.kind=kind;dialog.showModal();refreshIcons();return;
 }
 const originalOpenDialog = window.__vetcareOriginalOpenDialog;
 return __vetcareOriginalOpenDialog(kind,record);
}

document.addEventListener('click',e=>{
 const profile=e.target.closest('[data-action="pet-profile"]');if(profile){showPetProfile(profile.dataset.id);return;}
 const status=e.target.closest('[data-status-filter]');if(status){activeAppointmentStatus=status.dataset.statusFilter;renderAppointments();return;}
 const view=e.target.closest('[data-view]');if(view){window.vetcareView=view.dataset.view;renderAppointments();return;}
 const month=e.target.closest('[data-month]');if(month){calendarMonth.setMonth(calendarMonth.getMonth()+Number(month.dataset.month));renderAppointments();return;}
 const vaccine=e.target.closest('[data-action="new-vaccine"]');if(vaccine){currentPetProfile=cache.pets.find(p=>p.id===vaccine.dataset.id);openDialog('vaccine');return;}
 const weight=e.target.closest('[data-action="new-weight"]');if(weight){currentPetProfile=cache.pets.find(p=>p.id===weight.dataset.id);openDialog('weight');return;}
});
