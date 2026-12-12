import { recipes as seed } from './data/recipes.js';
import { publishedBaseline } from './data/published-baseline.js';
import { searchRecipes, matchIngredients, parseIngredients, sortRecipes, escapeHTML as html, normalize, mergePublishedRecipes, safeRead, sanitizeShopping, addShoppingIngredients } from './lib/domain.js';
import { supabase, offlineMode } from './lib/supabase.js';

const $ = selector => document.querySelector(selector);
const icons = {
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  bag: '<path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
  arrow: '<path d="M5 19 19 5M5 5h14v14"/>',
  down: '<path d="M12 4v16m-6-6 6 6 6-6"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m2-17a3 3 0 0 1 0 6m2 11v-3a6 6 0 0 0-2-4.5"/>',
  leaf: '<path d="M20 3c-7-1-16 2-16 10a7 7 0 0 0 7 7c8 0 10-10 9-17Z"/><path d="m3 22 12-13m-5 6v-5m0 5h5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4m-6.6 7 6.6 4"/>',
  print: '<path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7zM16 11h1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ''}</svg>`;
function hydrateIcons(scope = document) {
  scope.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
}
hydrateIcons();

let storage = null;
try { storage = window.localStorage; } catch { /* Private/blocked storage: keep this visit usable. */ }
const read = (key, fallback, validate) => safeRead(storage, key, fallback, validate);
const favorites = new Set(read('madura:favorites', [], value => Array.isArray(value) && value.every(item => typeof item === 'string')).slice(0, 1000));
let shopping = sanitizeShopping(read('madura:shopping', []));
let recipes = [...seed];
let category = 'Semua';
let savedOnly = false;
let pantryQuery = '';
let currentRecipe = null;
let previousHash = '#jelajah';
let changingRoute = false;
let toastTimer;
let storageWarningShown = false;
let catalogueLoaded = false;
const grid = $('#recipeGrid');
const search = $('#recipeSearch');
const recipeDialog = $('#recipeDialog');
const shoppingDialog = $('#shoppingDialog');
const creditsDialog = $('#creditsDialog');

function toast(message) {
  const element = $('#toast');
  // Native dialogs occupy the top layer; put feedback inside the active dialog.
  (document.querySelector('dialog[open]') || document.body).append(element);
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 3500);
}
function save(key, value) {
  try {
    if (!storage) throw new Error('storage unavailable');
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    if (!storageWarningShown) { toast('Penyimpanan browser tidak tersedia. Perubahan berlaku selama kunjungan ini.'); storageWarningShown = true; }
    return false;
  }
}
function updateCounters() {
  $('#favoriteCount').textContent = recipes.filter(recipe => favorites.has(recipe.id)).length;
  $('#shoppingCount').textContent = shopping.filter(item => !item.checked).length;
}
function syncFavorites() {
  document.querySelectorAll('[data-fav]').forEach(button => {
    const recipe = recipes.find(item => item.id === button.dataset.fav);
    const isSaved = favorites.has(button.dataset.fav);
    button.setAttribute('aria-pressed', String(isSaved));
    button.setAttribute('aria-label', `${isSaved ? 'Hapus' : 'Simpan'} ${recipe?.name || 'resep'} ${isSaved ? 'dari' : 'ke'} favorit`);
    if (button.hasAttribute('data-detail-fav')) button.innerHTML = `${icon('heart')} ${isSaved ? 'Tersimpan' : 'Simpan'}`;
  });
}
function toggleFavorite(id) {
  const wasSaved = favorites.has(id);
  wasSaved ? favorites.delete(id) : favorites.add(id);
  save('madura:favorites', [...favorites]);
  updateCounters();
  if (savedOnly) render();
  syncFavorites();
  toast(wasSaved ? 'Resep dihapus dari koleksi tersimpan.' : 'Resep disimpan. Temukan lewat ikon hati.');
}
function render() {
  let source = pantryQuery ? matchIngredients(recipes, pantryQuery) : recipes;
  if (savedOnly) source = source.filter(recipe => favorites.has(recipe.id));
  const list = sortRecipes(searchRecipes(source, search.value, category), $('#recipeSort').value);
  grid.innerHTML = list.map(recipe => `<article class="recipe-card">
    <button class="favorite-button" type="button" data-fav="${html(recipe.id)}" aria-pressed="${favorites.has(recipe.id)}" aria-label="${favorites.has(recipe.id) ? 'Hapus' : 'Simpan'} ${html(recipe.name)} ${favorites.has(recipe.id) ? 'dari' : 'ke'} favorit">${icon('heart')}</button>
    <button class="recipe-open" type="button" data-open="${html(recipe.id)}" aria-label="Baca resep ${html(recipe.name)}">
      <div class="recipe-image"><img src="${html(recipe.image)}" alt="Inspirasi penyajian ${html(recipe.name)}" loading="lazy" width="640" height="480"><span class="recipe-image-tag">${html(recipe.category)}</span></div>
      <div class="recipe-copy"><div class="recipe-meta"><span>${html(recipe.region)}</span><span>${icon('clock')} ${recipe.time} menit</span></div><h3>${html(recipe.name)}</h3><p>${html(recipe.description)}</p><div class="recipe-link"><span><i class="difficulty-dot" aria-hidden="true"></i>${html(recipe.difficulty)}</span><span>Lihat resep ${icon('arrow')}</span></div>${recipe.matched ? `<span class="match-badge">Cocok: ${recipe.matched.map(html).join(', ')}</span>` : ''}</div>
    </button>
  </article>`).join('');
  $('#resultCount').textContent = `${list.length} resep${savedOnly ? ' tersimpan' : ' untuk dijelajahi'}`;
  $('#emptyState').hidden = list.length > 0;
  $('#emptyTitle').textContent = savedOnly && !favorites.size ? 'Resep favoritmu mulai di sini.' : 'Belum ketemu yang pas.';
  $('#emptyDescription').textContent = savedOnly && !favorites.size ? 'Ketuk ikon hati pada resep yang ingin kamu masak nanti.' : 'Coba kata kunci, kategori, atau bahan lain. Kamu juga bisa reset semua filter.';
  $('#resetFilters').hidden = !(search.value || category !== 'Semua' || savedOnly || pantryQuery || $('#recipeSort').value !== 'recommended');
  $('#activePantry').hidden = !pantryQuery;
  $('#activePantry').textContent = pantryQuery ? `Ide dari bahanmu: ${parseIngredients(pantryQuery).join(', ')}. Urutan pilihan dapur menampilkan kecocokan terbanyak lebih dulu.` : '';
  document.querySelectorAll('[data-category]').forEach(button => {
    const active = button.dataset.category === category;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#savedFilter').setAttribute('aria-pressed', String(savedOnly));
  $('#openFavorites').setAttribute('aria-pressed', String(savedOnly));
  updateCounters();
}
function resetFilters() {
  search.value = ''; category = 'Semua'; savedOnly = false; pantryQuery = '';
  $('#recipeSort').value = 'recommended';
  render();
}
function scrollToCatalogue() { $('#jelajah').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }

function recipeURL(recipe) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = `resep=${encodeURIComponent(recipe.id)}`;
  return url.href;
}
function cookKey(recipe) { return `madura:cooking:${recipe.id}`; }
function savedCooking(recipe) {
  return new Set(read(cookKey(recipe), [], value => Array.isArray(value) && value.every(item => Number.isInteger(item) && item >= 0 && item < recipe.steps.length)));
}
function updateCooking() {
  if (!currentRecipe) return;
  const checks = [...$('#recipeDetail').querySelectorAll('[data-step]')];
  const done = checks.filter(input => input.checked).map(input => Number(input.dataset.step));
  $('#cookingProgress').textContent = done.length === checks.length ? 'Semua langkah selesai. Selamat menikmati!' : `${done.length} dari ${checks.length} langkah selesai. Centang sambil memasak.`;
  return done;
}
function openRecipe(id, { updateRoute = true } = {}) {
  const recipe = recipes.find(item => item.id === id);
  if (!recipe) return false;
  currentRecipe = recipe;
  const done = savedCooking(recipe);
  $('#recipeDetail').innerHTML = `<div class="recipe-detail-layout"><div class="detail-visual"><img class="detail-image" src="${html(recipe.image)}" alt="Inspirasi penyajian ${html(recipe.name)}" width="640" height="800"><p>Foto adalah inspirasi penyajian.</p>${recipe.imageCredit ? `<p class="detail-credit">${html(recipe.imageCredit)}</p>` : ''}${recipe.tip ? `<div class="detail-tip"><strong>CATATAN DAPUR</strong>${html(recipe.tip)}</div>` : ''}</div><div class="detail-copy"><p class="eyebrow">${html(recipe.region)} · ${html(recipe.category)}</p><h2 id="recipeTitle">${html(recipe.name)}</h2><p>${html(recipe.description)}</p><div class="detail-facts"><span>${icon('clock')} ${recipe.time} menit</span><span>${icon('leaf')} ${html(recipe.difficulty)}</span>${recipe.servings ? `<span>${icon('people')} ${recipe.servings} porsi</span>` : ''}</div><div class="detail-top-actions"><button type="button" class="button button-outline" data-fav="${html(recipe.id)}" data-detail-fav aria-pressed="${favorites.has(recipe.id)}">${icon('heart')} ${favorites.has(recipe.id) ? 'Tersimpan' : 'Simpan'}</button><button class="button button-outline" id="shareRecipe" type="button">${icon('share')} Bagikan</button><button class="button button-outline" id="printRecipe" type="button">${icon('print')} Cetak</button></div><p id="shareLink" class="share-link" hidden></p><h3>Bahan-bahan</h3><ul class="ingredients-list">${recipe.ingredients.map(item => `<li>${html(item)}</li>`).join('')}</ul><button class="button button-dark add-ingredients" id="addIngredients" type="button">Tambahkan ke daftar belanja ${icon('plus')}</button><div class="cooking-heading"><h3>Mulai memasak</h3><button class="text-link" type="button" id="resetCooking">Ulangi langkah</button></div><p class="cooking-progress" id="cookingProgress" role="status"></p><ol class="cooking-steps">${recipe.steps.map((step, index) => `<li><label class="cooking-step"><input type="checkbox" data-step="${index}" ${done.has(index) ? 'checked' : ''}><span class="step-number" aria-hidden="true">${index + 1}</span><span class="step-text"><span class="sr-only">Langkah ${index + 1}: </span>${html(step)}</span></label></li>`).join('')}</ol></div></div>`;
  updateCooking();
  syncFavorites();
  if (updateRoute) {
    if (!location.hash.startsWith('#resep=')) previousHash = location.hash || '#jelajah';
    history.pushState({ recipe: id }, '', recipeURL(recipe));
  }
  if (!recipeDialog.open) recipeDialog.showModal();
  recipeDialog.scrollTop = 0;
  return true;
}
function syncRecipeRoute() {
  if (location.hash.startsWith('#resep=')) {
    let id;
    try { id = decodeURIComponent(location.hash.slice(7)); } catch { id = ''; }
    if (!openRecipe(id, { updateRoute: false }) && catalogueLoaded) toast('Resep pada tautan ini belum tersedia. Jelajahi koleksi di bawah.');
  } else if (recipeDialog.open) {
    changingRoute = true; recipeDialog.close();
  }
}
recipeDialog.addEventListener('close', () => {
  currentRecipe = null;
  if (!changingRoute && location.hash.startsWith('#resep=')) history.replaceState(null, '', `${location.pathname}${location.search}${previousHash}`);
  changingRoute = false;
});
$('#closeRecipe').addEventListener('click', () => recipeDialog.close());
window.addEventListener('hashchange', syncRecipeRoute);
window.addEventListener('popstate', syncRecipeRoute);
$('#recipeDetail').addEventListener('change', event => {
  if (event.target.matches('[data-step]') && currentRecipe) save(cookKey(currentRecipe), updateCooking());
});
$('#recipeDetail').addEventListener('click', async event => {
  const target = event.target.closest('button');
  if (!target || !currentRecipe) return;
  if (target.id === 'addIngredients') {
    const before = shopping.length;
    shopping = addShoppingIngredients(shopping, currentRecipe.ingredients);
    persistShopping();
    toast(shopping.length > before ? `${shopping.length - before} bahan ditambahkan ke daftar belanja.` : 'Semua bahan resep ini sudah ada di daftar.');
  }
  if (target.id === 'resetCooking') {
    $('#recipeDetail').querySelectorAll('[data-step]').forEach(input => { input.checked = false; });
    save(cookKey(currentRecipe), updateCooking());
  }
  if (target.id === 'printRecipe') window.print();
  if (target.id === 'shareRecipe') {
    const recipe = currentRecipe;
    const data = { title: `${recipe.name} — Madura Store`, text: recipe.description, url: recipeURL(recipe) };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(data.url);
      toast('Tautan resep disalin.');
    } catch (error) {
      if (error?.name === 'AbortError') return;
      const fallback = $('#shareLink');
      fallback.hidden = false;
      fallback.innerHTML = `Salin tautan ini: <a href="${html(data.url)}">${html(data.url)}</a>`;
    }
  }
});

function persistShopping() { save('madura:shopping', shopping); updateCounters(); }
function renderShopping() {
  $('#shoppingProgress').textContent = shopping.length ? `${shopping.filter(item => item.checked).length} dari ${shopping.length} bahan sudah siap` : 'Belum ada bahan di daftar';
  $('#shoppingItems').innerHTML = shopping.length ? shopping.map((item, index) => `<div class="shopping-row"><label><input type="checkbox" data-shopping="${index}" ${item.checked ? 'checked' : ''}><span>${html(item.text)}</span></label><button class="icon-button" type="button" data-remove-shopping="${index}" aria-label="Hapus ${html(item.text)} dari daftar">${icon('close')}</button></div>`).join('') : `<div class="shopping-empty">${icon('bag')}<p>Rencana masakmu dimulai dari sini.<br>Tambahkan bahan lewat resep atau tulis sendiri.</p></div>`;
  $('#copyShopping').disabled = !shopping.length;
  $('#clearShopping').disabled = !shopping.length;
}
$('#openShopping').addEventListener('click', () => { renderShopping(); $('#clearConfirm').hidden = true; shoppingDialog.showModal(); });
$('#closeShopping').addEventListener('click', () => shoppingDialog.close());
$('#shoppingItems').addEventListener('change', event => {
  if (!event.target.matches('[data-shopping]')) return;
  shopping[Number(event.target.dataset.shopping)].checked = event.target.checked;
  persistShopping();
  $('#shoppingProgress').textContent = `${shopping.filter(item => item.checked).length} dari ${shopping.length} bahan sudah siap`;
});
$('#shoppingItems').addEventListener('click', event => {
  const button = event.target.closest('[data-remove-shopping]');
  if (!button) return;
  const index = Number(button.dataset.removeShopping);
  const removed = shopping[index];
  shopping.splice(index, 1); persistShopping(); renderShopping();
  const next = $('#shoppingItems').querySelectorAll('[data-remove-shopping]')[Math.min(index, shopping.length - 1)];
  (next || $('#shoppingInput')).focus();
  toast(`${removed.text} dihapus.`);
});
$('#shoppingForm').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('#shoppingInput');
  const text = input.value.trim();
  if (!text) { input.setCustomValidity('Tuliskan bahan terlebih dahulu.'); input.reportValidity(); return; }
  if (shopping.some(item => normalize(item.text) === normalize(text))) { toast('Bahan ini sudah ada di daftar.'); return; }
  shopping = addShoppingIngredients(shopping, [text]);
  persistShopping(); renderShopping(); input.value = ''; input.focus();
});
$('#shoppingInput').addEventListener('input', event => event.target.setCustomValidity(''));
$('#copyShopping').addEventListener('click', async () => {
  const text = `Daftar belanja — Madura Store\n\n${shopping.map(item => `${item.checked ? '☑' : '☐'} ${item.text}`).join('\n')}`;
  try { await navigator.clipboard.writeText(text); toast('Daftar belanja disalin.'); }
  catch {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'daftar-belanja-madura.txt'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Daftar belanja diunduh sebagai teks.');
  }
});
$('#clearShopping').addEventListener('click', () => { $('#clearConfirm').hidden = false; $('#cancelClear').focus(); });
$('#cancelClear').addEventListener('click', () => { $('#clearConfirm').hidden = true; $('#clearShopping').focus(); });
$('#confirmClear').addEventListener('click', () => { shopping = []; persistShopping(); renderShopping(); $('#clearConfirm').hidden = true; $('#shoppingInput').focus(); toast('Daftar belanja dikosongkan.'); });

search.addEventListener('input', render);
$('#recipeSort').addEventListener('change', render);
$('#categoryFilters').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (button) { category = button.dataset.category; render(); }
});
$('#clearSearch').addEventListener('click', () => { resetFilters(); search.focus(); });
$('#resetFilters').addEventListener('click', () => { resetFilters(); search.focus(); });
$('#savedFilter').addEventListener('click', () => { savedOnly = !savedOnly; render(); });
$('#openFavorites').addEventListener('click', () => { resetFilters(); savedOnly = true; render(); scrollToCatalogue(); });
$('#pantryForm').addEventListener('submit', event => {
  event.preventDefault();
  const raw = $('#ingredientInput').value;
  if (!parseIngredients(raw).length) { $('#pantryResult').textContent = 'Tulis setidaknya satu bahan untuk mulai mencari.'; $('#ingredientInput').focus(); return; }
  resetFilters(); pantryQuery = raw; render();
  const results = matchIngredients(recipes, raw);
  $('#pantryResult').textContent = results.length ? `${results.length} resep cocok dengan bahanmu. Hasilnya ada di koleksi resep.` : 'Belum ada resep dengan bahan ini. Coba bahan lain atau lihat semua resep.';
  scrollToCatalogue();
});
document.querySelectorAll('[data-ingredient]').forEach(button => button.addEventListener('click', () => { $('#ingredientInput').value = button.dataset.ingredient; $('#pantryForm').requestSubmit(); }));
document.addEventListener('click', event => {
  const favorite = event.target.closest('[data-fav]');
  if (favorite) { toggleFavorite(favorite.dataset.fav); return; }
  const open = event.target.closest('[data-open]');
  if (open) openRecipe(open.dataset.open);
});
// A single fallback image is bundled; prevent failed remote images from looping.
document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && !event.target.dataset.fallback) {
    event.target.dataset.fallback = 'true'; event.target.src = '/images/nasi-goreng.jpg';
    event.target.alt = 'Illustrasi hidangan nasi sebagai pengganti foto yang tidak tersedia';
  }
}, true);

function closeMenu() { $('.site-header').classList.remove('menu-open'); $('#menuToggle').setAttribute('aria-expanded', 'false'); $('#menuToggle').setAttribute('aria-label', 'Buka navigasi'); }
$('#menuToggle').addEventListener('click', () => {
  const isOpen = $('.site-header').classList.toggle('menu-open');
  $('#menuToggle').setAttribute('aria-expanded', String(isOpen));
  $('#menuToggle').setAttribute('aria-label', isOpen ? 'Tutup navigasi' : 'Buka navigasi');
});
$('#mainNav').addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenu();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { event.preventDefault(); scrollToCatalogue(); search.focus({ preventScroll: true }); }
});
for (const modal of [recipeDialog, shoppingDialog, creditsDialog]) {
  modal.addEventListener('close', () => {
    const message = modal.querySelector('#toast');
    if (message) document.body.append(message);
  });
  modal.addEventListener('click', event => {
  const rect = modal.getBoundingClientRect();
  if (event.target === modal && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) modal.close();
  });
}
$('#openCredits').addEventListener('click', () => creditsDialog.showModal());
$('#closeCredits').addEventListener('click', () => creditsDialog.close());

const contactForm = $('#contactForm');
const draft = read('madura:contact-draft', null, value => value && ['name', 'email', 'message'].every(key => typeof value[key] === 'string'));
if (draft) {
  for (const field of ['name', 'email', 'message']) contactForm.elements[field].value = draft[field];
  $('#contactStatus').textContent = 'Draf sebelumnya dipulihkan. Pesan ini belum dikirim.';
}
$('#saveDraft').addEventListener('click', () => {
  const draft = Object.fromEntries(['name', 'email', 'message'].map(key => [key, contactForm.elements[key].value]));
  if (save('madura:contact-draft', draft)) $('#contactStatus').textContent = 'Draf disimpan di perangkat ini. Pesan belum dikirim.';
});
contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (contactForm.elements.website.value || $('#sendMessage').disabled) return;
  const fields = Object.fromEntries(['name', 'email', 'message'].map(key => [key, contactForm.elements[key].value.trim()]));
  if (fields.name.length < 2 || fields.message.length < 10) { $('#contactStatus').textContent = 'Isi nama minimal 2 karakter dan cerita minimal 10 karakter.'; return; }
  if (!supabase) { $('#contactStatus').textContent = 'Pengiriman sedang tidak tersedia. Simpan drafmu dan coba lagi saat terhubung.'; return; }
  const submit = $('#sendMessage');
  submit.disabled = true; submit.textContent = 'Mengirim…';
  $('#contactStatus').textContent = 'Mengirim ceritamu…';
  try {
    const { error } = await supabase.from('contact_messages').insert(fields).abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;
    contactForm.reset();
    try { storage?.removeItem('madura:contact-draft'); } catch { /* Sending succeeded, even if local draft removal is blocked. */ }
    $('#contactStatus').textContent = 'Terima kasih! Ceritamu sudah diterima.';
  } catch { $('#contactStatus').textContent = 'Pesan belum terkirim. Isianmu tetap aman di formulir. Coba lagi, atau simpan sebagai draf.'; }
  finally { submit.disabled = false; submit.innerHTML = `Kirim cerita ${icon('arrow')}`; }
});

async function loadCatalogue() {
  $('#retryCatalogue').hidden = true;
  $('#retryCatalogue').disabled = true;
  if (!supabase) {
    catalogueLoaded = true;
    $('#catalogueSource').textContent = offlineMode ? 'Koleksi resep pilihan tersedia tanpa pembaruan daring.' : 'Koleksi resep pilihan, siap dijelajahi.';
    syncRecipeRoute(); return;
  }
  try {
    const { data, error } = await supabase.from('recipes')
      .select('id,slug,name,region,category,prep_minutes,difficulty,description,image_url,ingredients,steps')
      .eq('is_published', true).order('created_at', { ascending: false }).limit(200)
      .abortSignal(AbortSignal.timeout(8000));
    if (error) throw error;
    if (data?.length) {
      recipes = mergePublishedRecipes(seed, data, publishedBaseline);
      render();
      $('#catalogueSource').textContent = 'Koleksi resep diperbarui. Selamat menjelajah.';
    }
  } catch {
    $('#catalogueSource').textContent = 'Koleksi resep tetap tersedia. Pembaruan sedang tidak terhubung.';
    $('#retryCatalogue').hidden = false;
  } finally { catalogueLoaded = true; $('#retryCatalogue').disabled = false; if (!currentRecipe) syncRecipeRoute(); }
}
$('#retryCatalogue').addEventListener('click', loadCatalogue);
window.addEventListener('storage', event => {
  if (event.key === 'madura:favorites') {
    const saved = read('madura:favorites', [], value => Array.isArray(value) && value.every(item => typeof item === 'string'));
    favorites.clear(); saved.forEach(id => favorites.add(id)); render(); syncFavorites();
  }
  if (event.key === 'madura:shopping') { shopping = sanitizeShopping(read('madura:shopping', [])); updateCounters(); if (shoppingDialog.open) renderShopping(); }
});
$('#year').textContent = new Date().getFullYear();
render(); syncRecipeRoute(); loadCatalogue();
