/**
 * Musafir Café - Universal Shared Cart & Swiggy-Style Quantity Engine
 * Dynamically provides Swiggy-like (+ ADD) and (- 1 +) selectors on dish cards,
 * full localStorage synchronization across all pages, live floating cart drawer,
 * and responsive table reservation links.
 */
(function() {
  const STORAGE_KEY = 'musafir_cart';
  const OWNER_WHATSAPP = '919119882669';

  const MusafirCart = {
    getCart: function() {
      try {
        const data = localStorage.getItem(STORAGE_KEY);
        if (!data) return [];
        const parsed = JSON.parse(data);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        console.error('Failed to parse musafir_cart:', e);
        return [];
      }
    },

    saveCart: function(cart) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
        window.dispatchEvent(new CustomEvent('musafir_cart_change', { detail: { cart } }));
        this.updateAllUI();
      } catch (e) {
        console.error('Failed to save musafir_cart:', e);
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
        // Swiggy-style "+ ADD" button
        slotEl.innerHTML = `
          <button type="button" class="musafir-add-btn group/btn inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg border-2 border-[#ffbf70] text-[#ffbf70] bg-[#18130f] hover:bg-[#ffbf70] hover:text-[#120e0b] font-bold text-xs uppercase tracking-wider transition-all shadow-sm active:scale-95">
            <span class="text-base font-bold leading-none">+</span>
            <span>ADD</span>
          </button>
        `;

        const addBtn = slotEl.querySelector('.musafir-add-btn');
        if (addBtn) {
          addBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.add(name, price, category, image);
            this.showToast(`Added "${name}" to cart (Qty: 1)`);
          });
        }
      } else {
        // Swiggy-style "(- count +)" selector
        slotEl.innerHTML = `
          <div class="musafir-qty-ctrl inline-flex items-center bg-[#ffbf70] text-[#120e0b] rounded-lg shadow-md border-2 border-[#ffbf70] overflow-hidden select-none font-bold">
            <button type="button" class="musafir-minus-btn px-2.5 sm:px-3 py-1 hover:bg-[#e0a458] active:bg-[#c86d51] active:text-white transition-colors text-sm sm:text-base font-bold flex items-center justify-center leading-none" title="Decrease">−</button>
            <span class="musafir-qty-val px-2 sm:px-2.5 py-1 text-xs sm:text-sm font-mono font-bold leading-none min-w-[20px] text-center">${qty}</span>
            <button type="button" class="musafir-plus-btn px-2.5 sm:px-3 py-1 hover:bg-[#e0a458] active:bg-[#c86d51] active:text-white transition-colors text-sm sm:text-base font-bold flex items-center justify-center leading-none" title="Increase">+</button>
          </div>
        `;

        const minusBtn = slotEl.querySelector('.musafir-minus-btn');
        const plusBtn = slotEl.querySelector('.musafir-plus-btn');

        if (minusBtn) {
          minusBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.minus(name);
          });
        }

        if (plusBtn) {
          plusBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.add(name, price, category, image);
          });
        }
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

      floatingEl.innerHTML = `
        <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-[#ffbf70] text-[#120e0b] flex items-center justify-center font-bold font-mono text-base shadow-sm shrink-0">
            <span class="material-symbols-outlined text-[22px]">shopping_bag</span>
          </div>
          <div class="flex flex-col min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="font-bold text-xs sm:text-sm text-[#ffbf70] whitespace-nowrap">${totalCount} ${totalCount === 1 ? 'Dish' : 'Dishes'}</span>
              <span class="text-xs text-stone-500">•</span>
              <span class="font-bold font-mono text-xs sm:text-sm text-white whitespace-nowrap">₹${totalPrice.toLocaleString('en-IN')}</span>
            </div>
            <span class="text-[11px] text-stone-400 truncate">Tap to review &amp; checkout</span>
          </div>
        </div>
        <a href="order.html" class="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#ffbf70] text-[#120e0b] hover:bg-[#e0a458] text-xs sm:text-sm font-semibold tracking-wide uppercase transition-all active:scale-95 shadow-md shrink-0 whitespace-nowrap font-sans">
          <span>View Cart</span>
          <span class="material-symbols-outlined text-[16px]">arrow_forward</span>
        </a>
      `;
    },

    showToast: function(message) {
      const toast = document.createElement('div');
      toast.className = 'fixed top-20 right-4 sm:right-6 z-[60] bg-[#ffbf70] text-[#120e0b] font-medium px-4 py-2.5 rounded-xl shadow-xl text-xs sm:text-sm flex items-center gap-2 transition-all transform duration-300';
      toast.innerHTML = `
        <span class="material-symbols-outlined text-[18px] text-emerald-800">check_circle</span>
        <span>${message}</span>
      `;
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
