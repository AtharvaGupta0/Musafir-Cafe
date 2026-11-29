const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const db = require('./db');

const DEFAULT_PORT = 3000;
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4'
};

function sendJSON(res, statusCode, data) {
  const jsonStr = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=UTF-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-cache'
  });
  res.end(jsonStr);
}

function handleAPI(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query || {};

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  // GET /api/categories
  if (pathname === '/api/categories' && req.method === 'GET') {
    try {
      const categories = db.getCategories();
      sendJSON(res, 200, { success: true, data: categories });
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // GET /api/menu (with optional ?category=..., ?search=..., ?featured=1)
  if (pathname === '/api/menu' && req.method === 'GET') {
    try {
      if (query.search) {
        const items = db.searchItems(query.search.trim());
        sendJSON(res, 200, { success: true, count: items.length, data: items });
      } else if (query.featured === '1' || query.featured === 'true') {
        const items = db.getFeaturedItems();
        sendJSON(res, 200, { success: true, count: items.length, data: items });
      } else if (query.category) {
        const items = db.getItemsByCategorySlug(query.category.trim());
        sendJSON(res, 200, { success: true, count: items.length, data: items });
      } else {
        const items = db.getAllItems();
        sendJSON(res, 200, { success: true, count: items.length, data: items });
      }
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // GET /api/menu/:categorySlug
  const menuCatMatch = pathname.match(/^\/api\/menu\/([a-zA-Z0-9_-]+)$/);
  if (menuCatMatch && req.method === 'GET') {
    try {
      const slug = menuCatMatch[1];
      const category = db.getCategoryBySlug(slug);
      const items = db.getItemsByCategorySlug(slug);
      sendJSON(res, 200, { success: true, category: category || null, count: items.length, data: items });
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // GET /api/items/:id
  const itemMatch = pathname.match(/^\/api\/items\/(\d+)$/);
  if (itemMatch && req.method === 'GET') {
    try {
      const item = db.getItemById(parseInt(itemMatch[1], 10));
      if (!item) {
        sendJSON(res, 404, { success: false, error: 'Item not found' });
      } else {
        sendJSON(res, 200, { success: true, data: item });
      }
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // POST /api/orders
  if (pathname === '/api/orders' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const orderRef = data.order_ref || 'MUS-' + Math.floor(1000 + Math.random() * 9000);
        const result = db.createOrder({
          order_ref: orderRef,
          customer_name: data.customer_name || 'Anonymous',
          phone: data.phone || '',
          order_type: data.order_type || 'delivery',
          address: data.address || '',
          table_number: data.table_number || '',
          notes: data.notes || '',
          items_json: typeof data.items === 'string' ? data.items : JSON.stringify(data.items || []),
          subtotal: parseInt(data.subtotal, 10) || 0,
          delivery_fee: parseInt(data.delivery_fee, 10) || 0,
          tax: parseInt(data.tax, 10) || 0,
          discount: parseInt(data.discount, 10) || 0,
          grand_total: parseInt(data.grand_total, 10) || 0,
          payment_method: data.payment_method || 'upi-qr',
          payment_utr: data.payment_utr || ''
        });
        sendJSON(res, 201, { success: true, order_id: result.lastInsertRowid, order_ref: orderRef });
      } catch (err) {
        sendJSON(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // POST /api/reservations
  if (pathname === '/api/reservations' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const resRef = data.res_ref || 'RES-' + Math.floor(1000 + Math.random() * 9000);
        const result = db.createReservation({
          res_ref: resRef,
          name: data.name || '',
          phone: data.phone || '',
          guests: parseInt(data.guests, 10) || 2,
          date: data.date || '',
          time: data.time || '',
          seating_area: data.seating_area || '',
          requests: data.requests || '',
          advance_fee: parseInt(data.advance_fee, 10) || 500
        });
        sendJSON(res, 201, { success: true, reservation_id: result.lastInsertRowid, res_ref: resRef });
      } catch (err) {
        sendJSON(res, 400, { success: false, error: err.message });
      }
    });
    return;
  }

  // GET /api/stats
  if (pathname === '/api/stats' && req.method === 'GET') {
    try {
      const categories = db.getCategories();
      const allItems = db.getAllItems();
      sendJSON(res, 200, {
        success: true,
        stats: {
          categories_count: categories.length,
          items_count: allItems.length,
          categories: categories.map(c => ({ name: c.name, slug: c.slug, count: c.item_count }))
        }
      });
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
    return;
  }

  sendJSON(res, 404, { success: false, error: 'API route not found' });
}

function serveFile(req, res) {
  const parsedUrl = url.parse(req.url, true);
  let pathname = decodeURIComponent(parsedUrl.pathname);

  // If request begins with /api/, route to handleAPI
  if (pathname.startsWith('/api/')) {
    handleAPI(req, res, parsedUrl);
    return;
  }

  if (pathname === '/') {
    pathname = '/index.html';
  }

  // Prevent directory traversal
  const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    const headers = {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Access-Control-Allow-Origin': '*'
    };

    if (ext === '.jpg' || ext === '.png' || ext === '.avif' || ext === '.webp') {
      headers['Cache-Control'] = 'public, max-age=86400, immutable';
    } else {
      headers['Cache-Control'] = 'no-cache';
    }

    res.writeHead(200, headers);
    const readStream = fs.createReadStream(filePath);
    readStream.pipe(res);
  });
}

function startServer(port) {
  const server = http.createServer(serveFile);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} in use, trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err);
    }
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`====================================================`);
    console.log(`🚀 MUSAFIR CAFÉ SERVER WITH SQLITE DATABASE RUNNING`);
    console.log(`👉 Localhost Link: http://localhost:${port}/`);
    console.log(`👉 Alternative:    http://127.0.0.1:${port}/`);
    console.log(`👉 API Categories: http://localhost:${port}/api/categories`);
    console.log(`👉 API Menu:       http://localhost:${port}/api/menu`);
    console.log(`====================================================`);
  });
}

startServer(DEFAULT_PORT);
