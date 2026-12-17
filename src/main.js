import './style.css';

document.documentElement.classList.add('js');
document.querySelector('#year').textContent = new Date().getFullYear();

const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('revealed');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 }) : null;
document.querySelectorAll('[data-reveal]').forEach((element) => {
  if (observer) observer.observe(element);
  else element.classList.add('revealed');
});

const menuToggle = document.querySelector('.menu-toggle');
const menu = document.querySelector('#mobile-menu');
function closeMenu() {
  menu.hidden = true;
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Відкрити меню');
}
menuToggle.addEventListener('click', () => {
  const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
  menu.hidden = expanded;
  menuToggle.setAttribute('aria-expanded', String(!expanded));
  menuToggle.setAttribute('aria-label', expanded ? 'Відкрити меню' : 'Закрити меню');
});
menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
window.matchMedia('(min-width: 801px)').addEventListener('change', (event) => { if (event.matches) closeMenu(); });

function showDialog(dialog) {
  dialog.showModal();
  document.body.classList.add('modal-open');
}
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => document.body.classList.remove('modal-open'));
  dialog.addEventListener('click', (event) => {
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
  });
});
document.querySelector('#privacy-open').addEventListener('click', () => showDialog(document.querySelector('#privacy-dialog')));

const buttons = [...document.querySelectorAll('[data-interest]')];
const storageKey = 'svii-kut-interest-v1';
let memory = null;
function readReceipt() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || memory; }
  catch { return memory; }
}
function saveReceipt(receipt) {
  memory = receipt;
  try { localStorage.setItem(storageKey, JSON.stringify(receipt)); } catch { /* Interest works with storage disabled for this visit. */ }
}
function markSubmitted() {
  buttons.forEach((button) => {
    button.innerHTML = 'Тобі вже цікаво <span aria-hidden="true">✓</span>';
  });
}
if (readReceipt()?.submitted) markSubmitted();

let pending = false;
let errorTimer;
buttons.forEach((button) => button.addEventListener('click', async () => {
  if (pending) return;
  if (readReceipt()?.submitted) {
    showDialog(document.querySelector('#interest-dialog'));
    return;
  }
  pending = true;
  const oldLabels = buttons.map((element) => element.innerHTML);
  buttons.forEach((element) => { element.disabled = true; element.setAttribute('aria-busy', 'true'); });
  button.textContent = 'Надсилаємо…';
  document.querySelector('#error-toast').hidden = true;
  const prior = readReceipt();
  const visitorId = prior?.id || crypto.randomUUID();
  // Keep the same ID on retries, but never mark an unsuccessful request as submitted.
  saveReceipt({ id: visitorId, submitted: false });
  const params = new URLSearchParams(location.search);
  const body = new URLSearchParams({
    'form-name': 'interest',
    visitor_id: visitorId,
    placement: button.dataset.interest,
    created_at: new Date().toISOString(),
    utm_source: (params.get('utm_source') || '').slice(0, 100),
    utm_medium: (params.get('utm_medium') || '').slice(0, 100),
    utm_campaign: (params.get('utm_campaign') || '').slice(0, 100),
    website: '',
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(import.meta.env.DEV ? '/__interest' : '/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Interest request failed: ${response.status}`);
    saveReceipt({ id: visitorId, submitted: true });
    markSubmitted();
    showDialog(document.querySelector('#interest-dialog'));
  } catch {
    buttons.forEach((element, index) => { element.innerHTML = oldLabels[index]; });
    const toast = document.querySelector('#error-toast');
    toast.hidden = false;
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => { toast.hidden = true; }, 9000);
  } finally {
    clearTimeout(timeout);
    pending = false;
    buttons.forEach((element) => { element.disabled = false; element.removeAttribute('aria-busy'); });
  }
}));
