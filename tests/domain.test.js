import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { recipes as seed } from '../src/data/recipes.js';
import { publishedBaseline } from '../src/data/published-baseline.js';
import { normalize, searchRecipes, matchIngredients, parseIngredients, sortRecipes, escapeHTML, safeImageURL, normalizeRecipe, safeRead, sanitizeShopping, addShoppingIngredients, mergePublishedRecipes } from '../src/lib/domain.js';

const recipes = [
  { id: 'a', name: 'Nasi Goreng', region: 'Jawa', category: 'Makanan utama', time: 20, description: 'Menu rumahan', ingredients: ['2 porsi nasi', '2 butir telur'] },
  { id: 'b', name: 'Ketoprak', region: 'Jakarta', category: 'Tradisional', time: 25, description: 'Cerita nasi dari dapur', ingredients: ['tahu', 'bihun'] },
  { id: 'c', name: 'Telur Dadar', region: 'Jawa', category: 'Makanan utama', time: 10, description: 'Lauk cepat', ingredients: ['telur', 'bawang putih'] },
];

test('search combines multiple words across recipe fields and respects category', () => {
  assert.deepEqual(searchRecipes(recipes, 'JAWA telur', 'Makanan utama').map(recipe => recipe.id), ['a', 'c']);
  assert.equal(searchRecipes(recipes, 'telur', 'Tradisional').length, 0);
  assert.equal(searchRecipes(recipes, '   ').length, 3);
});

test('normalization handles whitespace, accents, and non-string input', () => {
  assert.equal(normalize('  SATÉ  '), 'sate');
  assert.equal(normalize(45), '45');
});

test('pantry de-duplicates ingredients and ranks by number of actual ingredient matches', () => {
  const matched = matchIngredients(recipes, 'nasi, TELUR; nasi\n bawang putih');
  assert.deepEqual(parseIngredients('nasi, TELUR; nasi\n bawang putih'), ['nasi', 'telur', 'bawang putih']);
  assert.deepEqual(matched.map(recipe => recipe.id), ['c', 'a']);
  assert.equal(matched[1].matchCount, 2);
  assert.equal(matched[1].matchRate, 2 / 3);
  assert.equal(matchIngredients(recipes, '  , ; ').length, 0);
  assert.equal(matchIngredients(recipes, 'dapur').length, 0, 'description must not produce a false ingredient match');
});

test('sorting copies rather than mutating the published catalogue', () => {
  assert.deepEqual(sortRecipes(recipes, 'time').map(recipe => recipe.id), ['c', 'a', 'b']);
  assert.deepEqual(sortRecipes(recipes, 'name').map(recipe => recipe.id), ['b', 'a', 'c']);
  assert.deepEqual(recipes.map(recipe => recipe.id), ['a', 'b', 'c']);
});

test('all interpolated HTML characters are escaped', () => {
  assert.equal(escapeHTML('<script>"x" & \'y\'</script>'), '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
});

test('image URLs accept local/HTTPS images and reject executable or mixed-content URLs', () => {
  assert.equal(safeImageURL('/images/food.jpg'), '/images/food.jpg');
  assert.equal(safeImageURL('https://example.com/food.jpg'), 'https://example.com/food.jpg');
  for (const value of ['javascript:alert(1)', 'data:image/svg+xml,<svg>', '//example.com/a', 'http://example.com/a', '/\\example.com/a', null]) {
    assert.equal(safeImageURL(value, '/fallback.jpg'), '/fallback.jpg');
  }
});

test('malformed remote rows are rejected without breaking local catalogue', () => {
  assert.equal(normalizeRecipe(null), null);
  assert.equal(normalizeRecipe({ id: 'bad', name: 'Broken', ingredients: {}, steps: [] }), null);
  const result = normalizeRecipe({ id: 'database-id', slug: 'recipe', name: 'Remote', ingredients: ['telur', 5], steps: ['Masak', null], prep_minutes: -1, image_url: 'javascript:bad' });
  assert.equal(result.id, 'recipe');
  assert.deepEqual(result.ingredients, ['telur']);
  assert.deepEqual(result.steps, ['Masak']);
  assert.equal(result.time, 30);
  assert.equal(result.image, '/images/nasi-goreng.jpg');
});

test('blocked, corrupted, and wrong-schema browser storage safely fall back', () => {
  assert.deepEqual(safeRead(null, 'x', []), []);
  assert.deepEqual(safeRead({ getItem: () => { throw new Error('blocked'); } }, 'x', []), []);
  assert.deepEqual(safeRead({ getItem: () => '{broken' }, 'x', []), []);
  assert.deepEqual(safeRead({ getItem: () => '{"a":1}' }, 'x', [], Array.isArray), []);
  assert.deepEqual(safeRead({ getItem: () => '["saved"]' }, 'x', [], Array.isArray), ['saved']);
});

test('existing string shopping lists migrate without losing checked state or allowing invalid entries', () => {
  assert.deepEqual(sanitizeShopping(['Telur', { text: 'telur', checked: true }, null, {}, { text: 'Nasi', checked: false }]), [{ text: 'telur', checked: true }, { text: 'Nasi', checked: false }]);
  assert.deepEqual(sanitizeShopping({}), []);
});

test('adding recipe ingredients preserves completed items and avoids duplicates', () => {
  const current = [{ text: 'Telur', checked: true }];
  assert.deepEqual(addShoppingIngredients(current, ['telur', 'Nasi']), [{ text: 'Telur', checked: true }, { text: 'Nasi', checked: false }]);
  assert.equal(current.length, 1);
});

test('every bundled recipe has complete instructions and a local photo', () => {
  assert.equal(new Set(seed.map(recipe => recipe.id)).size, seed.length);
  for (const recipe of seed) {
    assert.ok(recipe.ingredients.length >= 5, recipe.id);
    assert.ok(recipe.steps.length >= 4, recipe.id);
    assert.ok(recipe.servings > 0 && recipe.time > 0, recipe.id);
    assert.ok(existsSync(new URL(`../public${recipe.image}`, import.meta.url)), `${recipe.id}: missing local image`);
  }
});


test('unchanged original published prototype upgrades to the complete bundled recipe', () => {
  const merged = mergePublishedRecipes(seed, Object.values(publishedBaseline), publishedBaseline);
  assert.deepEqual(merged, seed);
  assert.ok(merged.find(recipe => recipe.id === 'nasi-goreng').ingredients.length > publishedBaseline['nasi-goreng'].ingredients.length);
});

test('a later same-slug edit remains authoritative, including its image and instructions', () => {
  const changed = { ...publishedBaseline['nasi-goreng'], name: 'Nasi Goreng Edisi Baru', ingredients: ['250 g nasi', '2 telur'], steps: ['Langkah baru dari editor'], image_url: 'https://example.com/new-photo.jpg' };
  const updated = mergePublishedRecipes(seed, [changed], publishedBaseline).find(recipe => recipe.id === 'nasi-goreng');
  assert.equal(updated.name, changed.name);
  assert.deepEqual(updated.ingredients, changed.ingredients);
  assert.deepEqual(updated.steps, changed.steps);
  assert.equal(updated.image, changed.image_url);
  assert.equal(updated.servings, null, 'do not reuse local serving quantities for changed ingredients');
  assert.equal(updated.tip, '', 'do not reuse a potentially stale cooking tip');
});

test('valid new published slugs extend the collection without replacing local entries', () => {
  const row = { ...publishedBaseline['nasi-goreng'], slug: 'resep-baru', name: 'Resep Baru' };
  const merged = mergePublishedRecipes(seed, [row, { slug: 'broken', name: 'Bad' }], publishedBaseline);
  assert.equal(merged.length, seed.length + 1);
  assert.equal(merged.at(-1).name, 'Resep Baru');
  assert.equal(merged[0], seed[0]);
});
