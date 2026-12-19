const $ = id => document.getElementById(id);
const money = value => `₹${Number(value).toLocaleString('en-IN')}`;
const safe = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const dateInBhilai = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format();
const slotTimes = ['9:00 AM – 11:00 AM','11:00 AM – 1:00 PM','1:00 PM – 3:00 PM','3:00 PM – 5:00 PM','5:00 PM – 7:00 PM'];
const merchant = '7999733813@ybl';
const catalog = {
 Bike:[
  {name:'Normal Wash',price:50,includes:['Exterior rinse','Hand dry']},
  {name:'Foam Wash',price:100,includes:['Foam wash','Exterior rinse','Hand dry']},
  {name:'Sport Bike Wash',price:70,includes:['Sport bike exterior wash','Hand dry']},
  {name:'Chain Cleaning',price:50,includes:['Bike chain cleaning']},
  {name:'Bike Wash & Chain Cleaning with Polish',price:150,includes:['Bike wash','Chain cleaning','Polish']}
 ],
 Car:[
  {name:'Car Exterior — Foam Wash',price:200,includes:['Exterior foam wash','Exterior rinse','Hand dry']},
  {name:'Car Exterior and Interior',price:300,includes:['Exterior foam wash','Interior vacuum','Cabin cleaning']},
  {name:'Complete Wash with Polish',price:400,includes:['Exterior foam wash','Interior vacuum','Tyre polish'],note:'Ask the studio about ceramic wax.'}
 ],
 Monthly:[{name:'Royal Monthly Care Package',price:1500,includes:['Monthly wash and maintenance'],note:'Contact the studio for plan inclusions.'}]
};
let vehicle = 'Bike';
let offer = {phone:'',state:'idle'};
let offerRequest = 0;
let slots = {date:'',state:'idle',booked:new Set()};
let slotRequest = 0;
let saving = false;
let toastTimer;
let receipt;
const selected = () => (catalog[vehicle] || catalog.Car).find(service => service.name === $('service').value);
const phone = () => $('phone').value.replace(/\D/g,'');
const activeSlot = () => $('slots').querySelector('input:checked')?.value;

async function insertWithReference(table,body,prefix) {
 let error;
 for (let attempt=0;attempt<3;attempt++) {
  body.id = `${prefix}-${1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000}`;
  ({error} = await db.from(table).insert([body]));
  if (error?.code !== '23505' || !error.message?.includes(`${table}_pkey`)) break;
 }
 return error;
}

function toast(message) {
 clearTimeout(toastTimer);
 $('toast').textContent = message;
 $('toast').hidden = false;
 toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4400);
}

function selectVehicle(nextVehicle) {
 vehicle = nextVehicle;
 $('vehicle').value = vehicle;
 document.querySelectorAll('#vehicleCards button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.vehicle === vehicle)));
 $('monthly').setAttribute('aria-pressed', String(vehicle === 'Monthly'));
 const list = catalog[vehicle] || catalog.Car;
 $('service').replaceChildren(...list.map(service => new Option(service.name,service.name)));
 $('serviceCards').innerHTML = list.map((service,index) => `<article class="service-card"><h3>${safe(service.name)}</h3><ul>${service.includes.map(item => `<li>${safe(item)}</li>`).join('')}</ul>${service.note ? `<p>${safe(service.note)}</p>` : ''}<div class="service-footer"><strong>${money(service.price)}</strong><button class="text-link" type="button" data-service="${index}">Choose service <svg aria-hidden="true"><use href="#i-arrow"/></svg></button></div></article>`).join('');
 updateSummary();
}

function estimate() {
 const service = selected();
 const discount = offer.phone === phone() && offer.state === 'eligible' ? Math.round(service.price * .1) : 0;
 return {service,discount,total:service.price - discount};
}

function updateSummary() {
 const {service,discount,total} = estimate();
 const online = $('payment').value === 'Online';
 const ready = slots.state === 'ready' && slots.date === $('date').value && activeSlot() && !slots.booked.has(activeSlot());
 const settledOffer = offer.phone === phone() && ['eligible','used','error'].includes(offer.state);
 $('sumService').textContent = service.name;
 $('sumPrice').textContent = money(service.price);
 $('sumPay').textContent = online ? 'Online UPI' : 'Cash';
 $('sumDiscount').textContent = discount ? `−${money(discount)}` : '—';
 $('sumTotal').textContent = money(total);
 $('upiBox').hidden = !(online && ready && settledOffer);
 $('utr').required = !$('upiBox').hidden;
 $('utr').disabled = $('upiBox').hidden;
 $('submitBtn').disabled = saving || !ready || (online && !settledOffer);
 if (!$('upiBox').hidden) {
  $('upiAmount').textContent = money(total);
  const uri = `upi://pay?${new URLSearchParams({pa:merchant,pn:'Shaillu',am:total.toFixed(2),cu:'INR',tn:'Royal Car Wash'})}`;
  if ($('upiAppLink').getAttribute('href') !== uri) {
   $('upiAppLink').href = uri;
   $('upiQrImg').src = './assets/upi-qr.png';
   $('utr').value = '';
  }
 }
 if (!saving) $('bookingMessage').textContent = online && !$('upiBox').hidden ? 'Enter the UTR after paying. If your slot becomes unavailable after you pay, contact the studio with that reference before paying again.' : online ? 'Choose an available slot and enter your mobile number to see the correct UPI amount.' : '';
}

async function checkOffer(number) {
 const request = ++offerRequest;
 const set = (state,message) => {
  offer = {phone:number,state};
  $('offerStatus').textContent = message;
  updateSummary();
 };
 if (number.length !== 10) { set('idle','Automatically applied to eligible mobile numbers.'); return; }
 set('loading','Checking first-booking eligibility…');
 try {
  if (!db) throw new Error();
  const {data,error} = await db.from('bookings').select('id').eq('phone',number).or('status.is.null,status.neq.Cancelled').limit(1);
  if (error) throw error;
  if (request !== offerRequest) return;
  if (data.length) set('used','The welcome offer applies to your first booking only.');
  else set('eligible','Welcome offer applied: 10% off this booking.');
 } catch {
  if (request === offerRequest) set('error','Welcome discount unavailable right now. You can still proceed with booking.');
 }
}

function renderSlots(preference) {
 const container = $('slots');
 container.replaceChildren();
 $('refreshSlots').hidden = !slots.date || slots.state === 'loading';
 if (slots.state === 'ready') {
  const now = Date.now();
  slotTimes.forEach((time,index) => {
   const booked = slots.booked.has(time);
   const start = new Date(`${slots.date}T${String(9 + index * 2).padStart(2,'0')}:00:00+05:30`).getTime();
   const elapsed = start <= now;
   const label = document.createElement('label');
   label.className = 'slot';
   const input = document.createElement('input');
   input.type = 'radio';
   input.name = 'time';
   input.value = time;
   input.disabled = booked || elapsed;
   input.checked = !input.disabled && preference === time;
   const name = document.createElement('span');
   name.textContent = time;
   const badge = document.createElement('small');
   badge.textContent = booked ? 'Booked' : elapsed ? 'Closed' : 'Available';
   label.append(input,name,badge);
   container.append(label);
  });
 }
 const hasOpen = Boolean(container.querySelector('input:not(:disabled)'));
 $('slotMessage').textContent = {idle:'Choose a date to see available slots.',loading:'Checking live availability…',error:'Availability is temporarily unavailable. Try refreshing or call the studio.',ready:hasOpen ? 'Choose an available time below the date.' : 'No open slots. Try another date.'}[slots.state];
 updateSummary();
}

async function readSlots(date) {
 if (!db) throw new Error();
 const result = await db.rpc('royal_booked_slots',{slot_date:date});
 if (!result.error) return result.data;
 if (!['PGRST202','42883'].includes(result.error.code)) throw result.error;
 const {data,error} = await db.from('bookings').select('time').eq('date',date).or('status.is.null,status.neq.Cancelled').in('time',slotTimes);
 if (error) throw error;
 return data;
}

async function refreshSlots({background = false} = {}) {
 const date = $('date').value;
 const request = ++slotRequest;
 const preference = slots.date === date ? activeSlot() : null;
 if (!date || date < dateInBhilai()) {
  slots = {date:'',state:'idle',booked:new Set()};
  renderSlots();
  return;
 }
 if (!background || date !== slots.date || slots.state !== 'ready') {
  slots = {date,state:'loading',booked:new Set()};
  renderSlots();
 }
 try {
  const data = await readSlots(date);
  if (request !== slotRequest) return;
  const picked = activeSlot() || preference;
  slots = {date,state:'ready',booked:new Set(data.map(row => row.time))};
  const focused = document.activeElement?.name === 'time' ? document.activeElement.value : null;
  renderSlots(picked);
  if (focused) [...$('slots').querySelectorAll('input:not(:disabled)')].find(input => input.value === focused)?.focus({preventScroll:true});
  if (picked && slots.booked.has(picked)) $('bookingMessage').textContent = 'That slot was just booked. Choose another slot; if you already paid, contact the studio with your UTR.';
 } catch {
  if (request !== slotRequest) return;
  slots = {date,state:'error',booked:new Set()};
  renderSlots();
 }
}

function submitState(busy) {
 saving = busy;
 $('submitBtn').firstChild.textContent = busy ? 'Saving booking… ' : 'Request booking ';
 updateSummary();
}

function showReceipt(booking) {
 const payment = booking.method === 'Online' ? 'UPI · verification pending' : 'Cash at studio / delivery';
 const rows = [['Booking reference',booking.id],['Customer',booking.name],['Vehicle',booking.vehicle === 'Bike' ? 'Bike / Scooty' : booking.vehicle],['Service',booking.service],['Date',booking.date],['Time (IST)',booking.time],['Pickup',booking.pickup.startsWith('Yes') ? 'Requested' : 'Visit the studio'],['Payment',payment],['Total',money(booking.amount)]];
 $('receiptBody').innerHTML = rows.map(([label,value]) => `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('');
 const text = ['ROYAL PASS · Royal Car Wash, Bhilai', 'Booking request saved', `Reference: ${booking.id}`, `Service: ${booking.service}`, `Slot: ${booking.date} · ${booking.time} IST`, `Total: ${money(booking.amount)}`, `Payment: ${payment}`, 'Appointment subject to studio confirmation.'].join('\n');
 $('waSendBtn').href = `https://wa.me{encodeURIComponent(text)}`;
 $('sendStudio').href = `https://wa.me{encodeURIComponent(text)}`;
 receipt = {rows,id:booking.id};
 $('receiptModal').showModal();
}

$('downloadPass').addEventListener('click', () => {
 if (!receipt) return;
 const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Royal Pass · ${safe(receipt.id)}</title><style>body{background:#111;color:#f7edd8;font:16px system-ui;margin:0;padding:22px}main{max-width:520px;margin:32px auto;border:1px solid #ac884d;border-radius:14px;padding:24px}h1{color:#e6c788;font-size:42px;margin:0}small{color:#e6c788;letter-spacing:.16em}dl div{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #584735;padding:10px 0}dd{margin:0;text-align:right;overflow-wrap:anywhere}@media print{body,h1,small{color:#111;background:#fff}}</style><main><small>ROYAL CAR WASH · BHILAI</small><h1>Royal Pass</h1><p>Booking request saved</p><dl>${receipt.rows.map(([name,value]) => `<div><dt>${safe(name)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl><p>Appointment subject to studio confirmation. This is not proof of payment.</p></main></html>`;
 const url = URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
 const link = document.createElement('a');
 link.href = url;
 link.download = `${receipt.id}-royal-pass.html`;
 link.click();
 setTimeout(() => URL.revokeObjectURL(url),1000);
});

$('bookingForm').addEventListener('submit',async event => {
 event.preventDefault();
 if (saving || !event.currentTarget.reportValidity()) return;
 const form = event.currentTarget;
 const date = $('date').value;
 const time = activeSlot();
 const number = phone();
 const name = $('customer').value.trim();
 const address = $('address').value.trim();
 const pickup = $('pickup').checked;
 const method = $('payment').value;
 const utr = $('utr').value.trim();
 const quoted = estimate();
 if (!db || !time || !name || (pickup && !address)) {
  $('bookingMessage').textContent = 'Enter your name, select a live slot and provide an address if requesting pickup.';
  return;
 }
 const body = {name,phone:number,vehicle,service:quoted.service.name,date,time,address:pickup ? address : '',pickup:pickup ? 'Yes — please contact me to confirm' : 'No — I will visit the studio',amount:quoted.total,status:'Requested',method,payment:'Pending',utr:method === 'Online' ? utr : null};
 submitState(true);
 let message = '';
 try {
  if (offer.phone !== number || !['eligible','used','error'].includes(offer.state)) await checkOffer(number);
  if (offer.phone !== number || !['eligible','used','error'].includes(offer.state)) {
   message = 'Could not check the booking total. Please retry or call the studio.';
   return;
  }
  if ($('date').value !== date || activeSlot() !== time || phone() !== number || body.service !== selected().name || body.vehicle !== vehicle || method !== $('payment').value || body.amount !== estimate().total) {
   message = 'Your details or total changed. Review the summary and submit again.';
   return;
  }
  const taken = (await readSlots(date)).some(slot => slot.time === time);
  const start = new Date(`${date}T${String(9 + slotTimes.indexOf(time) * 2).padStart(2,'0')}:00:00+05:30`);
  if (taken || start <= Date.now()) {
   await refreshSlots();
   message = 'This slot is no longer available. Pick another time. If you paid, contact the studio with your UTR.';
   return;
  }
  const error = await insertWithReference('bookings',body,'RW');
  if (error?.code === '23505') {
   await refreshSlots();
   message = 'The booking could not reserve this slot. Refresh or choose another time. If you paid, contact the studio with your UTR.';
   return;
  }
  if (error) throw error;
  showReceipt(body);
  form.reset();
  $('pickup').dispatchEvent(new Event('change'));
  $('trackPhone').value = number;
  selectVehicle('Bike');
  checkOffer('');
  refreshSlots();
 } catch {
  message = 'The booking was not confirmed. Check Track before retrying, or call the studio if you already paid.';
 } finally {
  submitState(false);
  if (message) $('bookingMessage').textContent = message;
 }
});

$('trackForm').addEventListener('submit',async event => {
 event.preventDefault();
 const out = $('trackResults');
 const button = $('trackBtn');
 button.disabled = true;
 out.textContent = 'Checking bookings…';
 try {
  if (!db) throw new Error();
  const {data,error} = await db.from('bookings').select('id,service,date,time,status,payment').eq('phone',$('trackPhone').value.trim()).order('created_at',{ascending:false});
  if (error) throw error;
  out.innerHTML = data.map(booking => `<article class="status-card"><div><b>${safe(booking.id)} · ${safe(booking.service)}</b><small>${safe(booking.date)} · ${safe(booking.time)} IST</small></div><div><span class="tag">${safe(booking.status)}</span><small>${safe(booking.payment)}</small></div></article>`).join('') || '<p class="muted">No bookings found for this number.</p>';
 } catch { out.textContent = 'Booking status is temporarily unavailable.'; }
 finally { button.disabled = false; }
});

async function loadReviews() {
 const out = $('publicReviews');
 try {
  if (!db) throw new Error();
  const {data,error} = await db.from('reviews').select('name,stars,body').eq('approved',true);
  if (error) throw error;
  out.innerHTML = data.map(review => {
   const stars = Math.max(0,Math.min(5,Math.floor(Number(review.stars) || 0)));
   return `<article class="panel review-card"><b>${safe(review.name)}</b><span class="stars" aria-label="${stars} out of 5 stars">${'★'.repeat(stars)}${'☆'.repeat(5-stars)}</span><p>${safe(review.body)}</p></article>`;
  }).join('') || '<p class="panel muted">No published reviews yet. Tell us about your visit.</p>';
 } catch { out.textContent = 'Reviews are temporarily unavailable.'; }
}

$('reviewForm').addEventListener('submit',async event => {
 event.preventDefault();
 const form = event.currentTarget;
 const name = $('revName').value.trim();
 const body = $('revBody').value.trim();
 if (!name || !body) { toast('Enter your name and review.'); return; }
 $('revBtn').disabled = true;
 try {
  if (!db) throw new Error();
  const error = await insertWithReference('reviews',{name,stars:Number($('revStars').value),body,approved:false},'RV');
  if (error) throw error;
  form.reset();
  toast('Thank you! Your review was submitted for approval.');
 } catch { toast('Could not submit your review. Please try again.'); }
 finally { $('revBtn').disabled = false; }
});

$('vehicleCards').addEventListener('click',event => {
 const button = event.target.closest('button[data-vehicle]');
 if (button) selectVehicle(button.dataset.vehicle);
});
$('serviceCards').addEventListener('click',event => {
 const button = event.target.closest('button[data-service]');
 if (!button) return;
 $('service').selectedIndex = Number(button.dataset.service);
 updateSummary();
$('booking').scrollIntoView({behavior:'smooth'});
 
});
$('monthly').onclick = () => selectVehicle('Monthly');
$('vehicle').onchange = () => selectVehicle($('vehicle').value);
$('service').onchange = updateSummary;
$('payment').onchange = updateSummary;
$('phone').oninput = () => checkOffer(phone());
$('pickup').onchange = () => {
 $('pickupAddress').hidden = !$('pickup').checked;
 $('address').required = $('pickup').checked;
};
$('date').min = dateInBhilai();
$('date').onchange = () => refreshSlots();
$('slots').onchange = updateSummary;
$('refreshSlots').onclick = () => refreshSlots();
setInterval(() => { if (!document.hidden && !saving && $('date').value) refreshSlots({background:true}); },20000);
document.addEventListener('visibilitychange',() => { if (!document.hidden && !saving && $('date').value) refreshSlots({background:true}); });
$('copyUpi').onclick = async () => {
 try { await navigator.clipboard.writeText(merchant); toast('UPI ID copied.'); }
 catch { toast(`UPI ID: ${merchant}`); }
};
$('compareRange').oninput = event => {
 const position = event.target.value;
 $('comparison').style.setProperty('--split',`${position}%`);
 event.target.setAttribute('aria-valuetext',`${position}% before`);
};

const navLinks = [...document.querySelectorAll('.desktop-nav a,.mobile-nav a')];
function navState() {
 const ids = ['home','services','results','booking','track'];
 const active = ids.filter(id => $(id).getBoundingClientRect().top <= 135).at(-1) || 'home';
 navLinks.forEach(link => {
  const match = link.hash === `#${active}`;
  link.classList.toggle('current',match);
  if (match) link.setAttribute('aria-current','location');
  else link.removeAttribute('aria-current');
 });
}
if ('IntersectionObserver' in window) {
 document.documentElement.classList.add('animate');
 const reveals = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('visible');
  reveals.unobserve(entry.target);
 }));
 document.querySelectorAll('.reveal').forEach(element => reveals.observe(element));
 const sections = new IntersectionObserver(navState,{rootMargin:'-134px 0px -45% 0px'});
 ['home','services','results','booking','track'].forEach(id => sections.observe($(id)));
}
window.addEventListener('hashchange',navState);

let installPrompt;
window.addEventListener('beforeinstallprompt',event => { event.preventDefault(); installPrompt = event; });
window.addEventListener('appinstalled',() => { installPrompt = null; $('installApp').hidden = true; });
$('installApp').onclick = async () => {
 if (installPrompt) {
  await installPrompt.prompt();
  installPrompt = null;
 } else {
  toast('Use your browser menu to install the app or add it to your home screen.');
 }
};
$('installApp').hidden = matchMedia('(display-mode: standalone)').matches || Boolean(navigator.standalone);
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
$('year').textContent = new Date().getFullYear();
selectVehicle('Bike');
loadReviews();
