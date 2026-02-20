const express = require('express');
const cors    = require('cors');
const fs      = require('fs');
const path    = require('path');
const axios   = require('axios');
const multer  = require('multer');
const sharp   = require('sharp');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const DB_FILE     = path.join(__dirname, 'db.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
const PUBLIC_DIR  = path.join(__dirname, 'public');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use(express.static(PUBLIC_DIR));

const storage = multer.memoryStorage();
const upload  = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Apenas imagens'));
    cb(null, true);
  }
});

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      config: {
        storeName: 'GOAT Chopperia', storePhone: '',
        manychatApiKey: '', manychatFlowClientId: '', manychatFlowStoreId: '',
        zApiInstanceId: '', zApiToken: '',
        messageClient: 'Olá {{nome}}! ✅ Seu pedido foi recebido!\n\n📋 *Pedido:*\n{{itens}}\n\n💰 *Total: R$ {{total}}*\n\nEm breve entraremos em contato. Obrigado! 🙏',
        messageStore:  '🔔 *NOVO PEDIDO!*\n\n👤 {{nome}}\n📱 {{whatsapp}}\n\n📋 {{itens}}\n\n💰 R$ {{total}}\n🕐 {{hora}}'
      },
      categories: [
        { id: 1, name: 'Lanches',    emoji: '🍔', order: 1 },
        { id: 2, name: 'Bebidas',    emoji: '🥤', order: 2 },
        { id: 3, name: 'Sobremesas', emoji: '🍰', order: 3 }
      ],
      products: [
        { id: 1, categoryId: 1, name: 'X-Burguer', description: 'Pão, hambúrguer, queijo, alface e tomate', price: 18.90, image: '', available: true, order: 1 },
        { id: 2, categoryId: 1, name: 'X-Bacon',   description: 'Hambúrguer duplo, bacon crocante e queijo cheddar', price: 24.90, image: '', available: true, order: 2 },
        { id: 3, categoryId: 2, name: 'Coca-Cola 350ml', description: 'Gelada', price: 6.00, image: '', available: true, order: 1 },
        { id: 4, categoryId: 3, name: 'Brownie', description: 'Brownie de chocolate com sorvete de creme', price: 14.00, image: '', available: true, order: 1 }
      ],
      orders: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeDB(data) { fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2)); }

function deleteUploadedFile(url) {
  if (!url || !url.startsWith('/uploads/')) return;
  const fn = path.basename(url);
  if (!/^[\w-]+\.(webp|jpg|jpeg|png)$/.test(fn)) return;
  const fp = path.join(UPLOADS_DIR, fn);
  if (fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch(e){} }
}

// POST /api/upload  ->  { url: "/uploads/xxx.webp" }
app.post('/api/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhuma imagem' });
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.webp`;
    const dest     = path.join(UPLOADS_DIR, filename);
    await sharp(req.file.buffer)
      .resize(800, 600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(dest);
    res.json({ url: `/uploads/${filename}` });
  } catch (e) {
    console.error('Upload error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/upload', (req, res) => {
  deleteUploadedFile(req.body?.url);
  res.json({ success: true });
});

app.get('/api/config',  (req, res) => res.json(readDB().config));
app.put('/api/config',  (req, res) => { const db = readDB(); db.config = { ...db.config, ...req.body }; writeDB(db); res.json({ success: true }); });

app.get('/api/categories', (req, res) => res.json(readDB().categories.sort((a,b)=>(a.order||0)-(b.order||0))));
app.post('/api/categories', (req, res) => {
  const db = readDB(); const c = { id: Date.now(), order: db.categories.length+1, ...req.body };
  db.categories.push(c); writeDB(db); res.json(c);
});
app.put('/api/categories/:id', (req, res) => {
  const db = readDB(); const i = db.categories.findIndex(c=>c.id==req.params.id);
  if (i===-1) return res.status(404).json({ error: 'Not found' });
  db.categories[i] = { ...db.categories[i], ...req.body }; writeDB(db); res.json(db.categories[i]);
});
app.delete('/api/categories/:id', (req, res) => {
  const db = readDB(); db.categories = db.categories.filter(c=>c.id!=req.params.id); writeDB(db); res.json({ success: true });
});

app.get('/api/products', (req, res) => res.json(readDB().products.sort((a,b)=>(a.order||0)-(b.order||0))));
app.post('/api/products', (req, res) => {
  const db = readDB(); const p = { id: Date.now(), available: true, order: db.products.length+1, ...req.body };
  db.products.push(p); writeDB(db); res.json(p);
});
app.put('/api/products/:id', (req, res) => {
  const db = readDB(); const i = db.products.findIndex(p=>p.id==req.params.id);
  if (i===-1) return res.status(404).json({ error: 'Not found' });
  const oldImg = db.products[i].image;
  db.products[i] = { ...db.products[i], ...req.body }; writeDB(db);
  if (oldImg && oldImg !== req.body.image) deleteUploadedFile(oldImg);
  res.json(db.products[i]);
});
app.delete('/api/products/:id', (req, res) => {
  const db = readDB(); const i = db.products.findIndex(p=>p.id==req.params.id);
  if (i!==-1) deleteUploadedFile(db.products[i].image);
  db.products = db.products.filter(p=>p.id!=req.params.id); writeDB(db); res.json({ success: true });
});

app.get('/api/orders', (req, res) => res.json(readDB().orders.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt))));
app.put('/api/orders/:id/status', (req, res) => {
  const db = readDB(); const i = db.orders.findIndex(o=>o.id==req.params.id);
  if (i===-1) return res.status(404).json({ error: 'Not found' });
  db.orders[i].status = req.body.status; writeDB(db); res.json(db.orders[i]);
});

app.post('/api/orders', async (req, res) => {
  const db = readDB();
  const { customerName, customerPhone, items, notes } = req.body;
  if (!customerName || !customerPhone || !items?.length)
    return res.status(400).json({ error: 'Dados incompletos' });

  const total = items.reduce((s,i) => s + i.price*i.quantity, 0);
  const order = { id: Date.now(), customerName, customerPhone, items,
    notes: notes||'', total, status: 'pending', createdAt: new Date().toISOString() };
  db.orders.push(order); writeDB(db);

  const itensText = items.map(i=>`• ${i.name} x${i.quantity} — R$ ${(i.price*i.quantity).toFixed(2)}`).join('\n');
  const hora      = new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const totalFmt  = total.toFixed(2);
  const rep = t => t.replace(/{{nome}}/g,customerName).replace(/{{whatsapp}}/g,customerPhone)
                    .replace(/{{itens}}/g,itensText).replace(/{{total}}/g,totalFmt).replace(/{{hora}}/g,hora);
  const msgClient = rep(db.config.messageClient);
  const msgStore  = rep(db.config.messageStore);
  const errors    = [];

  if (db.config.manychatApiKey && db.config.manychatFlowClientId) {
    try {
      const sub = await axios.post('https://api.manychat.com/fb/subscriber/findByPhone',
        { phone: customerPhone }, { headers: { Authorization: `Bearer ${db.config.manychatApiKey}` } });
      const sid = sub.data?.data?.id;
      if (sid) {
        await axios.post('https://api.manychat.com/fb/sending/sendFlow',
          { subscriber_id: sid, flow_ns: db.config.manychatFlowClientId,
            data: { nome: customerName, itens: itensText, total: totalFmt } },
          { headers: { Authorization: `Bearer ${db.config.manychatApiKey}`, 'Content-Type': 'application/json' } });
      } else { errors.push('Cliente não encontrado no ManyChat.'); }
    } catch(e) { errors.push(`ManyChat: ${e.response?.data?.message||e.message}`); }
  }

  if (db.config.zApiInstanceId && db.config.zApiToken && db.config.storePhone) {
    try {
      await axios.post(
        `https://api.z-api.io/instances/${db.config.zApiInstanceId}/token/${db.config.zApiToken}/send-text`,
        { phone: db.config.storePhone, message: msgStore },
        { headers: { 'Content-Type': 'application/json' } });
    } catch(e) { errors.push(`Z-API: ${e.response?.data?.message||e.message}`); }
  }

  res.json({ success: true, order, warnings: errors.length ? errors : undefined,
             previewClient: msgClient, previewStore: msgStore });
});

app.get('/api/menu', (req, res) => {
  const db = readDB();
  res.json({
    storeName: db.config.storeName,
    categories: db.categories.sort((a,b)=>(a.order||0)-(b.order||0)),
    products: db.products.filter(p=>p.available).sort((a,b)=>(a.order||0)-(b.order||0))
  });
});

app.get('*', (req, res) => {
  const p = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(p)) res.sendFile(p);
  else res.status(404).send('Not found');
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`✅ Cardápio GOAT rodando em http://localhost:${PORT}`));
