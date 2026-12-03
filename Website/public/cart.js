/**
 * Musafir Café - Universal Shared Cart & Swiggy-Style Quantity Engine
 * Dynamically provides Swiggy-like (+ ADD) and (- 1 +) selectors on dish cards,
 * full localStorage synchronization across all pages, live floating cart drawer,
 * and responsive table reservation links.
 */
(function() {
  const STORAGE_KEY = 'musafir_cart';
  const OWNER_WHATSAPP = '919119882669';

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function sanitizeCart(raw) {
    if (!Array.isArray(raw)) return [];
    const clean = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 160) : '';
      if (!name) continue;
      const qty = Math.min(50, Math.max(0, Math.floor(Number(item.qty) || 0)));
      if (qty <= 0) continue;
      const price = Math.max(0, Math.floor(Number(item.price) || 0));
      const category = typeof item.category === 'string' ? item.category.trim().slice(0, 80) : 'Specialty Dish';
      const image = typeof item.image === 'string' && (/^(\/|images\/|https?:\/\/)/i.test(item.image.trim())) ? item.image.trim() : '';
      clean.push({
        id: Number(item.id) || (Date.now() + Math.floor(Math.random() * 1000)),
        name,
        price,
        qty,
        category: category || 'Specialty Dish',
        image
      });
    }
    return clean;
  }

  const MusafirCart = {
    getCart: function() {
      try {
        const data = localStorage.getItem(STORAGE_KEY);
        if (!data) return [];
        const parsed = JSON.parse(data);
        return sanitizeCart(parsed);
      } catch (e) {
        console.error('Failed to parse musafir_cart:', e);
        return [];
      }
    },

    saveCart: function(cart) {
      try {
        const clean = sanitizeCart(cart);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        window.dispatchEvent(new CustomEvent('musafir_cart_change', { detail: { cart: clean } }));
        this.updateAllUI();
      } catch (e) {
        console.error('Failed to save musafir_cart:', e);
      }
    },

    syncPricesFromServer: async function() {
      try {
        const res = await fetch('/api/menu');
        if (!res.ok) return;
        const payload = await res.json();
        const items = Array.isArray(payload.data) ? payload.data : [];
        if (items.length === 0) return;

        const priceMap = new Map();
        for (const p of items) {
          if (p && typeof p.name === 'string') {
            priceMap.set(p.name.trim().toLowerCase(), {
              name: p.name,
              price: Math.round(Number(p.price_cents) / 100),
              category: p.category_name || ''
            });
          }
        }

        const cart = this.getCart();
        let changed = false;
        for (const item of cart) {
          const match = priceMap.get(item.name.trim().toLowerCase());
          if (match && item.price !== match.price) {
            item.price = match.price;
            item.name = match.name;
            if (match.category) item.category = match.category;
            changed = true;
          }
        }
        if (changed) {
          this.saveCart(cart);
        }
      } catch (e) {
        // Non-blocking: server /api/orders still enforces authoritative prices
      }
    },

    getItem: function(name) {
      if (!name) return null;
      const clean = name.trim().toLowerCase();
      const cart = this.getCart();
      return cart.find(item => item.name && item.name.trim().toLowerCase() === clean) || null;
    },

    getQty: function(name) {
      const item = this.getItem(name);
      return item ? item.qty : 0;
    },

    setQty: function(name, price, qty, category, image) {
      if (!name) return;
      let cart = this.getCart();
      const clean = name.trim();
      const cleanLower = clean.toLowerCase();
      const existingIndex = cart.findIndex(item => item.name && item.name.trim().toLowerCase() === cleanLower);

      if (qty <= 0) {
        if (existingIndex !== -1) {
          cart.splice(existingIndex, 1);
        }
      } else {
        const itemPrice = parseInt(price, 10) || (existingIndex !== -1 ? cart[existingIndex].price : 0);
        if (existingIndex !== -1) {
          cart[existingIndex].qty = qty;
          if (itemPrice > 0) cart[existingIndex].price = itemPrice;
          if (category) cart[existingIndex].category = category;
          if (image) cart[existingIndex].image = image;
        } else {
          cart.push({
            id: Date.now() + Math.floor(Math.random() * 1000),
            name: clean,
            price: itemPrice,
            qty: qty,
            category: category || 'Specialty Dish',
            image: image || ''
          });
        }
      }

      this.saveCart(cart);
    },

    add: function(name, price, category, image) {
      const item = this.getItem(name);
      const currentQty = item ? item.qty : 0;
      const effectivePrice = price || (item ? item.price : 0);
      this.setQty(name, effectivePrice, currentQty + 1, category, image);
    },

    minus: function(name) {
      const item = this.getItem(name);
      if (item && item.qty > 0) {
        this.setQty(name, item.price, item.qty - 1, item.category, item.image);
      }
    },

    clear: function() {
      localStorage.removeItem(STORAGE_KEY);
      this.saveCart([]);
    },

    getTotalCount: function() {
      return this.getCart().reduce((sum, item) => sum + (item.qty || 0), 0);
    },

    getTotalPrice: function() {
      return this.getCart().reduce((sum, item) => sum + ((item.price || 0) * (item.qty || 0)), 0);
    },

    /**
     * Swiggy-Style Action Slot Renderer:
     * - When qty === 0: Shows [+ ADD] button with amber border
     * - When qty > 0: Transforms into interactive (- qty +) pill with instant updates
     */
    renderActionSlot: function(slotEl) {
      const name = slotEl.getAttribute('data-dish-name') || '';
      const price = parseInt(slotEl.getAttribute('data-dish-price') || '0', 10);
      const category = slotEl.getAttribute('data-dish-category') || '';
      const image = slotEl.getAttribute('data-dish-image') || '';

      if (!name) return;

      const qty = this.getQty(name);

      if (qty <= 0) {
        // Swiggy-style "+ ADD" button (safe DOM construction)
        slotEl.textContent = '';
        const addBtn = createEl(
          'button',
          'musafir-add-btn group/btn inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg border-2 border-[#ffbf70] text-[#ffbf70] bg-[#18130f] hover:bg-[#ffbf70] hover:text-[#120e0b] font-bold text-xs uppercase tracking-wider transition-all shadow-sm active:scale-95'
        );
        addBtn.type = 'button';
        addBtn.appendChild(createEl('span', 'text-base font-bold leading-none', '+'));
        addBtn.appendChild(createEl('span', '', 'ADD'));
        addBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.add(name, price, category, image);
          this.showToast(`Added "${name}" to cart (Qty: 1)`);
        });
        slotEl.appendChild(addBtn);
      } else {
        // Swiggy-style "(- count +)" selector (safe DOM construction)
        slotEl.textContent = '';
        const ctrl = createEl(
          'div',
          'musafir-qty-ctrl inline-flex items-center bg-[#ffbf70] text-[#120e0b] rounded-lg shadow-md border-2 border-[#ffbf70] overflow-hidden select-none font-bold'
        );
        const minusBtn = createEl(
          'button',
          'musafir-minus-btn px-2.5 sm:px-3 py-1 hover:bg-[#e0a458] active:bg-[#c86d51] active:text-white transition-colors text-sm sm:text-base font-bold flex items-center justify-center leading-none',
          '−'
        );
        minusBtn.type = 'button';
        minusBtn.title = 'Decrease';
        minusBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.minus(name);
        });

        const qtyVal = createEl(
          'span',
          'musafir-qty-val px-2 sm:px-2.5 py-1 text-xs sm:text-sm font-mono font-bold leading-none min-w-[20px] text-center',
          qty
        );

        const plusBtn = createEl(
          'button',
          'musafir-plus-btn px-2.5 sm:px-3 py-1 hover:bg-[#e0a458] active:bg-[#c86d51] active:text-white transition-colors text-sm sm:text-base font-bold flex items-center justify-center leading-none',
          '+'
        );
        plusBtn.type = 'button';
        plusBtn.title = 'Increase';
        plusBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.add(name, price, category, image);
        });

        ctrl.appendChild(minusBtn);
        ctrl.appendChild(qtyVal);
        ctrl.appendChild(plusBtn);
        slotEl.appendChild(ctrl);
      }
    },

    updateAllUI: function() {
      // 1. Update all action slots on page
      document.querySelectorAll('.musafir-action-slot').forEach(slot => {
        this.renderActionSlot(slot);
      });

      // 2. Update all badge counters in headers/navbars
      const totalCount = this.getTotalCount();
      const totalPrice = this.getTotalPrice();

      document.querySelectorAll('.musafir-cart-count, [data-cart-count]').forEach(badge => {
        badge.textContent = totalCount;
        if (totalCount > 0) {
          badge.classList.remove('hidden');
        }
      });

      // 3. Update or render the sticky floating cart summary bar (Swiggy view cart bar)
      this.updateFloatingCart(totalCount, totalPrice);
    },

    updateFloatingCart: function(totalCount, totalPrice) {
      // Do not display floating cart on order.html itself to prevent duplication
      if (window.location.pathname.endsWith('order.html')) return;

      let floatingEl = document.getElementById('musafir-floating-cart');

      if (totalCount <= 0) {
        if (floatingEl) floatingEl.remove();
        return;
      }

      if (!floatingEl) {
        floatingEl = document.createElement('div');
        floatingEl.id = 'musafir-floating-cart';
        floatingEl.className = 'fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-50 bg-[#1a1410]/95 backdrop-blur-md border border-[#ffbf70]/40 rounded-2xl p-3 sm:p-4 shadow-[0_12px_40px_rgba(0,0,0,0.7)] flex items-center justify-between gap-3 text-white transition-all transform animate-in slide-in-from-bottom duration-300';
        document.body.appendChild(floatingEl);
      }

      floatingEl.textContent = '';
      const leftWrap = createEl('div', 'flex items-center gap-2.5 sm:gap-3 min-w-0');
      const iconBox = createEl('div', 'w-10 h-10 rounded-xl bg-[#ffbf70] text-[#120e0b] flex items-center justify-center font-bold font-mono text-base shadow-sm shrink-0');
      iconBox.appendChild(createEl('span', 'material-symbols-outlined text-[22px]', 'shopping_bag'));
      leftWrap.appendChild(iconBox);

      const textCol = createEl('div', 'flex flex-col min-w-0');
      const topRow = createEl('div', 'flex items-center gap-1.5');
      topRow.appendChild(createEl('span', 'font-bold text-xs sm:text-sm text-[#ffbf70] whitespace-nowrap', `${totalCount} ${totalCount === 1 ? 'Dish' : 'Dishes'}`));
      topRow.appendChild(createEl('span', 'text-xs text-stone-500', '•'));
      topRow.appendChild(createEl('span', 'font-bold font-mono text-xs sm:text-sm text-white whitespace-nowrap', `₹${totalPrice.toLocaleString('en-IN')}`));
      textCol.appendChild(topRow);
      textCol.appendChild(createEl('span', 'text-[11px] text-stone-400 truncate', 'Tap to review & checkout'));
      leftWrap.appendChild(textCol);

      const viewLink = createEl('a', 'inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#ffbf70] text-[#120e0b] hover:bg-[#e0a458] text-xs sm:text-sm font-semibold tracking-wide uppercase transition-all active:scale-95 shadow-md shrink-0 whitespace-nowrap font-sans');
      viewLink.href = 'order.html';
      viewLink.appendChild(createEl('span', '', 'View Cart'));
      viewLink.appendChild(createEl('span', 'material-symbols-outlined text-[16px]', 'arrow_forward'));

      floatingEl.appendChild(leftWrap);
      floatingEl.appendChild(viewLink);
    },

    showToast: function(message) {
      const toast = createEl('div', 'fixed top-20 right-4 sm:right-6 z-[60] bg-[#ffbf70] text-[#120e0b] font-medium px-4 py-2.5 rounded-xl shadow-xl text-xs sm:text-sm flex items-center gap-2 transition-all transform duration-300');
      toast.appendChild(createEl('span', 'material-symbols-outlined text-[18px] text-emerald-800', 'check_circle'));
      toast.appendChild(createEl('span', '', message));
      document.body.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-10px)';
        setTimeout(() => toast.remove(), 300);
      }, 1800);
    },

    init: function() {
      // Find and initialize all action slots on the page
      this.updateAllUI();
      void this.syncPricesFromServer();

      // Ensure reservation links across headers point to reserve.html
      document.querySelectorAll('a[href*="#reservation"], a[href="index.html#reservation"], a[href="#reserve"]').forEach(a => {
        a.href = 'reserve.html';
      });

      // Listen for storage events (multi-tab sync)
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
          this.updateAllUI();
        }
      });
    }
  };

  // Expose globally
  window.MusafirCart = MusafirCart;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => MusafirCart.init());
  } else {
    MusafirCart.init();
  }
})();
