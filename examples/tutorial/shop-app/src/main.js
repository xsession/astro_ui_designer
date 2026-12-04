// The whole interface is built here at runtime, so a static source import
// only sees an empty <div id="app">. Import Rendered UI captures it instead.
import t from './strings.js';

const products = [
  { name: 'Ethiopia Guji', notes: 'Peach, jasmine, honey', price: '12.50 €' },
  { name: 'Colombia Huila', notes: 'Cherry, cocoa, caramel', price: '11.00 €' },
  { name: 'Kenya Nyeri', notes: 'Blackcurrant, grapefruit', price: '14.00 €' },
];

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const app = document.getElementById('app');
const header = el('header', 'topbar');
header.append(el('strong', 'logo', t['shop.title']), el('button', 'cart-button', t['shop.cart']));
const hero = el('section', 'intro');
hero.append(el('h1', 'intro-title', t['shop.title']), el('p', 'intro-tagline', t['shop.tagline']));
const grid = el('main', 'product-grid');
for (const p of products) {
  const card = el('article', 'product-card');
  card.append(el('h2', 'product-name', p.name), el('p', 'product-notes', p.notes), el('span', 'product-price', p.price), el('button', 'add-button', t['product.add']));
  grid.append(card);
}
app.append(header, hero, grid, el('footer', 'shop-footer', t['footer.note']));
