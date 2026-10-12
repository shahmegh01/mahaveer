// API tests. They need a throwaway local PostgreSQL database, because they wipe the tables:
//
//   TEST_DATABASE_URL="postgresql://USER@localhost:5432/mayur_test?sslmode=disable" npm test
//
// Emails and Cloudinary uploads are replaced with fakes, so nothing leaves the machine.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TEST_DB = process.env.TEST_DATABASE_URL;
const ROOT = path.join(__dirname, '..');
const TOKEN = 'test-token-123';

if (!TEST_DB) {
  test('API tests', { skip: 'set TEST_DATABASE_URL to run them' }, () => {});
  return;
}
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(TEST_DB)) {
  throw new Error('TEST_DATABASE_URL must point at localhost: these tests delete every row.');
}

process.env.DATABASE_URL = TEST_DB;

// --- Fakes for email and image upload ---
const sentMails = [];
let mailFails = false;
require('nodemailer').createTransport = () => ({
  sendMail: async (mail) => {
    if (mailFails) throw new Error('SMTP is down');
    sentMails.push(mail);
  },
});

let uploads = 0;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
CloudinaryStorage.prototype._handleFile = (req, file, cb) => {
  uploads++;
  file.stream.resume();
  file.stream.on('end', () => cb(null, { path: 'https://images.test/fake.jpg', filename: 'fake' }));
};

// Start the API with a given admin configuration. The admin values are read when
// routes.js loads, so it is reloaded each time.
function startApp(adminEnv) {
  for (const key of ['ADMIN_USERNAME', 'ADMIN_PASSWORD', 'ADMIN_TOKEN']) {
    // '' rather than delete, so a developer's .env cannot fill the value back in
    process.env[key] = adminEnv[key] || '';
  }
  delete require.cache[require.resolve('../routes')];
  delete require.cache[require.resolve('../server')];
  const { app } = require('../server');
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}/api` }));
  });
}

let server, base, pool;
const admin = { Authorization: `Bearer ${TOKEN}` };

async function call(method, route, { body, headers } = {}, baseUrl = base) {
  const isForm = body instanceof FormData;
  const res = await fetch(baseUrl + route, {
    method,
    headers: { ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body && !isForm ? JSON.stringify(body) : body,
  });
  return { status: res.status, data: await res.json() };
}

function productForm(fields, withFile = true) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (withFile) form.append('imageFile', new Blob(['fake image bytes'], { type: 'image/jpeg' }), 'photo.jpg');
  return form;
}

before(async () => {
  execFileSync(process.execPath, ['migrate.js'], { cwd: ROOT, env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
  pool = require('../db');
  await pool.query('TRUNCATE queries, contact_messages, categories, products RESTART IDENTITY');
  ({ server, base } = await startApp({ ADMIN_USERNAME: 'owner', ADMIN_PASSWORD: 'correct-password', ADMIN_TOKEN: TOKEN }));
});

after(async () => {
  server.close();
  await pool.end();
});

test('health check', async () => {
  const { status, data } = await call('GET', '/health');
  assert.equal(status, 200);
  assert.equal(data.status, 'ok');
});

test('product query is saved and emailed', async () => {
  sentMails.length = 0;
  const { status, data } = await call('POST', '/queries', {
    body: { name: 'Asha', phone: '9876543210', product_name: 'Handwash', message: 'Price for 5L?' },
  });
  assert.equal(status, 201);
  assert.equal(data.success, true);
  assert.equal(sentMails.length, 1);
  const rows = await pool.query("SELECT * FROM queries WHERE name = 'Asha'");
  assert.equal(rows.rowCount, 1);
});

test('customer text is escaped in the email', async () => {
  sentMails.length = 0;
  await call('POST', '/queries', {
    body: { name: '<script>alert(1)</script>', phone: '9876543210', message: '<img src=x onerror=alert(2)>\nsecond line' },
  });
  const html = sentMails[0].html;
  assert.ok(!html.includes('<script>alert(1)'), 'name must not be raw HTML');
  assert.ok(!html.includes('<img src=x'), 'message must not be raw HTML');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('<br>second line'), 'line breaks are kept');
});

test('query validation', async () => {
  const bad = [
    { phone: '9876543210', message: 'hi' },
    { name: 'A', phone: '12345', message: 'hi' },
    { name: 'A', phone: '98765 43210', message: 'hi' },
    { name: { $ne: '' }, phone: '9876543210', message: 'hi' },
    { name: 'A', phone: '9876543210', message: 'x'.repeat(2001) },
  ];
  for (const body of bad) {
    const { status, data } = await call('POST', '/queries', { body });
    assert.equal(status, 400, JSON.stringify(body).slice(0, 80));
    assert.ok(data.error);
  }
});

test('a failed email is reported, not shown as success', async () => {
  mailFails = true;
  try {
    const query = await call('POST', '/queries', { body: { name: 'Ravi', phone: '9876543210', message: 'hello' } });
    assert.equal(query.status, 502);
    assert.match(query.data.error, /call or WhatsApp/);
    const contact = await call('POST', '/contact', {
      body: { name: 'Ravi', email: 'ravi@example.com', phone: '9876543210', message: 'hello' },
    });
    assert.equal(contact.status, 502);
  } finally {
    mailFails = false;
  }
});

test('contact form validation and success', async () => {
  const valid = { name: 'Meera', email: 'meera@example.com', phone: '9876543210', subject: 'Bulk Order', message: 'Need 200 units' };
  assert.equal((await call('POST', '/contact', { body: { ...valid, email: 'not-an-email' } })).status, 400);
  assert.equal((await call('POST', '/contact', { body: { ...valid, phone: '123' } })).status, 400);
  assert.equal((await call('POST', '/contact', { body: { ...valid, message: '' } })).status, 400);
  sentMails.length = 0;
  const ok = await call('POST', '/contact', { body: valid });
  assert.equal(ok.status, 201);
  assert.equal(sentMails.length, 1);
});

test('login', async () => {
  assert.equal((await call('POST', '/login', { body: { username: 'owner', password: 'wrong' } })).status, 401);
  assert.equal((await call('POST', '/login', { body: {} })).status, 401);
  const ok = await call('POST', '/login', { body: { username: 'owner', password: 'correct-password' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.token, TOKEN);
});

test('verify needs the right token', async () => {
  assert.equal((await call('GET', '/verify')).status, 401);
  assert.equal((await call('GET', '/verify', { headers: { Authorization: 'Bearer nope' } })).status, 401);
  assert.equal((await call('GET', '/verify', { headers: admin })).status, 200);
});

test('nobody is admin when the admin settings are missing', async () => {
  const unset = await startApp({});
  try {
    for (const token of ['undefined', '', 'null']) {
      const res = await call('GET', '/verify', { headers: { Authorization: `Bearer ${token}` } }, unset.base);
      assert.equal(res.status, 401, `Bearer ${token}`);
    }
    assert.equal((await call('POST', '/login', { body: {} }, unset.base)).status, 401);
    assert.equal((await call('POST', '/login', { body: { username: '', password: '' } }, unset.base)).status, 401);
    const add = await call('POST', '/categories', { body: { name: 'Sneaky' }, headers: { Authorization: 'Bearer undefined' } }, unset.base);
    assert.equal(add.status, 401);
  } finally {
    unset.server.close();
  }
});

test('categories: admin only, no duplicates', async () => {
  assert.equal((await call('POST', '/categories', { body: { name: 'Floor Care' } })).status, 401);
  assert.equal((await call('POST', '/categories', { body: { name: '  ' }, headers: admin })).status, 400);
  assert.equal((await call('POST', '/categories', { body: { name: 'Floor Care' }, headers: admin })).status, 201);
  const dup = await call('POST', '/categories', { body: { name: 'Floor Care' }, headers: admin });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.error, 'Category already exists');
  const list = await call('GET', '/categories');
  assert.deepEqual(list.data.map((c) => c.name), ['Floor Care']);
});

test('an upload without admin rights never reaches Cloudinary', async () => {
  uploads = 0;
  const fields = { name: 'Free upload', category: 'Floor Care', features: '[]', packs: '[]' };
  assert.equal((await call('POST', '/products', { body: productForm(fields) })).status, 401);
  assert.equal((await call('POST', '/products', { body: productForm(fields), headers: { Authorization: 'Bearer nope' } })).status, 401);
  assert.equal(uploads, 0);
});

test('products: add, validate, list, delete', async () => {
  uploads = 0;
  const fields = {
    name: 'Floor Cleaner',
    category: 'Floor Care',
    description: 'Line one\nLine two',
    gradient: 'from-blue-400 to-indigo-600',
    features: JSON.stringify(['Kills germs', 'Fresh smell']),
    packs: JSON.stringify([{ size: '1L' }, { size: '5L' }]),
  };
  assert.equal((await call('POST', '/products', { body: productForm(fields), headers: admin })).status, 201);
  assert.equal(uploads, 1);

  assert.equal((await call('POST', '/products', { body: productForm({ ...fields, name: '' }, false), headers: admin })).status, 400);
  assert.equal((await call('POST', '/products', { body: productForm({ ...fields, features: 'not json' }, false), headers: admin })).status, 400);
  assert.equal((await call('POST', '/products', { body: productForm({ ...fields, packs: '"1L"' }, false), headers: admin })).status, 400);

  const list = await call('GET', '/products');
  assert.equal(list.data.length, 1);
  const product = list.data[0];
  assert.equal(product.image, 'https://images.test/fake.jpg');
  assert.deepEqual(product.features, ['Kills germs', 'Fresh smell']);
  assert.deepEqual(product.packs, [{ size: '1L' }, { size: '5L' }]);

  assert.equal((await call('DELETE', `/products/${product.id}`)).status, 401);
  assert.equal((await call('DELETE', '/products/abc', { headers: admin })).status, 400);
  assert.equal((await call('DELETE', `/products/${product.id}`, { headers: admin })).status, 200);
  assert.equal((await call('GET', '/products')).data.length, 0);
});

test('products can be edited, keeping the image unless a new one is sent', async () => {
  await call('POST', '/categories', { body: { name: 'Edit Cat' }, headers: admin });
  const fields = { name: 'Before', category: 'Edit Cat', description: 'Old text', features: '["a"]', packs: '[{"size":"1L"}]' };
  await call('POST', '/products', { body: productForm({ ...fields, image: '/old.jpg' }, false), headers: admin });
  const product = (await call('GET', '/products')).data.find((p) => p.name === 'Before');

  uploads = 0;
  const changed = { ...fields, name: 'After', description: 'New text', features: '["a","b"]' };
  assert.equal((await call('PUT', `/products/${product.id}`, { body: productForm(changed) })).status, 401);
  assert.equal(uploads, 0, 'no upload without admin rights');
  assert.equal((await call('PUT', '/products/abc', { body: productForm(changed), headers: admin })).status, 400);
  assert.equal(uploads, 0, 'no upload for a bad id');
  assert.equal((await call('PUT', '/products/999999', { body: productForm(changed, false), headers: admin })).status, 404);
  assert.equal((await call('PUT', `/products/${product.id}`, { body: productForm({ ...changed, name: '' }, false), headers: admin })).status, 400);

  // no new image: text changes, image stays
  assert.equal((await call('PUT', `/products/${product.id}`, { body: productForm(changed, false), headers: admin })).status, 200);
  let saved = (await call('GET', '/products')).data.find((p) => p.id === product.id);
  assert.equal(saved.name, 'After');
  assert.equal(saved.description, 'New text');
  assert.deepEqual(saved.features, ['a', 'b']);
  assert.equal(saved.image, '/old.jpg');

  // new image: replaced
  assert.equal((await call('PUT', `/products/${product.id}`, { body: productForm(changed), headers: admin })).status, 200);
  saved = (await call('GET', '/products')).data.find((p) => p.id === product.id);
  assert.equal(saved.image, 'https://images.test/fake.jpg');
  assert.equal(uploads, 1);
});

test('renaming a category moves its products along', async () => {
  await call('POST', '/categories', { body: { name: 'Other Cat' }, headers: admin });
  const cats = (await call('GET', '/categories')).data;
  const editCat = cats.find((c) => c.name === 'Edit Cat');

  assert.equal((await call('PUT', `/categories/${editCat.id}`, { body: { name: 'Renamed' } })).status, 401);
  assert.equal((await call('PUT', `/categories/${editCat.id}`, { body: { name: ' ' }, headers: admin })).status, 400);
  assert.equal((await call('PUT', '/categories/999999', { body: { name: 'X' }, headers: admin })).status, 404);
  const clash = await call('PUT', `/categories/${editCat.id}`, { body: { name: 'Other Cat' }, headers: admin });
  assert.equal(clash.status, 409);
  // the failed rename must not have touched the products
  assert.equal((await call('GET', '/products')).data.filter((p) => p.category === 'Edit Cat').length, 1);

  assert.equal((await call('PUT', `/categories/${editCat.id}`, { body: { name: 'Renamed' }, headers: admin })).status, 200);
  const names = (await call('GET', '/categories')).data.map((c) => c.name);
  assert.ok(names.includes('Renamed') && !names.includes('Edit Cat'));
  const products = (await call('GET', '/products')).data;
  assert.equal(products.filter((p) => p.category === 'Renamed').length, 1);
  assert.equal(products.filter((p) => p.category === 'Edit Cat').length, 0);

  // tidy up so the next test starts from a single category
  for (const c of (await call('GET', '/categories')).data) {
    if (c.name !== 'Floor Care') await call('DELETE', `/categories/${c.id}`, { headers: admin });
  }
});

test('deleting a category removes its products', async () => {
  const fields = { name: 'Phenyl', category: 'Floor Care', features: '[]', packs: '[]' };
  await call('POST', '/products', { body: productForm(fields, false), headers: admin });
  const category = (await call('GET', '/categories')).data[0];

  assert.equal((await call('DELETE', `/categories/${category.id}`)).status, 401);
  assert.equal((await call('DELETE', '/categories/1;drop', { headers: admin })).status, 400);
  assert.equal((await call('DELETE', `/categories/${category.id}`, { headers: admin })).status, 200);
  assert.equal((await call('GET', '/categories')).data.length, 0);
  assert.equal((await call('GET', '/products')).data.length, 0);
});

test('unknown origins get no CORS permission', async () => {
  const res = await fetch(`${base}/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  const ok = await fetch(`${base}/health`, { headers: { Origin: 'https://maydx.netlify.app' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://maydx.netlify.app');
});
