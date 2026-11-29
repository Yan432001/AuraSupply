import React, { createContext, useContext, useState } from 'react';

const CartContext = createContext();

export const useCart = () => useContext(CartContext);

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState(() => {
    try {
      const savedCart = localStorage.getItem('cart');
      const parsed = savedCart ? JSON.parse(savedCart) : [];
      if (!Array.isArray(parsed)) return [];

      // Consolidate any duplicate items stored in localStorage and ensure unique cartItemId
      const itemMap = new Map();
      const consolidated = [];
      parsed.forEach((item, idx) => {
        if (!item || !item.id) return;
        const unitTag = item.selectedUnit?.unit_id || item.selectedUnit?.id || item.unit_id || item.unit || 'default';
        const variantTag = item.selectedSize || item.selectedVariant?.name || 'standard';
        const key = item.cartItemId || `${item.id}_u${unitTag}_v${variantTag}`;
        if (itemMap.has(key)) {
          const existing = itemMap.get(key);
          existing.quantity = (existing.quantity || 1) + (item.quantity || 1);
        } else {
          const normalized = {
            ...item,
            cartItemId: key,
            quantity: item.quantity || 1,
          };
          itemMap.set(key, normalized);
          consolidated.push(normalized);
        }
      });
      return consolidated;
    } catch {
      return [];
    }
  });

  const addToCart = (product) => {
    // Generate a unique item key combining product id, multi-unit id, and variant
    const unitTag = product.selectedUnit?.unit_id || product.selectedUnit?.id || product.unit_id || product.unit || 'default';
    const variantTag = product.selectedSize || product.selectedVariant?.name || 'standard';
    const itemKey = `${product.id}_u${unitTag}_v${variantTag}`;
    const addQty = product.quantity || 1;

    let updatedCart;
    const existingIndex = cart.findIndex(
      (item) => (item.cartItemId || `${item.id}_u${item.selectedUnit?.unit_id || item.selectedUnit?.id || item.unit_id || item.unit || 'default'}_v${item.selectedSize || item.selectedVariant?.name || 'standard'}`) === itemKey
    );

    if (existingIndex >= 0) {
      updatedCart = cart.map((item, idx) =>
        idx === existingIndex
          ? { ...item, quantity: item.quantity + addQty }
          : item
      );
    } else {
      updatedCart = [
        ...cart,
        {
          ...product,
          cartItemId: itemKey,
          quantity: addQty,
        },
      ];
    }

    setCart(updatedCart);
    try {
      localStorage.setItem('cart', JSON.stringify(updatedCart));
    } catch {}
  };

  const updateQuantity = (identifier, quantity) => {
    if (quantity <= 0) {
      removeFromCart(identifier);
    } else {
      const updatedCart = cart.map((item) => {
        const matches = (item.cartItemId && item.cartItemId === identifier) ||
                        (!item.cartItemId && String(item.id) === String(identifier)) ||
                        (String(item.cartItemId) === String(identifier));
        return matches ? { ...item, quantity } : item;
      });
      setCart(updatedCart);
      try {
        localStorage.setItem('cart', JSON.stringify(updatedCart));
      } catch {}
    }
  };

  const removeFromCart = (identifier) => {
    const updatedCart = cart.filter((item) => {
      const matches = (item.cartItemId && item.cartItemId === identifier) ||
                      (!item.cartItemId && String(item.id) === String(identifier)) ||
                      (String(item.cartItemId) === String(identifier));
      return !matches;
    });
    setCart(updatedCart);
    try {
      localStorage.setItem('cart', JSON.stringify(updatedCart));
    } catch {}
  };

  const clearCart = () => {
    setCart([]);
    try {
      localStorage.removeItem('cart');
    } catch {}
  };

  const safeCart = Array.isArray(cart) ? cart : [];
  const cartTotal = safeCart.reduce((total, item) => {
    const p = parseFloat(item?.price);
    const q = parseFloat(item?.quantity);
    const validPrice = !isNaN(p) && p >= 0 ? p : 0;
    const validQty = !isNaN(q) && q > 0 ? q : 1;
    return total + (validPrice * validQty);
  }, 0);
  const cartItemCount = safeCart.reduce((count, item) => {
    const q = parseFloat(item?.quantity);
    const validQty = !isNaN(q) && q > 0 ? q : 1;
    return count + validQty;
  }, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        addItem: addToCart,
        updateQuantity,
        removeFromCart,
        removeItem: removeFromCart,
        clearCart,
        cartTotal,
        total: cartTotal,
        cartItemCount,
        itemCount: cartItemCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};
