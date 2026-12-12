/** Pure catalogue helpers shared by the UI and tests. */
export function normalize(value = '') {
  return String(value).toLocaleLowerCase('id').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').trim();
}

export function searchRecipes(recipes, query = '', category = 'Semua') {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return recipes.filter(recipe => {
    const text = normalize([recipe.name, recipe.region, recipe.description, ...recipe.ingredients].join(' '));
    return (category === 'Semua' || recipe.category === category) && terms.every(term => text.includes(term));
  });
}

export function parseIngredients(raw) {
  return [...new Set(normalize(raw).split(/[,;\n]+/).map(item => item.trim()).filter(Boolean))].slice(0, 20);
}

export function matchIngredients(recipes, raw) {
  const wanted = parseIngredients(raw);
  if (!wanted.length) return [];
  return recipes.map(recipe => {
    // Match the actual ingredient list, not words in the recipe's marketing copy.
    const ingredients = recipe.ingredients.map(normalize);
    const matched = wanted.filter(item => ingredients.some(ingredient => ingredient.includes(item)));
    return { ...recipe, matched, matchCount: matched.length, matchRate: matched.length / wanted.length };
  }).filter(recipe => recipe.matchCount > 0)
    .sort((a, b) => b.matchCount - a.matchCount || a.time - b.time);
}

export function sortRecipes(recipes, order) {
  const copy = [...recipes];
  if (order === 'time') copy.sort((a, b) => a.time - b.time);
  if (order === 'name') copy.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  return copy;
}

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export function safeImageURL(value, fallback = '/images/nasi-goreng.jpg') {
  if (typeof value !== 'string') return fallback;
  if (/^\/(?!\/)[^\\]*$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : fallback;
  } catch { return fallback; }
}

export function normalizeRecipe(row, fallback) {
  if (!row || typeof row !== 'object') return null;
  const ingredients = Array.isArray(row.ingredients) ? row.ingredients.filter(item => typeof item === 'string' && item.trim()).slice(0, 60) : [];
  const steps = Array.isArray(row.steps) ? row.steps.filter(item => typeof item === 'string' && item.trim()).slice(0, 30) : [];
  if (typeof row.name !== 'string' || !row.name.trim() || !ingredients.length || !steps.length) return null;
  const id = typeof row.slug === 'string' && row.slug.trim() ? row.slug : row.id;
  if (typeof id !== 'string' || !id.trim()) return null;
  const minutes = Number(row.prep_minutes);
  return {
    id, name: row.name.slice(0, 160), region: typeof row.region === 'string' ? row.region : 'Nusantara',
    category: ['Makanan utama', 'Camilan', 'Tradisional'].includes(row.category) ? row.category : 'Tradisional',
    time: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 30,
    difficulty: ['Mudah', 'Menengah', 'Sulit'].includes(row.difficulty) ? row.difficulty : 'Mudah',
    description: typeof row.description === 'string' ? row.description : '',
    image: safeImageURL(row.image_url, fallback?.image),
    imageCredit: row.image_url ? null : fallback?.imageCredit,
    servings: fallback?.servings || null, tip: fallback?.tip || '', ingredients, steps,
  };
}

export function safeRead(storage, key, fallback, validate = () => true) {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    return validate(value) ? value : fallback;
  } catch { return fallback; }
}

export function sanitizeShopping(value) {
  if (!Array.isArray(value)) return [];
  // Migrate the original string-only shopping list without losing saved items.
  const items = value.map(item => typeof item === 'string' ? { text: item, checked: false } : item)
    .filter(item => item && typeof item.text === 'string' && item.text.trim())
    .map(item => ({ text: item.text.slice(0, 250), checked: item.checked === true }));
  return [...new Map(items.map(item => [normalize(item.text), item])).values()].slice(0, 300);
}

export function addShoppingIngredients(items, ingredients) {
  const result = items.map(item => ({ ...item }));
  const existing = new Set(result.map(item => normalize(item.text)));
  for (const text of ingredients) {
    const key = normalize(text);
    if (!existing.has(key)) { result.push({ text, checked: false }); existing.add(key); }
  }
  return result.slice(0, 300);
}

const publishedContentFields = ['slug', 'name', 'region', 'category', 'prep_minutes', 'difficulty', 'description', 'image_url', 'ingredients', 'steps'];
export function recipeContentSignature(row) {
  // Compare exact content in a fixed field order. Timestamps do not count as edits.
  return JSON.stringify(publishedContentFields.map(field => row?.[field] ?? null));
}

export function mergePublishedRecipes(localRecipes, rows, baseline = {}) {
  const merged = new Map(localRecipes.map(recipe => [recipe.id, recipe]));
  for (const row of rows || []) {
    if (!row || typeof row !== 'object') continue;
    const local = localRecipes.find(recipe => recipe.id === (row.slug || row.id));
    if (local && Object.hasOwn(baseline, row.slug) && recipeContentSignature(row) === recipeContentSignature(baseline[row.slug])) {
      continue; // Upgrade only the untouched original prototype to complete local content.
    }
    const published = normalizeRecipe(row, local);
    if (!published) continue;
    // The existing remote schema has no servings/tips fields. Do not attach stale
    // local quantities or advice after an editor changes a published recipe.
    if (local && Object.hasOwn(baseline, row.slug) && row.image_url === baseline[row.slug].image_url) {
      published.image = local.image;
      published.imageCredit = local.imageCredit;
    }
    published.servings = null;
    published.tip = '';
    merged.set(published.id, published);
  }
  return [...merged.values()];
}
