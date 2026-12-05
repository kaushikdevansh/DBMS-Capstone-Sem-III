const API_BASE = 'https://showtime-backend-8fzy.onrender.com';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GRADS = { movie: '#6a11cb,#2575fc', concert: '#f84464,#ff9a44', theatre: '#11998e,#38ef7d', sports: '#f7971e,#ffd200', comedy: '#fc466b,#3f5efb' };
const fmt = (d) => new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

let token = localStorage.getItem('token');

let user = null;
let current = null;
let picked = new Set();
let shows = [];
let seen = new Set();
const hasIO = typeof io !== 'undefined';
let polling = !hasIO;
const socket = hasIO
  ? io(API_BASE, {
      auth: { token },
      reconnectionAttempts: 2
    })
  : null;
const sock = { emit: (...args) => socket && socket.connected && socket.emit(...args) };

const toast = (msg, ok) => {
  const el = document.createElement('div');
  el.className = 'toast' + (ok ? ' ok' : '');
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4500);
};

const api = async (path, opts = {}) => {
  const res = await fetch(`${API_BASE}/api${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
};

const reconnect = () => {
  if (!socket) return;
  socket.auth = { token };
  socket.disconnect().connect();
};

const closeModal = () => {
  if (current) sock.emit('show:leave', current._id);
  current = null;
  picked = new Set();
  $('#modal').classList.add('hidden');
  $('#modal').innerHTML = '';
};

const openModal = (html, narrow) => {
  $('#modal').innerHTML = `<div class="modal ${narrow ? 'narrow' : ''}"><button class="close" data-close>×</button>${html}</div>`;
  $('#modal').classList.remove('hidden');
  $('#modal').querySelector('[data-close]').onclick = closeModal;
};

$('#modal').addEventListener('mousedown', (e) => {
  if (e.target.id === 'modal') closeModal();
});

const renderNav = () => {
  const nav = $('#nav');
  if (!user) {
    nav.innerHTML = '<button class="btn ghost small" id="n-login">Login / Sign up</button>';
    $('#n-login').onclick = authModal;
    return;
  }
  nav.innerHTML = `<span class="muted">${esc(user.name)} · ${esc(user.role)}</span>
    <button class="btn ghost small" id="n-book">My bookings</button>
    ${user.role === 'admin' ? '<button class="btn ghost small" id="n-admin">Admin</button>' : ''}
    <button class="btn small" id="n-out">Logout</button>`;
  $('#n-book').onclick = bookingsModal;
  if (user.role === 'admin') $('#n-admin').onclick = adminModal;
  $('#n-out').onclick = () => {
    token = null;
    user = null;
    localStorage.removeItem('token');
    reconnect();
    renderNav();
    toast('Logged out', true);
  };
};

const loadUser = async () => {
  if (!token) return renderNav();
  try {
    user = (await api('/auth/me')).user;
  } catch (e) {
    token = null;
    localStorage.removeItem('token');
  }
  renderNav();
};

const availBadge = (s) => {
  const left = s.totalSeats - s.bookedSeats.length;
  if (left === 0) return '<span class="badge bad">Sold out</span>';
  return `<span class="badge ${left < 10 ? 'warn' : 'ok'}">${left} seats left</span>`;
};

const loadShows = async () => {
  const qs = new URLSearchParams({ q: $('#q').value, category: $('#cat').value });
  try {
    shows = (await api('/shows?' + qs)).data;
  } catch (e) {
    return toast(e.message);
  }
  $('#shows').innerHTML = shows.length
    ? shows.map((s) => `<article class="card" data-id="${s._id}">
        <div class="poster" style="background:linear-gradient(135deg,${GRADS[s.category] || GRADS.movie})">${esc(s.category)}</div>
        <div class="body"><h3>${esc(s.title)}</h3>
        <div class="muted">${esc(s.venue)}, ${esc(s.city)}</div>
        <div class="muted">${fmt(s.date)}</div>
        <div class="row"><b>₹${s.price}</b><span data-avail="${s._id}">${availBadge(s)}</span></div></div></article>`).join('')
    : '<p class="muted">No upcoming shows found.</p>';
  document.querySelectorAll('.card').forEach((c) => (c.onclick = () => showModal(c.dataset.id)));
};

const seatGrid = () => {
  const booked = new Set(current.bookedSeats);
  let html = '';
  for (let i = 1; i <= current.totalSeats; i++) {
    const cls = booked.has(i) ? 'booked' : picked.has(i) ? 'picked' : '';
    html += `<button class="seat ${cls}" data-seat="${i}" ${booked.has(i) ? 'disabled' : ''}>${i}</button>`;
  }
  return html;
};

const refreshSeats = () => {
  const box = $('#seats');
  if (!box) return;
  box.innerHTML = seatGrid();
  box.querySelectorAll('.seat:not(.booked)').forEach((b) => (b.onclick = () => toggleSeat(Number(b.dataset.seat))));
  $('#summary').textContent = picked.size ? `${picked.size} seat(s) · ₹${picked.size * current.price}` : 'Select your seats';
  $('#book').disabled = !picked.size;
  $('#left').textContent = `${current.totalSeats - current.bookedSeats.length} of ${current.totalSeats} seats available`;
};

const toggleSeat = (n) => {
  if (picked.has(n)) picked.delete(n);
  else if (picked.size < 10) picked.add(n);
  else toast('You can select up to 10 seats');
  refreshSeats();
};

const addMsg = (m) => {
  const box = $('#msgs');
  if (!box || seen.has(m._id)) return;
  seen.add(m._id);
  const el = document.createElement('div');
  el.className = 'msg';
  const who = document.createElement('b');
  who.textContent = m.name;
  el.append(who, document.createTextNode(m.text));
  box.append(el);
  box.scrollTop = box.scrollHeight;
};

const showModal = async (id) => {
  try {
    current = (await api('/shows/' + id)).data;
  } catch (e) {
    return toast(e.message);
  }
  picked = new Set();
  seen = new Set();
  openModal(`<h2 style="margin-top:0">${esc(current.title)}</h2>
    <p class="muted">${esc(current.description)}<br>${esc(current.venue)}, ${esc(current.city)} · ${fmt(current.date)} · ₹${current.price} per seat</p>
    <div class="two">
      <div><div class="screen">SCREEN / STAGE</div><div class="seats" id="seats"></div>
        <p class="muted" id="left"></p>
        <div class="row"><b id="summary"></b><button class="btn" id="book">Book tickets</button></div></div>
      <div><b>Live chat</b> <span class="muted" id="presence"></span>
        <div class="chat"><div class="msgs" id="msgs"></div>
        <form id="chatForm"><input id="chatText" maxlength="500" placeholder="${user ? 'Say something…' : 'Login to chat'}" ${user ? '' : 'disabled'}><button class="btn small" ${user ? '' : 'disabled'}>Send</button></form></div></div>
    </div>`);
  refreshSeats();
  sock.emit('show:join', current._id);
  if (polling) pollTick();
  $('#chatForm').onsubmit = async (e) => {
    e.preventDefault();
    const text = $('#chatText').value.trim();
    if (!text) return;
    $('#chatText').value = '';
    if (!polling) return sock.emit('chat:send', { showId: current._id, text });
    try {
      addMsg((await api(`/shows/${current._id}/messages`, { method: 'POST', body: { text } })).data);
    } catch (err) {
      toast(err.message);
    }
  };
  $('#book').onclick = async () => {
    if (!user) return authModal();
    $('#book').disabled = true;
    try {
      const { data } = await api('/bookings', { method: 'POST', body: { showId: current._id, seats: [...picked] } });
      picked = new Set();
      toast(`Booked! Reference ${data.reference}`, true);
      if (polling) pollTick();
    } catch (e) {
      toast(e.message);
      $('#book').disabled = false;
    }
  };
};

const authModal = () => {
  openModal(`<h2 style="margin-top:0">Welcome</h2>
    <div class="tabs"><button class="btn small" id="t-login">Login</button><button class="btn ghost small" id="t-signup">Sign up</button></div>
    <form class="stack" id="authForm"></form>`, true);
  let mode = 'login';
  const draw = () => {
    $('#authForm').innerHTML = `${mode === 'signup' ? '<input name="name" placeholder="Full name" required>' : ''}
      <input name="email" type="email" placeholder="Email" required>
      <input name="password" type="password" placeholder="Password (min 6)" minlength="6" required>
      <button class="btn">${mode === 'login' ? 'Login' : 'Create account'}</button>`;
    $('#t-login').className = 'btn small' + (mode === 'login' ? '' : ' ghost');
    $('#t-signup').className = 'btn small' + (mode === 'signup' ? '' : ' ghost');
  };
  $('#t-login').onclick = () => { mode = 'login'; draw(); };
  $('#t-signup').onclick = () => { mode = 'signup'; draw(); };
  draw();
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      const data = await api('/auth/' + mode, { method: 'POST', body });
      token = data.token;
      user = data.user;
      localStorage.setItem('token', token);
      reconnect();
      renderNav();
      closeModal();
      toast(`Welcome, ${user.name}`, true);
    } catch (err) {
      toast(err.message);
    }
  };
};

const bookingsModal = async () => {
  const { data } = await api('/bookings/mine');
  openModal(`<h2 style="margin-top:0">My bookings</h2>
    ${data.length ? `<table><tr><th>Ref</th><th>Show</th><th>Seats</th><th>Amount</th><th>Status</th><th></th></tr>
    ${data.map((b) => `<tr><td>${esc(b.reference)}</td><td>${esc(b.show ? b.show.title : 'Removed show')}</td><td>${b.seats.join(', ')}</td><td>₹${b.amount}</td>
      <td><span class="badge ${b.status === 'confirmed' ? 'ok' : 'bad'}">${b.status}</span></td>
      <td>${b.status === 'confirmed' ? `<button class="btn ghost small" data-cancel="${b._id}">Cancel</button>` : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No bookings yet.</p>'}`);
  document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = async () => {
    try {
      await api(`/bookings/${b.dataset.cancel}/cancel`, { method: 'PATCH' });
      bookingsModal();
    } catch (e) {
      toast(e.message);
    }
  }));
};

const adminModal = async () => {
  const [{ data: all }, { data: bookings }] = await Promise.all([api('/shows?past=1&limit=50'), api('/bookings')]);
  openModal(`<h2 style="margin-top:0">Admin dashboard</h2>
    <form class="stack" id="showForm">
      <input name="title" placeholder="Title" required>
      <input name="description" placeholder="Description">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <select name="category"><option>movie</option><option>concert</option><option>theatre</option><option>sports</option><option>comedy</option></select>
        <input name="venue" placeholder="Venue" required><input name="city" placeholder="City" required>
        <input name="date" type="datetime-local" required>
        <input name="price" type="number" min="0" placeholder="Price" required style="width:110px">
        <input name="totalSeats" type="number" min="1" max="500" placeholder="Seats" required style="width:110px">
      </div>
      <button class="btn">Create show</button>
    </form>
    <h3>Shows</h3>
    <table>${all.map((s) => `<tr><td>${esc(s.title)}</td><td>${fmt(s.date)}</td><td>${s.bookedSeats.length}/${s.totalSeats}</td><td><button class="btn ghost small" data-del="${s._id}">Delete</button></td></tr>`).join('')}</table>
    <h3>Recent bookings</h3>
    <table>${bookings.slice(0, 15).map((b) => `<tr><td>${esc(b.reference)}</td><td>${esc(b.user ? b.user.name : '')}</td><td>${esc(b.show ? b.show.title : '')}</td><td>${b.seats.join(', ')}</td><td>${b.status}</td></tr>`).join('')}</table>`);
  $('#showForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.date = new Date(body.date).toISOString();
    try {
      await api('/shows', { method: 'POST', body });
      toast('Show created', true);
      loadShows();
      adminModal();
    } catch (err) {
      toast(err.message);
    }
  };
  document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Delete this show and cancel its bookings?')) return;
    try {
      await api('/shows/' + b.dataset.del, { method: 'DELETE' });
      loadShows();
      adminModal();
    } catch (e) {
      toast(e.message);
    }
  }));
};

const pollTick = async () => {
  if (!polling || document.hidden) return;
  if (!current) return loadShows();
  try {
    const s = (await api('/shows/' + current._id)).data;
    current.bookedSeats = s.bookedSeats;
    picked.forEach((n) => current.bookedSeats.includes(n) && picked.delete(n));
    refreshSeats();
    (await api(`/shows/${current._id}/messages`)).data.forEach(addMsg);
  } catch (e) {
    return;
  }
};

const bindSocket = () => {
  if (!socket) return;
  socket.on('connect', () => {
    polling = false;
    if (current) socket.emit('show:join', current._id);
  });
  socket.io.on('reconnect_failed', () => {
    polling = true;
  });
  socket.on('seats:updated', (p) => {
    const s = shows.find((x) => x._id === p.showId);
    if (s) {
      s.bookedSeats = p.bookedSeats;
      const badge = document.querySelector(`[data-avail="${p.showId}"]`);
      if (badge) badge.innerHTML = availBadge(s);
    }
    if (current && current._id === p.showId) {
      current.bookedSeats = p.bookedSeats;
      current.totalSeats = p.totalSeats;
      picked.forEach((n) => current.bookedSeats.includes(n) && picked.delete(n));
      refreshSeats();
    }
  });
  socket.on('show:deleted', (p) => {
    if (current && current._id === p.showId) closeModal();
    loadShows();
  });
  socket.on('chat:history', (list) => {
    seen.clear();
    if ($('#msgs')) $('#msgs').innerHTML = '';
    list.forEach(addMsg);
  });
  socket.on('chat:message', addMsg);
  socket.on('chat:error', (m) => toast(m));
  socket.on('presence', (p) => {
    if (current && current._id === p.showId && $('#presence')) $('#presence').textContent = `· ${p.count} watching`;
  });
  socket.on('booking:status', (p) => toast(p.message, p.status === 'confirmed'));
  socket.on('admin:booking', (p) => toast(`New booking ${p.reference} by ${p.user} (${p.show})`, true));
};

$('#go').onclick = loadShows;
$('#q').addEventListener('keydown', (e) => e.key === 'Enter' && loadShows());
bindSocket();
setInterval(pollTick, 5000);
loadUser().then(loadShows);
