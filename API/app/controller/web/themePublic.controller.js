const { db } = require('../../config/utill/helper');
const { sendSuccess, sendError } = require('../../config/utill/response');
const InventoryModel = require('../../models/admins/inventory.model');
const { isEmenuModuleActive } = require('../admin/adminModules.controller');

// Ensure all existing products in aura_products belong to a valid Store (biller) rather than supplier id=1 or null
(async () => {
  try {
    await db.query("UPDATE aura_products SET biller_id = 3 WHERE biller_id IS NULL OR biller_id = 0 OR biller_id = 1");
  } catch (_) {}
})();

// Helper to format an image URL cleanly
function formatImageUrl(img) {
  if (!img) return null;
  if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('/')) {
    return img;
  }
  return `/assets/uploads/${img}`;
}

const ThemePublicController = {
  /**
   * GET /api/products
   * Public wholesale & retail product catalog — unified 1-to-1 with Admin Inventory -> List Products
   */
  async getProducts(req, res) {
    try {
      const {
        category,
        category_id,
        brand,
        shop_id,
        biller_id,
        store_id,
        search,
        q,
        featured,
        stock,
        moq,
        min_price,
        max_price,
        sort_by = 'newest',
        page = 1,
        limit = 200
      } = req.query;

      const searchTerm = (search || q || '').trim();
      const numLimit = Math.min(Math.max(parseInt(limit) || 200, 1), 1000);
      const numPage = Math.max(parseInt(page) || 1, 1);
      const offset = (numPage - 1) * numLimit;

      const whereConditions = ['(p.status = 1 OR p.status IS NULL)'];
      const params = [];

      // Category filter (by id, slug, or name)
      if (category_id && category_id !== 'all') {
        whereConditions.push('p.category_id = ?');
        params.push(category_id);
      } else if (category && category !== 'all') {
        whereConditions.push('(c.slug = ? OR c.name = ? OR c.code = ? OR p.category_id = ?)');
        params.push(category, category, category, category);
      }

      // Brand filter
      if (brand && brand !== 'all') {
        whereConditions.push('(p.brand = ? OR p.brand_id = ? OR b.slug = ? OR b.name = ?)');
        params.push(brand, brand, brand, brand);
      }

      // Shop / Biller filter (strictly by companies.id or store slug)
      const effectiveShop = shop_id || biller_id || store_id;
      if (effectiveShop && effectiveShop !== 'all') {
        const isNumeric = /^\d+$/.test(String(effectiveShop));
        if (isNumeric) {
          whereConditions.push('p.biller_id = ?');
          params.push(parseInt(effectiveShop));
        } else {
          whereConditions.push('(comp.slug = ? OR comp.store_slug = ? OR comp.code = ?)');
          params.push(effectiveShop, effectiveShop, effectiveShop);
        }
      }

      // Text search
      if (searchTerm) {
        whereConditions.push('(p.name LIKE ? OR p.code LIKE ? OR p.details LIKE ? OR p.slug LIKE ?)');
        const likeStr = `%${searchTerm}%`;
        params.push(likeStr, likeStr, likeStr, likeStr);
      }

      // Featured filter
      if (featured === '1' || featured === 'true') {
        whereConditions.push('p.featured = 1');
      }

      // Stock status
      if (stock === 'in_stock' || stock === '1') {
        whereConditions.push('p.quantity > 0');
      }

      // MOQ filter
      if (moq === 'low') {
        whereConditions.push('p.moq <= 5');
      } else if (moq === 'bulk') {
        whereConditions.push('p.moq > 5');
      }

      // Price range
      if (min_price !== undefined && min_price !== '') {
        whereConditions.push('p.price >= ?');
        params.push(parseFloat(min_price) || 0);
      }
      if (max_price !== undefined && max_price !== '') {
        whereConditions.push('p.price <= ?');
        params.push(parseFloat(max_price) || 1000000);
      }

      const whereSql = whereConditions.join(' AND ');

      // Total count query
      const countSql = `
        SELECT COUNT(DISTINCT p.id) AS total
        FROM aura_products p
        LEFT JOIN aura_categories c ON p.category_id = c.id
        LEFT JOIN aura_brands b ON (p.brand = b.id OR p.brand = b.name)
        LEFT JOIN aura_companies comp ON p.biller_id = comp.id
        WHERE ${whereSql}
      `;
      const [countResult] = await db.query(countSql, params);
      const total = countResult[0]?.total || 0;

      // Order By clause — Default to p.id DESC so Public Website matches Admin Inventory -> List Products 1-to-1
      let orderBySql = 'p.id DESC';
      if (featured === '1' || featured === 'true' || sort_by === 'featured_only') {
        orderBySql = 'p.featured DESC, p.id DESC';
      } else if (sort_by === 'price_asc' || sort_by === 'price-low') {
        orderBySql = 'p.price ASC, p.id DESC';
      } else if (sort_by === 'price_desc' || sort_by === 'price-high') {
        orderBySql = 'p.price DESC, p.id DESC';
      } else if (sort_by === 'rating') {
        orderBySql = 'p.rating DESC, p.reviews_count DESC';
      } else if (sort_by === 'newest' || sort_by === 'featured') {
        orderBySql = 'p.id DESC';
      } else if (sort_by === 'name') {
        orderBySql = 'p.name ASC';
      }

      // Fetch products list unified with InventoryModel
      const dataSql = `
        SELECT 
          p.id,
          p.code,
          p.barcode,
          p.sku,
          p.name,
          p.second_name,
          p.slug,
          p.price,
          p.promo_price,
          p.promotion,
          p.start_date,
          p.end_date,
          p.currency,
          p.image,
          p.category_id,
          p.biller_id,
          p.project_id,
          p.unit,
          p.details,
          p.product_details,
          p.featured,
          p.status,
          p.rating,
          p.reviews_count,
          p.moq,
          p.type,
          p.brand,
          p.brand_id,
          p.alert_quantity,
          p.quantity,
          c.name AS category_name,
          c.slug AS category_slug,
          b.name AS brand_name,
          u.name AS unit_name,
          comp.name AS store_name,
          comp.company AS store_company,
          comp.name AS biller_name,
          comp.slug AS store_slug,
          comp.logo AS store_logo,
          COALESCE(comp.emenu_enabled, 0) AS store_emenu_enabled,
          COALESCE(comp.telegram_enabled, 1) AS store_telegram_enabled,
          proj.project_name,
          COALESCE(SUM(wp.quantity), p.quantity, 0) AS in_stock
        FROM aura_products p
        LEFT JOIN aura_categories c ON p.category_id = c.id
        LEFT JOIN aura_brands b ON (b.id = COALESCE(p.brand_id, p.brand) OR p.brand = b.name)
        LEFT JOIN aura_units u ON p.unit = u.id
        LEFT JOIN aura_companies comp ON p.biller_id = comp.id AND comp.group_name = 'biller'
        LEFT JOIN aura_projects proj ON p.project_id = proj.project_id
        LEFT JOIN aura_warehouses_products wp ON wp.product_id = p.id
        WHERE ${whereSql}
        GROUP BY p.id
        ORDER BY ${orderBySql}
        LIMIT ? OFFSET ?
      `;

      const [rows] = await db.query(dataSql, [...params, numLimit, offset]);

      // Multi-unit and variant mapping for public products (AURA_v1 Multi-Unit Control)
      const productIds = rows.map((p) => p.id);
      let unitPricesByProductId = {};
      let variantsByProductId = {};

      if (productIds.length > 0) {
        const placeholders = productIds.map(() => '?').join(',');
        const [unitRows] = await db.query(`
          SELECT 
            cp.product_id,
            u.id AS unit_id,
            u.code,
            u.name,
            u.base_unit,
            u.operator,
            u.unit_value,
            u.operation_value,
            COALESCE(CAST(u.operation_value AS DECIMAL(15,4)), 1) AS unit_qty,
            COALESCE(cp.price, 0) AS price,
            COALESCE(cp.cost, 0) AS cost,
            cp.product_code AS product_code
          FROM aura_cost_price_by_units cp
          JOIN aura_units u ON u.id = cp.unit_id
          WHERE cp.product_id IN (${placeholders})
          ORDER BY (u.id = u.base_unit OR u.base_unit IS NULL) DESC, cp.id ASC
        `, productIds);

        unitRows.forEach((uRow) => {
          if (!unitPricesByProductId[uRow.product_id]) unitPricesByProductId[uRow.product_id] = [];
          unitPricesByProductId[uRow.product_id].push({
            id: uRow.unit_id,
            unit_id: uRow.unit_id,
            name: uRow.name,
            unit_name: uRow.name,
            code: uRow.code,
            unit_code: uRow.code,
            base_unit: uRow.base_unit,
            operator: uRow.operator,
            unit_qty: parseFloat(uRow.unit_qty) || 1,
            price: parseFloat(uRow.price) || 0,
            unit_price: parseFloat(uRow.price) || 0,
            cost: parseFloat(uRow.cost) || 0,
            unit_cost: parseFloat(uRow.cost) || 0,
            product_code: uRow.product_code || ''
          });
        });

        const [variantRows] = await db.query(`
          SELECT pv.* FROM aura_product_variants pv
          WHERE pv.product_id IN (${placeholders})
          ORDER BY pv.id ASC
        `, productIds);

        variantRows.forEach((v) => {
          if (!variantsByProductId[v.product_id]) variantsByProductId[v.product_id] = [];
          variantsByProductId[v.product_id].push(v);
        });
      }

      const formatted = rows.map((p) => {
        const regularPrice = parseFloat(p.price) || 0;
        const promoPrice = p.promo_price !== null && p.promo_price !== undefined ? parseFloat(p.promo_price) : null;
        const stockQty = Math.max(parseFloat(p.in_stock) || 0, parseFloat(p.quantity) || 0);
        const resolvedStoreId = p.biller_id && p.biller_id !== 1 ? p.biller_id : 3;
        const resolvedStoreName = p.store_name || p.biller_name || p.store_company || 'Aura Specialty Coffee';
        const resolvedUnit = p.unit_name || (typeof p.unit === 'string' && isNaN(p.unit) ? p.unit : 'Pcs');
        const resolvedBrand = p.brand_name || (typeof p.brand === 'string' && isNaN(p.brand) ? p.brand : resolvedStoreName);

        // Check if promotion is currently active within the configured timeline
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let isPromoActive = false;
        if (Boolean(p.promotion) && promoPrice !== null && promoPrice > 0) {
          let isWithinTimeline = true;
          if (p.start_date) {
            const sDate = new Date(p.start_date);
            sDate.setHours(0, 0, 0, 0);
            if (today < sDate) isWithinTimeline = false;
          }
          if (p.end_date) {
            const eDate = new Date(p.end_date);
            eDate.setHours(23, 59, 59, 999);
            if (today > eDate) isWithinTimeline = false;
          }
          isPromoActive = isWithinTimeline;
        }

        const effectivePrice = isPromoActive ? promoPrice : regularPrice;
        const effectiveOriginalPrice = isPromoActive
          ? regularPrice
          : (regularPrice > 0 ? Number((regularPrice * 1.25).toFixed(2)) : null);
        const discountPercent = isPromoActive && regularPrice > promoPrice
          ? Math.round(((regularPrice - promoPrice) / regularPrice) * 100)
          : (effectiveOriginalPrice && effectiveOriginalPrice > effectivePrice
            ? Math.round(((effectiveOriginalPrice - effectivePrice) / effectiveOriginalPrice) * 100)
            : 0);

        const pUnits = unitPricesByProductId[p.id] || [];
        const resolvedUnits = pUnits.length > 0 ? pUnits : [
          {
            id: p.unit || 1,
            unit_id: p.unit || 1,
            name: resolvedUnit,
            unit_name: resolvedUnit,
            code: p.code || 'pcs',
            unit_code: p.code || 'pcs',
            unit_qty: 1,
            price: effectivePrice,
            unit_price: effectivePrice,
            cost: parseFloat(p.cost) || 0,
            unit_cost: parseFloat(p.cost) || 0,
            product_code: p.code || ''
          }
        ];

        return {
          id: p.id,
          key: p.id,
          code: p.code || '',
          barcode: p.barcode || p.code || '',
          sku: p.sku || p.code || '',
          name: p.name || 'Untitled Product',
          second_name: p.second_name || '',
          slug: p.slug || `prod-${p.id}`,
          price: effectivePrice,
          regular_price: regularPrice,
          regularPrice: regularPrice,
          promo_price: promoPrice,
          promoPrice: promoPrice,
          promotion: isPromoActive ? 1 : 0,
          is_promo: isPromoActive,
          isPromoActive: isPromoActive,
          start_date: p.start_date ? new Date(p.start_date).toISOString().slice(0, 10) : null,
          end_date: p.end_date ? new Date(p.end_date).toISOString().slice(0, 10) : null,
          originalPrice: effectiveOriginalPrice,
          discountPercent: discountPercent,
          currency: p.currency || 'USD',
          image: formatImageUrl(p.image) || '/assets/uploads/no_image.png',
          category_id: p.category_id,
          category: p.category_name || 'General',
          category_name: p.category_name || 'General',
          categorySlug: p.category_slug || 'general',
          brand_id: p.brand_id || p.brand || null,
          brand: resolvedBrand,
          brand_name: resolvedBrand,
          biller_id: resolvedStoreId,
          storeId: resolvedStoreId,
          shop_id: resolvedStoreId,
          shopId: resolvedStoreId,
          billerName: resolvedStoreName,
          biller_name: resolvedStoreName,
          shopName: resolvedStoreName,
          storeName: resolvedStoreName,
          store_name: resolvedStoreName,
          storeSlug: p.store_slug || `store-${resolvedStoreId}`,
          store_emenu_enabled: Boolean(Number(p.store_emenu_enabled)),
          storeEmenuEnabled: Boolean(Number(p.store_emenu_enabled)),
          store_telegram_enabled: p.store_telegram_enabled === undefined ? true : Boolean(Number(p.store_telegram_enabled)),
          storeTelegramEnabled: p.store_telegram_enabled === undefined ? true : Boolean(Number(p.store_telegram_enabled)),
          project_id: p.project_id || null,
          projectName: p.project_name || '',
          seller: resolvedStoreName,
          sellerSlug: p.store_slug || 'sbc-store',
          sellerLogo: p.store_logo || null,
          details: p.details || p.product_details || '',
          description: p.details || p.product_details || '',
          featured: Boolean(p.featured),
          status: p.status === 0 ? 'inactive' : 'active',
          visibleOnWebsite: p.status !== 0,
          rating: parseFloat(p.rating) || 5.0,
          reviews: parseInt(p.reviews_count) || 0,
          reviewsCount: parseInt(p.reviews_count) || 0,
          moq: parseInt(p.moq) || 1,
          inStock: stockQty > 0,
          stock: stockQty,
          stockCount: stockQty,
          quantity: stockQty,
          alert_quantity: parseFloat(p.alert_quantity) || 10,
          type: p.type || 'standard',
          unit_id: p.unit,
          unit: resolvedUnit,
          unit_name: resolvedUnit,
          unit_prices: resolvedUnits,
          units: resolvedUnits,
          variants: variantsByProductId[p.id] || []
        };
      });

      // Defensive deduplication to ensure unique product IDs across complex joins
      const seenProductIds = new Set();
      const uniqueFormatted = formatted.filter((p) => {
        if (!p || !p.id || seenProductIds.has(p.id)) return false;
        seenProductIds.add(p.id);
        return true;
      });

      return res.status(200).json({
        success: true,
        status: true,
        data: uniqueFormatted,
        products: uniqueFormatted,
        pagination: {
          page: numPage,
          limit: numLimit,
          total: uniqueFormatted.length,
          totalPages: Math.ceil(total / numLimit)
        }
      });
    } catch (err) {
      console.error('[ThemePublicController.getProducts]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/products/:slug
   * Single product lookup by slug, id, or code
   */
  async getProductBySlug(req, res) {
    try {
      const { slug } = req.params;
      const isNumeric = /^\d+$/.test(slug);

      let query = `
        SELECT 
          p.id, p.code, p.name, p.slug, p.price, p.promo_price, p.promotion, p.start_date, p.end_date, p.currency, p.image,
          p.category_id, p.biller_id, p.unit, p.details, p.product_details,
          p.featured, p.rating, p.reviews_count, p.moq, p.type, p.brand,
          c.name AS category_name, c.slug AS category_slug,
          comp.id AS company_id, comp.name AS store_name, comp.company AS store_company,
          comp.slug AS store_slug, comp.logo AS store_logo, comp.banner AS store_banner,
          comp.tagline AS store_tagline, comp.address AS store_address, comp.rating AS store_rating,
          COALESCE(SUM(wp.quantity), p.quantity, 0) AS in_stock
        FROM aura_products p
        LEFT JOIN aura_categories c ON p.category_id = c.id
        LEFT JOIN aura_companies comp ON p.biller_id = comp.id
        LEFT JOIN aura_warehouses_products wp ON wp.product_id = p.id
        WHERE ${isNumeric ? 'p.id = ? OR p.slug = ? OR p.code = ?' : 'p.slug = ? OR p.code = ? OR p.id = ?'}
        GROUP BY p.id
        LIMIT 1
      `;

      const [rows] = await db.query(query, [slug, slug, slug]);
      if (rows.length === 0) {
        return sendError(res, 'Product not found', 404);
      }

      const p = rows[0];
      const regularPrice = parseFloat(p.price) || 0;
      const promoPrice = p.promo_price !== null && p.promo_price !== undefined ? parseFloat(p.promo_price) : null;
      const stockQty = parseFloat(p.in_stock) || 0;

      // Promotion timeline check
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      let isPromoActive = false;
      if (Boolean(p.promotion) && promoPrice !== null && promoPrice > 0) {
        let isWithin = true;
        if (p.start_date) {
          const s = new Date(p.start_date);
          s.setHours(0, 0, 0, 0);
          if (today < s) isWithin = false;
        }
        if (p.end_date) {
          const e = new Date(p.end_date);
          e.setHours(23, 59, 59, 999);
          if (today > e) isWithin = false;
        }
        isPromoActive = isWithin;
      }

      const effectivePrice = isPromoActive ? promoPrice : regularPrice;
      const effectiveOriginalPrice = isPromoActive ? regularPrice : Number((regularPrice * 1.25).toFixed(2));
      const discountPercent = isPromoActive && regularPrice > promoPrice
        ? Math.round(((regularPrice - promoPrice) / regularPrice) * 100)
        : Math.round(((effectiveOriginalPrice - effectivePrice) / effectiveOriginalPrice) * 100);

      // Fetch photos from aura_product_photos if available
      const [photos] = await db.query('SELECT photo FROM aura_product_photos WHERE product_id = ?', [p.id]);
      const photoUrls = photos.map(ph => formatImageUrl(ph.photo));
      if (photoUrls.length === 0) {
        photoUrls.push(formatImageUrl(p.image));
      }

      // Fetch multi-units from aura_cost_price_by_units joined with aura_units
      const [unitRows] = await db.query(`
        SELECT 
          cp.product_id,
          u.id AS unit_id,
          u.code,
          u.name,
          u.base_unit,
          u.operator,
          u.unit_value,
          u.operation_value,
          COALESCE(CAST(u.operation_value AS DECIMAL(15,4)), 1) AS unit_qty,
          COALESCE(cp.price, 0) AS price,
          COALESCE(cp.cost, 0) AS cost,
          cp.product_code AS product_code
        FROM aura_cost_price_by_units cp
        JOIN aura_units u ON u.id = cp.unit_id
        WHERE cp.product_id = ?
        ORDER BY (u.id = u.base_unit OR u.base_unit IS NULL) DESC, cp.id ASC
      `, [p.id]);

      let pUnits = unitRows.map((uRow) => ({
        id: uRow.unit_id,
        unit_id: uRow.unit_id,
        name: uRow.name,
        unit_name: uRow.name,
        code: uRow.code,
        unit_code: uRow.code,
        base_unit: uRow.base_unit,
        operator: uRow.operator,
        unit_qty: parseFloat(uRow.unit_qty) || 1,
        price: parseFloat(uRow.price) || 0,
        unit_price: parseFloat(uRow.price) || 0,
        cost: parseFloat(uRow.cost) || 0,
        unit_cost: parseFloat(uRow.cost) || 0,
        product_code: uRow.product_code || ''
      }));

      if (pUnits.length === 0) {
        // Fallback to base unit from aura_units
        const [baseUnitRows] = await db.query('SELECT id, name, code FROM aura_units WHERE id = ? LIMIT 1', [p.unit]);
        const bName = baseUnitRows[0]?.name || 'Unit';
        const bCode = baseUnitRows[0]?.code || 'pcs';
        pUnits = [
          {
            id: p.unit || 1,
            unit_id: p.unit || 1,
            name: bName,
            unit_name: bName,
            code: bCode,
            unit_code: bCode,
            unit_qty: 1,
            price: effectivePrice,
            unit_price: effectivePrice,
            cost: 0,
            unit_cost: 0,
            product_code: p.code || ''
          }
        ];
      }

      // Fetch product variants
      const [variants] = await db.query('SELECT * FROM aura_product_variants WHERE product_id = ? ORDER BY id ASC', [p.id]);

      const formatted = {
        id: p.id,
        key: p.id,
        code: p.code || '',
        name: p.name,
        slug: p.slug || `prod-${p.id}`,
        price: effectivePrice,
        regular_price: regularPrice,
        regularPrice: regularPrice,
        promo_price: promoPrice,
        promoPrice: promoPrice,
        promotion: isPromoActive ? 1 : 0,
        is_promo: isPromoActive,
        isPromoActive: isPromoActive,
        start_date: p.start_date ? new Date(p.start_date).toISOString().slice(0, 10) : null,
        end_date: p.end_date ? new Date(p.end_date).toISOString().slice(0, 10) : null,
        originalPrice: effectiveOriginalPrice,
        discountPercent: discountPercent,
        currency: p.currency || 'USD',
        image: formatImageUrl(p.image),
        photos: photoUrls,
        category_id: p.category_id,
        category: p.category_name || 'General',
        categorySlug: p.category_slug || 'general',
        brand: p.brand || p.store_name || 'Aura Partner',
        biller_id: p.biller_id,
        details: p.details || p.product_details || '',
        description: p.details || p.product_details || '',
        featured: Boolean(p.featured),
        rating: parseFloat(p.rating) || 5.0,
        reviews: parseInt(p.reviews_count) || 0,
        reviewsCount: parseInt(p.reviews_count) || 0,
        moq: parseInt(p.moq) || 1,
        inStock: stockQty > 0,
        stock: stockQty,
        stockCount: stockQty,
        units: pUnits,
        unit_prices: pUnits,
        variants: variants,
        shop: {
          id: p.store_slug || p.company_id,
          storeId: p.company_id,
          slug: p.store_slug || 'sbc-store',
          name: p.store_name || 'Aura Partner',
          company: p.store_company || p.store_name,
          tagline: p.store_tagline || 'Artisan B2B Partner Store',
          address: p.store_address || 'Phnom Penh, Cambodia',
          logo: p.store_logo || null,
          banner: p.store_banner || null,
          rating: parseFloat(p.store_rating) || 4.90
        }
      };

      return res.status(200).json({
        success: true,
        status: true,
        data: formatted,
        product: formatted
      });
    } catch (err) {
      console.error('[ThemePublicController.getProductBySlug]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/categories
   * List categories with real product counts
   */
  async getCategories(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT 
          c.id, c.code, c.name, c.slug, c.image, c.description, c.order_number,
          COUNT(DISTINCT p.id) AS products_count
        FROM aura_categories c
        LEFT JOIN aura_products p ON p.category_id = c.id AND p.status = 1
        WHERE c.status = 'show'
        GROUP BY c.id
        ORDER BY c.order_number ASC, c.name ASC
      `);

      const data = rows.map(c => ({
        id: c.id,
        code: c.code || '',
        name: c.name,
        slug: c.slug || c.code || `cat-${c.id}`,
        image: c.image ? formatImageUrl(c.image) : null,
        description: c.description || '',
        order: c.order_number || 0,
        productsCount: parseInt(c.products_count) || 0,
        count: parseInt(c.products_count) || 0
      }));

      return res.status(200).json({
        success: true,
        status: true,
        data,
        categories: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getCategories]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/brands
   * Master verified brands
   */
  async getBrands(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT id, code, name, image, slug, description
        FROM aura_brands
        ORDER BY name ASC
      `);

      const data = rows.map(b => ({
        id: b.id,
        code: b.code || '',
        name: b.name,
        slug: b.slug || b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        image: b.image ? formatImageUrl(b.image) : null,
        description: b.description || ''
      }));

      return res.status(200).json({
        success: true,
        status: true,
        data,
        brands: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getBrands]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/shops and GET /api/stores
   * Directory of partner stores and verified suppliers
   */
  async getShops(req, res) {
    try {
      const { search, branch, emenu } = req.query;

      // Strictly stores from companies table where group_name = 'biller' and group_id IS NULL
      let whereConditions = [
        "c.group_name = 'biller'",
        "c.group_id IS NULL"
      ];
      const params = [];

      if (emenu === '1' || emenu === 'true') {
        whereConditions.push('COALESCE(c.emenu_enabled, 0) = 1');
      }

      if (req.query.telegram === '1' || req.query.telegram === 'true') {
        whereConditions.push('COALESCE(c.telegram_enabled, 1) = 1');
      }

      if (search && search.trim() !== '') {
        whereConditions.push('(c.name LIKE ? OR c.company LIKE ? OR c.slug LIKE ? OR c.tagline LIKE ?)');
        const like = `%${search.trim()}%`;
        params.push(like, like, like, like);
      }

      if (branch && branch !== 'all') {
        whereConditions.push('(c.city LIKE ? OR c.address LIKE ?)');
        params.push(`%${branch}%`, `%${branch}%`);
      }

      const whereSql = whereConditions.join(' AND ');

      const [rows] = await db.query(`
        SELECT 
          c.id, c.code, c.name, c.company, c.slug, c.store_slug, c.address,
          c.phone, c.email, c.city, c.country, c.logo, c.banner, c.theme_color,
          c.currency_code, c.currency_symbol, c.tagline, c.rating, c.reviews_count,
          c.operating_hours, c.group_name,
          COALESCE(c.emenu_enabled, 0) AS emenu_enabled,
          COALESCE(c.telegram_enabled, 1) AS telegram_enabled,
          COALESCE(c.pos_mode, 'inherit') AS pos_mode,
          c.pos_has_table, c.pos_has_room, c.pos_has_emenu, c.pos_has_kitchen,
          COUNT(DISTINCT p.id) AS products_count
        FROM aura_companies c
        LEFT JOIN aura_products p ON p.biller_id = c.id AND p.status = 1
        WHERE ${whereSql}
        GROUP BY c.id
        ORDER BY c.id ASC
      `, params);

      const data = rows.map(s => ({
        id: s.id, // Strictly companies.id
        storeId: s.id,
        biller_id: s.id,
        slug: s.slug || s.store_slug || `store-${s.id}`,
        name: s.name,
        company: s.company || s.name,
        tagline: s.tagline || 'Artisan Store & Direct Supplier',
        summary: s.tagline || 'Artisan Store & Direct Supplier',
        address: s.address || 'Phnom Penh, Cambodia',
        city: s.city || 'Phnom Penh',
        phone: s.phone || '',
        email: s.email || '',
        logo: s.logo || null,
        banner: s.banner || null,
        heroImage: s.banner || s.logo || null,
        theme_color: s.theme_color || '#2F6FED',
        currency_code: s.currency_code || 'USD',
        currency_symbol: s.currency_symbol || '$',
        rating: parseFloat(s.rating) || 4.90,
        reviews: parseInt(s.reviews_count) || 120,
        reviewsCount: parseInt(s.reviews_count) || 120,
        productsCount: parseInt(s.products_count) || 0,
        operating_hours: s.operating_hours || '8:00 AM - 9:00 PM',
        role: 'Direct Biller Store',
        emenu_enabled: Boolean(Number(s.emenu_enabled)),
        telegram_enabled: s.telegram_enabled === undefined ? true : Boolean(Number(s.telegram_enabled)),
        pos_mode: s.pos_mode || 'inherit',
        pos_has_table: s.pos_has_table === null || s.pos_has_table === undefined ? null : Boolean(Number(s.pos_has_table)),
        pos_has_room: s.pos_has_room === null || s.pos_has_room === undefined ? null : Boolean(Number(s.pos_has_room)),
        pos_has_emenu: s.pos_has_emenu === null || s.pos_has_emenu === undefined ? null : Boolean(Number(s.pos_has_emenu)),
        pos_has_kitchen: s.pos_has_kitchen === null || s.pos_has_kitchen === undefined ? null : Boolean(Number(s.pos_has_kitchen)),
        is_active: 1,
        is_open: true
      }));

      return res.status(200).json({
        success: true,
        status: true,
        data,
        stores: data,
        shops: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getShops]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/shops/:id
   * Single store profile (strictly aura_companies where group_name = 'biller' and group_id IS NULL)
   */
  async getShopById(req, res) {
    try {
      const { id } = req.params;
      const isNumeric = /^\d+$/.test(id);

      const [rows] = await db.query(`
        SELECT 
          c.id, c.code, c.name, c.company, c.slug, c.store_slug, c.address,
          c.phone, c.email, c.city, c.country, c.logo, c.banner, c.theme_color,
          c.currency_code, c.currency_symbol, c.tagline, c.rating, c.reviews_count,
          c.operating_hours, c.group_name,
          COALESCE(c.emenu_enabled, 0) AS emenu_enabled,
          COALESCE(c.telegram_enabled, 1) AS telegram_enabled,
          COALESCE(c.pos_mode, 'inherit') AS pos_mode,
          c.pos_has_table, c.pos_has_room, c.pos_has_emenu, c.pos_has_kitchen,
          COUNT(DISTINCT p.id) AS products_count
        FROM aura_companies c
        LEFT JOIN aura_products p ON p.biller_id = c.id AND p.status = 1
        WHERE c.group_name = 'biller' AND c.group_id IS NULL
          AND (${isNumeric ? 'c.id = ? OR c.slug = ? OR c.store_slug = ?' : 'c.slug = ? OR c.store_slug = ? OR c.id = ?'})
        GROUP BY c.id
        LIMIT 1
      `, [id, id, id]);

      if (rows.length === 0) {
        return sendError(res, 'Store not found', 404);
      }

      const s = rows[0];
      const data = {
        id: s.id, // Strictly companies.id
        storeId: s.id,
        biller_id: s.id,
        slug: s.slug || s.store_slug || `store-${s.id}`,
        name: s.name,
        company: s.company || s.name,
        tagline: s.tagline || 'Artisan Store & Direct Supplier',
        summary: s.tagline || 'Artisan Store & Direct Supplier',
        address: s.address || 'Phnom Penh, Cambodia',
        city: s.city || 'Phnom Penh',
        phone: s.phone || '',
        email: s.email || '',
        logo: s.logo || null,
        banner: s.banner || null,
        heroImage: s.banner || s.logo || null,
        theme_color: s.theme_color || '#2F6FED',
        currency_code: s.currency_code || 'USD',
        currency_symbol: s.currency_symbol || '$',
        rating: parseFloat(s.rating) || 4.90,
        reviews: parseInt(s.reviews_count) || 120,
        reviewsCount: parseInt(s.reviews_count) || 120,
        productsCount: parseInt(s.products_count) || 0,
        operating_hours: s.operating_hours || '8:00 AM - 9:00 PM',
        specialties: ['Direct Store', 'Live Kitchen Dispatch', 'Instant Checkout'],
        role: 'Direct Biller Store',
        emenu_enabled: Boolean(Number(s.emenu_enabled)),
        telegram_enabled: s.telegram_enabled === undefined ? true : Boolean(Number(s.telegram_enabled)),
        pos_mode: s.pos_mode || 'inherit',
        pos_has_table: s.pos_has_table === null || s.pos_has_table === undefined ? null : Boolean(Number(s.pos_has_table)),
        pos_has_room: s.pos_has_room === null || s.pos_has_room === undefined ? null : Boolean(Number(s.pos_has_room)),
        pos_has_emenu: s.pos_has_emenu === null || s.pos_has_emenu === undefined ? null : Boolean(Number(s.pos_has_emenu)),
        pos_has_kitchen: s.pos_has_kitchen === null || s.pos_has_kitchen === undefined ? null : Boolean(Number(s.pos_has_kitchen)),
        is_active: 1,
        is_open: true
      };

      return res.status(200).json({
        success: true,
        status: true,
        data,
        shop: data,
        store: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getShopById]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/banners
   * Active promotional posters & hero sliders
   */
  async getBanners(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT 
          b.*,
          comp.name AS store_name,
          comp.slug AS store_slug
        FROM aura_theme_banners b
        LEFT JOIN aura_companies comp ON b.biller_id = comp.id
        WHERE b.status = 1
        ORDER BY b.sort_order ASC, b.id ASC
      `);

      const data = rows.map(b => ({
        id: `promo-${b.id}`,
        bannerId: b.id,
        storeName: b.store_name || 'Aura Partner',
        storeSlug: b.store_slug || 'sbc-store',
        title: b.title,
        subtitle: b.subtitle || '',
        image: b.image,
        linkUrl: b.link_url || `/shop/${b.store_slug || 'sbc-store'}`,
        buttonText: b.button_text || 'Claim Deal',
        badge: b.badge || 'SPECIAL OFFER',
        badgeColor: b.badge_color || '#ef4444',
        badgeBg: b.badge_bg || 'rgba(239, 68, 68, 0.95)',
        couponCode: b.coupon_code || '',
        originalPrice: b.original_price ? `$${parseFloat(b.original_price).toFixed(2)}` : null,
        promoPrice: b.promo_price ? `$${parseFloat(b.promo_price).toFixed(2)}` : null,
        savings: b.savings || '',
        validUntil: b.valid_until || 'Limited Time Offer',
        accentColor: b.accent_color || '#2F6FED',
        overlayGradient: b.overlay_gradient || 'linear-gradient(180deg, rgba(15,23,42,0.3) 0%, rgba(15,23,42,0.96) 100%)'
      }));

      return res.status(200).json({
        success: true,
        status: true,
        data,
        banners: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getBanners]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/shop-settings
   * Shop info, contact details, social links, and theme branding
   */
  async getShopSettings(req, res) {
    try {
      const [shopSettings] = await db.query('SELECT * FROM aura_shop_settings LIMIT 1');
      const [themeRows] = await db.query('SELECT setting_key, setting_value FROM aura_theme_settings WHERE biller_id = 1');

      const themeMap = {};
      themeRows.forEach(r => {
        themeMap[r.setting_key] = r.setting_value;
      });

      const shop = shopSettings[0] || {};
      let adminLoginUi = null;
      if (themeMap.admin_login_ui) {
        try {
          adminLoginUi = typeof themeMap.admin_login_ui === 'string'
            ? JSON.parse(themeMap.admin_login_ui)
            : themeMap.admin_login_ui;
        } catch (_) {
          adminLoginUi = null;
        }
      }

      const data = {
        shopName: themeMap.site_name || shop.shop_name || 'Aura Supply',
        tagline: themeMap.site_tagline || shop.description || 'B2B Wholesale Procurement Platform',
        description: shop.description || '',
        phone: themeMap.contact_phone || shop.phone || '+855 12 345 678',
        email: themeMap.contact_email || shop.email || 'procurement@auraglobal.com',
        address: themeMap.contact_address || 'No. 128 Norodom Blvd, Daun Penh, Phnom Penh',
        logo: shop.logo || '/logos/aura-logo.svg',
        facebook: shop.facebook || 'https://facebook.com/aurasupply',
        twitter: shop.twitter || 'https://twitter.com/aurasupply',
        instagram: shop.instagram || 'https://instagram.com/aurasupply',
        primaryColor: themeMap.theme_primary_color || '#2F6FED',
        accentColor: themeMap.theme_accent_color || '#FF7A3D',
        currency: themeMap.currency_default || 'USD',
        cookieMessage: shop.cookie_message || 'We use cookies to ensure optimal procurement experience.',
        storefront_title: themeMap.site_name || shop.shop_name || 'AURA B2B & Multi-Store Supply',
        support_phone: themeMap.contact_phone || shop.phone || '+855 12 345 678',
        support_email: themeMap.contact_email || shop.email || 'support@aurasupply.com',
        owner_telegram_username: themeMap.owner_telegram_username || '@AuraOwner',
        owner_telegram_phone: themeMap.owner_telegram_phone || '+855 12 345 678',
        telegram_bot_username: themeMap.telegram_bot_username || '@AuraSupplyOrderBot',
        facebook_url: themeMap.facebook_url || shop.facebook || 'https://facebook.com/aurasupply',
        announcement_bar: themeMap.announcement_bar || '',
        min_order_amount: themeMap.min_order_amount ? Number(themeMap.min_order_amount) : 10,
        free_delivery_threshold: themeMap.free_delivery_threshold ? Number(themeMap.free_delivery_threshold) : 50,
        exchange_rate_khr: themeMap.exchange_rate_khr ? Number(themeMap.exchange_rate_khr) : 4100,
        ...themeMap,
        admin_login_ui: adminLoginUi
      };

      return res.status(200).json({
        success: true,
        status: true,
        data,
        settings: data
      });
    } catch (err) {
      console.error('[ThemePublicController.getShopSettings]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/pages/:slug
   * Dynamic CMS page content
   */
  async getPage(req, res) {
    try {
      const { slug } = req.params;
      const [rows] = await db.query('SELECT * FROM aura_pages WHERE slug = ? AND active = 1 LIMIT 1', [slug]);
      if (rows.length === 0) {
        return sendError(res, 'Page not found', 404);
      }
      return res.status(200).json({
        success: true,
        status: true,
        data: rows[0],
        page: rows[0]
      });
    } catch (err) {
      console.error('[ThemePublicController.getPage]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/menu
   * Dynamic navigation menu
   */
  async getMenu(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT id, parent_id, name, slug, icon, image, order_number 
        FROM aura_menu 
        WHERE status = 1 
        ORDER BY order_number ASC, id ASC
      `);

      return res.status(200).json({
        success: true,
        status: true,
        data: rows,
        menu: rows
      });
    } catch (err) {
      console.error('[ThemePublicController.getMenu]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/posts
   * Knowledge base, academy tracks, and blog posts
   */
  async getPosts(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT id, biller_id, title, slug, category, author, excerpt, body, image, views, badge, duration, published_at
        FROM aura_theme_posts
        WHERE status = 'published'
        ORDER BY id ASC
      `);

      return res.status(200).json({
        success: true,
        status: true,
        data: rows,
        posts: rows
      });
    } catch (err) {
      console.error('[ThemePublicController.getPosts]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/reviews
   * Product reviews
   */
  async getReviews(req, res) {
    try {
      const { product_id } = req.query;
      let query = 'SELECT * FROM aura_theme_reviews WHERE status = 1';
      const params = [];
      if (product_id) {
        query += ' AND product_id = ?';
        params.push(product_id);
      }
      query += ' ORDER BY id DESC LIMIT 50';

      const [rows] = await db.query(query, params);
      return res.status(200).json({
        success: true,
        status: true,
        data: rows,
        reviews: rows
      });
    } catch (err) {
      console.error('[ThemePublicController.getReviews]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * POST /api/reviews
   * Submit product review
   */
  async submitReview(req, res) {
    try {
      const { product_id, rating = 5.0, name, title = '', comment } = req.body;
      if (!product_id || !name || !comment) {
        return sendError(res, 'Product ID, reviewer name, and review comment are required', 400);
      }

      const numRating = Math.max(1, Math.min(5, parseFloat(rating) || 5.0));

      const [result] = await db.query(`
        INSERT INTO aura_theme_reviews (product_id, customer_id, name, rating, title, comment, status)
        VALUES (?, 1, ?, ?, ?, ?, 1)
      `, [product_id, name.trim(), numRating, title ? title.trim() : '', comment.trim()]);

      // Update product rating and reviews count
      await db.query(`
        UPDATE aura_products p
        SET 
          rating = (SELECT AVG(rating) FROM aura_theme_reviews WHERE product_id = p.id AND status = 1),
          reviews_count = (SELECT COUNT(*) FROM aura_theme_reviews WHERE product_id = p.id AND status = 1)
        WHERE id = ?
      `, [product_id]);

      return res.status(201).json({
        success: true,
        status: true,
        message: 'Review submitted successfully',
        data: { id: result.insertId }
      });
    } catch (err) {
      console.error('[ThemePublicController.submitReview]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * POST /api/newsletter
   * Corporate email RFQ / Newsletter subscription
   */
  async submitNewsletter(req, res) {
    try {
      const { email } = req.body;
      if (!email || !email.includes('@') || email.length < 5) {
        return sendError(res, 'Valid corporate email is required', 400);
      }

      const cleanEmail = email.trim().toLowerCase();
      await db.query(`
        INSERT INTO aura_theme_newsletter (email, status)
        VALUES (?, 1)
        ON DUPLICATE KEY UPDATE status = 1
      `, [cleanEmail]);

      return res.status(200).json({
        success: true,
        status: true,
        message: 'Thank you! Your business inquiry has been routed to our B2B procurement desk.'
      });
    } catch (err) {
      console.error('[ThemePublicController.submitNewsletter]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * POST /api/contact
   * Submit inquiry or contact message
   */
  async submitContact(req, res) {
    try {
      const { name, email, phone, subject, message } = req.body;
      if (!name || !email || !message) {
        return sendError(res, 'Name, email, and message are required', 400);
      }

      const [result] = await db.query(`
        INSERT INTO aura_theme_contact_messages (name, email, phone, subject, message, is_read)
        VALUES (?, ?, ?, ?, ?, 0)
      `, [name.trim(), email.trim(), phone ? phone.trim() : null, subject ? subject.trim() : 'General Inquiry', message.trim()]);

      return res.status(201).json({
        success: true,
        status: true,
        message: 'Your inquiry has been received. Our team will contact you shortly.',
        data: { id: result.insertId }
      });
    } catch (err) {
      console.error('[ThemePublicController.submitContact]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/emenu/tables
   * Public read-only list of restaurant tables & floors for QR eMenu table resolution
   */
  async getEmenuTables(req, res) {
    try {
      const emenuActive = await isEmenuModuleActive();
      if (!emenuActive) {
        return res.status(403).json({
          success: false,
          status: false,
          message: 'eMenu module is currently disabled.'
        });
      }

      const [floors] = await db.query('SELECT id, name FROM aura_floors ORDER BY id ASC');
      const [rawTables] = await db.query(`
        SELECT
          n.note_id AS id,
          n.note_id,
          n.name,
          n.floor,
          COALESCE(f.name, n.floor, 'Main Area') AS floor_name,
          COALESCE(n.customer_qty, 4) AS seats,
          LOWER(COALESCE(n.type, 'table')) AS type,
          COALESCE(n.qr_code, '') AS qr_code
        FROM aura_suspended_note n
        LEFT JOIN aura_floors f ON f.id = n.floor
        ORDER BY n.floor ASC, n.note_id ASC
      `);

      return res.status(200).json({
        success: true,
        status: true,
        floors: floors || [],
        tables: rawTables || []
      });
    } catch (err) {
      console.error('[ThemePublicController.getEmenuTables]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * POST /api/orders
   * Place commercial procurement or eMenu QR table order into aura_sales_order, aura_sales,
   * and (for dine-in table QR orders) sync live into POS aura_suspended_bills + Kitchen Display.
   */
  async submitOrder(req, res) {
    try {
      const {
        customer = {},
        items = [],
        deliveryMethod = 'standard',
        paymentMethod = 'khqr',
        notes = '',
        poNumber = '',
        table_id = null,
        table_name = '',
        biller_id = null,
        biller_name = '',
        source = ''
      } = req.body;

      if (!items || items.length === 0) {
        return sendError(res, 'Cannot place order: Cart is empty', 400);
      }

      const orderRef = `AUR-${Math.floor(100000 + Math.random() * 900000)}`;
      const customerName = customer.name || customer.company || 'Direct Procurement Client';
      const customerPhone = customer.phone || '012 345 678';
      const customerEmail = customer.email || 'client@auraglobal.com';
      const customerAddress = customer.address || 'Phnom Penh';

      const normalizedDelivery = String(deliveryMethod || 'standard').toLowerCase();
      const isEmenuOrder = source === 'emenu_table_qr' || normalizedDelivery === 'dine-in' || normalizedDelivery === 'takeaway';

      // Resolve store / biller cleanly
      let effectiveBillerId = Number(biller_id) || Number(items[0]?.shop_id) || 3;
      let effectiveBillerName = biller_name || 'Aura Specialty Coffee';
      if (effectiveBillerId && !biller_name) {
        try {
          const [bRows] = await db.query('SELECT id, name, company FROM aura_companies WHERE id = ? LIMIT 1', [effectiveBillerId]);
          if (bRows && bRows[0]) {
            effectiveBillerName = bRows[0].name || bRows[0].company || effectiveBillerName;
          }
        } catch (_) {}
      }

      // Calculate totals
      let subtotal = 0;
      for (const item of items) {
        const itemQty = parseFloat(item.quantity) || 1;
        const itemPrice = parseFloat(item.price) || 0;
        subtotal += itemQty * itemPrice;
      }

      // Volume bulk discount (commercial orders only; eMenu orders use direct menu prices)
      const bulkDiscount = isEmenuOrder
        ? 0
        : subtotal >= 500
          ? Number((subtotal * 0.10).toFixed(2))
          : subtotal >= 200
            ? Number((subtotal * 0.05).toFixed(2))
            : 0;
      const taxable = Math.max(0, subtotal - bulkDiscount);
      const tax = isEmenuOrder ? 0 : Number((taxable * 0.1).toFixed(2));
      const shipping = (normalizedDelivery === 'pickup' || normalizedDelivery === 'dine-in' || normalizedDelivery === 'takeaway')
        ? 0
        : normalizedDelivery === 'express'
          ? 15
          : subtotal >= 100
            ? 0
            : 10;
      const grandTotal = Number((taxable + tax + shipping).toFixed(2));

      // 1. Insert into aura_sales_order
      const [soResult] = await db.query(`
        INSERT INTO aura_sales_order (
          reference_no, date, customer_id, customer, biller_id, biller, warehouse_id,
          total, product_discount, total_discount, order_tax, total_tax, shipping,
          grand_total, sale_status, order_status, payment_status, total_items,
          created_by, note, payment_method, updated_at
        ) VALUES (?, NOW(), 2, ?, ?, ?, 1, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NOW())
      `, [
        orderRef, customerName, effectiveBillerId, effectiveBillerName,
        subtotal, bulkDiscount, tax, tax, shipping, grandTotal,
        isEmenuOrder ? 'pending' : 'completed',
        isEmenuOrder ? 'pending' : 'completed',
        isEmenuOrder ? 'pending' : 'paid',
        items.length, notes || customer.notes || '', paymentMethod
      ]);

      const salesOrderId = soResult.insertId;

      // 2. Insert items into aura_sale_order_items
      for (const item of items) {
        const itemQty = parseFloat(item.quantity) || 1;
        const itemPrice = parseFloat(item.price) || 0;
        const itemSubtotal = itemQty * itemPrice;

        await db.query(`
          INSERT INTO aura_sale_order_items (
            sale_order_id, product_id, product_code, product_name, product_type,
            unit_price, net_unit_price, real_unit_price, quantity, unit_quantity,
            warehouse_id, subtotal
          ) VALUES (?, ?, ?, ?, 'standard', ?, ?, ?, ?, ?, 1, ?)
        `, [
          salesOrderId, item.id || 1, item.code || `PRD-${item.id}`, item.name || 'Product',
          itemPrice, itemPrice, itemPrice, itemQty, itemQty, itemSubtotal
        ]);
      }

      // 3. Also insert into aura_sales & aura_sale_items for ERP visibility
      const [saleResult] = await db.query(`
        INSERT INTO aura_sales (
          so_id, reference_no, po_number, date, customer_id, customer, biller_id, biller,
          warehouse_id, total, product_discount, total_discount, total_tax, shipping,
          grand_total, sale_status, payment_status, total_items, created_by, note,
          payment_method, paid
        ) VALUES (?, ?, ?, NOW(), 2, ?, ?, ?, 1, ?, 0, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
      `, [
        salesOrderId, orderRef, poNumber || customer.poNumber || `PO-${Date.now()}`,
        customerName, effectiveBillerId, effectiveBillerName,
        subtotal, bulkDiscount, tax, shipping, grandTotal,
        isEmenuOrder ? 'pending' : 'completed',
        isEmenuOrder ? 'pending' : 'paid',
        items.length, notes || '', paymentMethod,
        isEmenuOrder ? 0 : grandTotal
      ]);

      const saleId = saleResult.insertId;

      for (const item of items) {
        const itemQty = parseFloat(item.quantity) || 1;
        const itemPrice = parseFloat(item.price) || 0;
        const itemSubtotal = itemQty * itemPrice;

        await db.query(`
          INSERT INTO aura_sale_items (
            sale_id, product_id, product_code, product_name, product_type,
            unit_price, net_unit_price, real_unit_price, quantity, unit_quantity,
            warehouse_id, subtotal
          ) VALUES (?, ?, ?, ?, 'standard', ?, ?, ?, ?, ?, 1, ?)
        `, [
          saleId, item.id || 1, item.code || `PRD-${item.id}`, item.name || 'Product',
          itemPrice, itemPrice, itemPrice, itemQty, itemQty, itemSubtotal
        ]);
      }

      // 4. For eMenu Table / Takeaway QR Orders, sync into POS live orders & Kitchen Display!
      let posSuspendId = null;
      if (isEmenuOrder && (normalizedDelivery === 'dine-in' || normalizedDelivery === 'takeaway')) {
        try {
          const isTakeaway = normalizedDelivery === 'takeaway';
          let resolvedTableId = !isTakeaway && table_id ? Number(table_id) : null;
          let resolvedTableName = isTakeaway ? 'Takeaway / Walk-in' : String(table_name || '').trim();

          if (!isTakeaway && resolvedTableId) {
            const [tRows] = await db.query('SELECT note_id, name FROM aura_suspended_note WHERE note_id = ? LIMIT 1', [resolvedTableId]);
            if (tRows && tRows[0]) {
              resolvedTableId = tRows[0].note_id;
              resolvedTableName = tRows[0].name;
            }
          } else if (!isTakeaway && resolvedTableName) {
            const [tRows] = await db.query('SELECT note_id, name FROM aura_suspended_note WHERE LOWER(name) = LOWER(?) LIMIT 1', [resolvedTableName]);
            if (tRows && tRows[0]) {
              resolvedTableId = tRows[0].note_id;
              resolvedTableName = tRows[0].name;
            }
          }

          if (isTakeaway || resolvedTableId || resolvedTableName) {
            const qrRef = isTakeaway
              ? `TK-${Date.now().toString().slice(-6)}`
              : `QR-${Date.now().toString().slice(-6)}`;
            const subLabel = isTakeaway ? 'Takeaway QR' : 'eMenu QR';
            const noteLabel = isTakeaway
              ? `Takeaway QR (${customerName})`
              : `${resolvedTableName || `Table #${resolvedTableId}`} (eMenu QR)`;
            const [billRes] = await db.query(`
              INSERT INTO aura_suspended_bills
              (date, refer, customer_id, customer, count, total, original_price, biller_id, warehouse_id, created_by, suspend_note, table_id, table_name, sub_bill_name, bill_status)
              VALUES (NOW(), ?, 2, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, 'open')
            `, [
              qrRef,
              customerName,
              items.length,
              grandTotal,
              grandTotal,
              effectiveBillerId,
              noteLabel,
              isTakeaway ? null : (resolvedTableId || null),
              resolvedTableName || `Table #${resolvedTableId}`,
              subLabel
            ]);
            posSuspendId = billRes.insertId;

            for (const item of items) {
              const qty = parseFloat(item.quantity) || 1;
              const price = parseFloat(item.price) || 0;
              const lineSub = qty * price;
              const comment = [item.variantLabel, item.note, notes].filter(Boolean).join(' • ').slice(0, 240);
              await db.query(`
                INSERT INTO aura_suspended_items
                (suspend_id, product_id, product_code, product_name, net_unit_price, unit_price, real_unit_price, original_price, unit_quantity, quantity, subtotal, product_unit_id, product_unit_code, warehouse_id, comment, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'pending')
              `, [
                posSuspendId,
                item.id || 0,
                item.code || `PRD-${item.id || 0}`,
                item.name || 'Item',
                price,
                price,
                price,
                price,
                qty,
                qty,
                lineSub,
                item.unit_id || null,
                item.unit_name || 'pcs',
                comment
              ]);
            }

            if (!isTakeaway && resolvedTableId) {
              await db.query('UPDATE aura_suspended_note SET status = 1 WHERE note_id = ?', [resolvedTableId]);
            }
          }
        } catch (posSyncErr) {
          console.warn('[ThemePublicController.submitOrder] POS table sync warning:', posSyncErr.message);
        }
      }

      const orderData = {
        orderId: orderRef,
        reference_no: orderRef,
        salesOrderId,
        saleId,
        posSuspendId,
        tableId: table_id || null,
        tableName: table_name || null,
        createdAt: new Date().toISOString(),
        customer: {
          name: customerName,
          phone: customerPhone,
          email: customerEmail,
          address: customerAddress,
          company: customer.company || '',
          taxId: customer.taxId || '',
          poNumber: poNumber || customer.poNumber || ''
        },
        deliveryMethod,
        paymentMethod,
        items,
        subtotal,
        bulkDiscount,
        shipping,
        tax,
        total: grandTotal
      };

      return res.status(201).json({
        success: true,
        status: true,
        message: isEmenuOrder
          ? `Table Order ${orderRef} sent to POS & Kitchen!`
          : `Commercial Order ${orderRef} placed successfully!`,
        data: orderData,
        order: orderData
      });
    } catch (err) {
      console.error('[ThemePublicController.submitOrder]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/orders
   * Retrieve list of confirmed commercial orders
   */
  async getOrders(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT 
          s.id, s.reference_no, s.po_number, s.date, s.customer, s.biller,
          s.total, s.shipping, s.total_tax, s.grand_total, s.sale_status,
          s.payment_status, s.payment_method, s.note, s.total_items
        FROM aura_sales s
        ORDER BY s.id DESC
        LIMIT 50
      `);

      const formatted = rows.map(r => ({
        id: r.id,
        orderId: r.reference_no,
        reference_no: r.reference_no,
        poNumber: r.po_number || '',
        createdAt: r.date,
        customer: {
          name: r.customer,
          phone: '',
          email: '',
          address: ''
        },
        biller: r.biller,
        subtotal: parseFloat(r.total) || 0,
        shipping: parseFloat(r.shipping) || 0,
        tax: parseFloat(r.total_tax) || 0,
        total: parseFloat(r.grand_total) || 0,
        status: r.sale_status || 'completed',
        paymentStatus: r.payment_status || 'paid',
        paymentMethod: r.payment_method || 'khqr',
        totalItems: r.total_items || 1,
        items: []
      }));

      return res.status(200).json({
        success: true,
        status: true,
        data: formatted,
        orders: formatted
      });
    } catch (err) {
      console.error('[ThemePublicController.getOrders]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/currencies
   */
  async getCurrencies(req, res) {
    try {
      let defaultCurrency = 'USD';
      try {
        const [setRows] = await db.query('SELECT default_currency FROM aura_settings WHERE setting_id = 1 LIMIT 1');
        if (setRows[0]?.default_currency) defaultCurrency = setRows[0].default_currency;
      } catch (_) {}

      const [rows] = await db.query('SELECT id, code, name, rate, symbol FROM aura_currencies ORDER BY (CASE WHEN code = ? THEN 0 ELSE 1 END), id ASC', [defaultCurrency]);
      return res.status(200).json({
        success: true,
        status: true,
        default_currency: defaultCurrency,
        data: rows,
        currencies: rows
      });
    } catch (err) {
      console.error('[ThemePublicController.getCurrencies]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/branches
   */
  async getBranches(req, res) {
    try {
      const [rows] = await db.query(`
        SELECT id, code, name, address, phone, email
        FROM aura_warehouses
        ORDER BY id ASC
      `);

      const branches = rows.length > 0 ? rows : [
        { id: 1, name: 'Phnom Penh Flagship Hub', address: 'No. 128 Norodom Blvd, Daun Penh', city: 'Phnom Penh' },
        { id: 2, name: 'Bangkok Fulfillment Center', address: 'Sathorn Industrial Logistics Park', city: 'Bangkok' },
        { id: 3, name: 'Rayong Cross-Border Yard', address: 'Eastern Seaboard Freight Terminal', city: 'Rayong' }
      ];

      return res.status(200).json({
        success: true,
        status: true,
        data: branches,
        branches: branches
      });
    } catch (err) {
      console.error('[ThemePublicController.getBranches]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * POST /api/register
   * Public customer account registration for the storefront
   */
  async registerCustomer(req, res) {
    try {
      const { fullName, email, phone, password, memberType } = req.body;
      if (!email || !fullName) {
        return sendError(res, 'Full name and email are required.', 400);
      }

      // Check if email already registered in aura_users
      const [existingUsers] = await db.query('SELECT id FROM aura_users WHERE email = ? LIMIT 1', [email]);
      if (existingUsers.length > 0) {
        return sendError(res, 'An account with this email address already exists.', 409);
      }

      let hashedPassword = password || '123456';
      try {
        const bcrypt = require('bcryptjs');
        hashedPassword = await bcrypt.hash(password || '123456', 10);
      } catch (_) {}

      const username = email.split('@')[0] + '_' + Math.floor(100 + Math.random() * 900);
      const nameParts = fullName.trim().split(' ');
      const firstName = nameParts[0] || fullName;
      const lastName = nameParts.slice(1).join(' ') || '';

      // Always assign 'customer' role (group_id = 4) by default for storefront website registration
      const [groups] = await db.query(
        "SELECT id, name FROM aura_groups WHERE LOWER(name) = 'customer' LIMIT 1"
      );
      const customerGroupId = groups && groups.length > 0 ? Number(groups[0].id) : 4;

      const crypto = require('crypto');
      const userUuid = crypto.randomUUID ? crypto.randomUUID() : `usr-${Date.now()}-${Math.floor(Math.random()*1000)}`;

      // Insert customer user in aura_users with group_id = customerGroupId (customer role)
      const [userResult] = await db.query(`
        INSERT INTO aura_users (
          uuid, username, password, password_hash, password_algo, email, first_name, last_name,
          phone, group_id, role, active, status, register_source, created_on, created_at
        ) VALUES (?, ?, ?, ?, 'bcrypt', ?, ?, ?, ?, ?, 'customer', 1, 'active', 'website', UNIX_TIMESTAMP(), NOW())
      `, [userUuid, username, hashedPassword, hashedPassword, email, firstName, lastName, phone || '', customerGroupId]);

      const newUserId = userResult.insertId;

      // Also create a customer entry in aura_companies
      try {
        await db.query(`
          INSERT INTO aura_companies (group_id, group_name, customer_group_id, customer_group_name, name, company, email, phone)
          VALUES (?, 'customer', 1, 'General', ?, ?, ?, ?)
        `, [customerGroupId, fullName, fullName, email, phone || '']);
      } catch (_) {}

      let token = `aura_jwt_${newUserId}_${Date.now()}`;
      try {
        const jwt = require('jsonwebtoken');
        const { access_token_key } = require('../../config/utill/helper');
        token = jwt.sign(
          { id: newUserId, username, email, group_id: customerGroupId, role: 'customer', area: 'website' },
          access_token_key || 'secret',
          { expiresIn: '7d' }
        );
      } catch (_) {}

      const userProfile = {
        id: newUserId,
        name: fullName,
        username,
        email,
        phone: phone || '',
        role: 'customer',
        group_id: customerGroupId,
        token
      };

      return res.status(201).json({
        success: true,
        status: true,
        message: 'Account successfully registered with customer role!',
        data: userProfile,
        user: userProfile,
        token
      });
    } catch (err) {
      console.error('[ThemePublicController.registerCustomer]', err);
      return sendError(res, err.message, 500);
    }
  },

  /**
   * GET /api/billers (Stores & Corporate Billers)
   * Strictly aura_companies where group_name = 'biller' and (group_id IS NULL or group_id = 0)
   */
  async getBillers(req, res) {
    try {
      let filterSql = "WHERE c.group_name = 'biller'";
      const params = [];

      // Check scoping for standard biller user
      const isSuperAdmin = req.user && (Number(req.user.group_id) === 1 || Number(req.user.group_id) === 2 || req.user.role === 'owner' || req.user.role === 'admin');
      if (req.user && !isSuperAdmin && req.user.biller_id) {
        filterSql += " AND c.id = ?";
        params.push(req.user.biller_id);
      }

      const [billers] = await db.query(`
        SELECT 
          c.id, c.code, c.name, c.company, c.name_kh, c.company_kh, c.slug, c.address, c.address_kh,
          c.warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
          c.phone, c.email, c.city, c.country, c.logo, c.logo_url, c.banner,
          c.vat_no, c.theme_color,
          c.currency_code, c.currency_symbol, c.rating, c.reviews_count,
          c.operating_hours,
          COUNT(DISTINCT pr.project_id) AS projects_count,
          COUNT(DISTINCT p.id) AS products_count
        FROM aura_companies c
        LEFT JOIN aura_warehouses w ON w.id = c.warehouse_id
        LEFT JOIN aura_projects pr ON pr.biller_id = c.id
        LEFT JOIN aura_products p ON p.biller_id = c.id
        ${filterSql}
        GROUP BY c.id, c.warehouse_id, w.name, w.code
        ORDER BY c.id ASC
      `, params);

      return sendSuccess(res, billers, 'Billers fetched successfully');
    } catch (err) {
      console.error('[ThemePublicController.getBillers]', err);
      return sendError(res, 'Failed to fetch billers: ' + err.message, 500);
    }
  },

  /**
   * GET /api/projects
   * Projects by biller_id (aura_projects where biller_id = companies.id)
   */
  async getProjects(req, res) {
    try {
      const { biller_id, status } = req.query;
      let sql = `
        SELECT 
          p.project_id, p.project_name, p.project_code, p.biller_id,
          c.name AS biller_name, c.company AS biller_company,
          p.start_date, p.end_date, p.target, p.description, p.status, p.approve_status
        FROM aura_projects p
        LEFT JOIN aura_companies c ON c.id = p.biller_id
        WHERE 1=1
      `;
      const params = [];

      if (biller_id && biller_id !== 'all') {
        sql += ' AND p.biller_id = ?';
        params.push(biller_id);
      }

      if (status && status !== 'all') {
        sql += ' AND p.status = ?';
        params.push(status);
      }

      sql += ' ORDER BY p.project_id ASC';

      const [projects] = await db.query(sql, params);
      return sendSuccess(res, projects, 'Projects fetched successfully');
    } catch (err) {
      console.error('[ThemePublicController.getProjects]', err);
      return sendError(res, 'Failed to fetch projects: ' + err.message, 500);
    }
  },

  /**
   * GET /api/units
   */
  async getUnits(req, res) {
    try {
      const [units] = await db.query(`SELECT id, code, name FROM aura_units ORDER BY id ASC`);
      return sendSuccess(res, units, 'Units fetched successfully');
    } catch (err) {
      return sendSuccess(res, [
        { id: 1, code: 'pc', name: 'Piece (pc)' },
        { id: 2, code: 'box', name: 'Box' },
        { id: 3, code: 'kg', name: 'Kilogram (kg)' },
        { id: 4, code: 'pack', name: 'Pack' },
        { id: 5, code: 'case', name: 'Case / Carton' }
      ], 'Units fallback');
    }
  },

  /**
   * GET /api/warehouses
   */
  async getWarehouses(req, res) {
    try {
      const [wh] = await db.query(`
        SELECT id, code, name, address, parent_id, COALESCE(is_group, 0) AS is_group,
               biller_id, saleable, COALESCE(status, 'active') AS status
        FROM aura_warehouses
        WHERE COALESCE(status, 'active') = 'active'
        ORDER BY COALESCE(is_group, 0) DESC, COALESCE(parent_id, id) ASC, id ASC
      `);
      return sendSuccess(res, wh, 'Warehouses fetched successfully');
    } catch (err) {
      return sendSuccess(res, [
        { id: 1, code: 'HQ', name: 'Central Warehouse Phnom Penh' },
        { id: 2, code: 'W2', name: 'Showroom Store' }
      ], 'Warehouses fallback');
    }
  },

  /**
   * POST /api/products (Delegates directly to InventoryModel.createProduct — Single Source of Truth)
   */
  async createProduct(req, res) {
    try {
      const created = await InventoryModel.createProduct(req.body);
      return sendSuccess(res, created, 'Product created successfully in Inventory', null, 201);
    } catch (err) {
      console.error('[ThemePublicController.createProduct]', err);
      return sendError(res, 'Failed to create product: ' + err.message, 400);
    }
  },

  /**
   * PUT /api/products/:id (Delegates directly to InventoryModel.updateProduct — Single Source of Truth)
   */
  async updateProduct(req, res) {
    try {
      const { id } = req.params;
      const updated = await InventoryModel.updateProduct(id, req.body);
      return sendSuccess(res, updated, 'Product updated successfully in Inventory');
    } catch (err) {
      console.error('[ThemePublicController.updateProduct]', err);
      return sendError(res, 'Failed to update product: ' + err.message, 400);
    }
  },

  /**
   * POST /api/shops & PUT /api/shops/:id — Save Store (aura_companies where group_name = 'biller')
   */
  async saveShop(req, res) {
    try {
      const id = req.params.id || req.body.id;
      const {
        name,
        company,
        code,
        slug,
        tagline,
        summary,
        address,
        city = 'Phnom Penh',
        phone = '',
        email = '',
        logo = null,
        banner = null,
        heroImage = null,
        theme_color = '#2563eb',
        operating_hours = '8:00 AM - 9:00 PM',
        emenu_enabled,
        telegram_enabled
      } = req.body;

      if (!name || !String(name).trim()) {
        return sendError(res, 'Store name is required', 400);
      }

      const cleanName = String(name).trim();
      const cleanSlug = (slug || code || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/(^-|-$)/g, '');
      const cleanTagline = tagline || summary || 'Official Verified Partner Store';
      const cleanBanner = banner || heroImage || null;
      const emenuFlag = emenu_enabled === undefined
        ? null
        : ((emenu_enabled === true || emenu_enabled === 1 || emenu_enabled === '1' || emenu_enabled === 'true') ? 1 : 0);
      const telegramFlag = telegram_enabled === undefined
        ? null
        : ((telegram_enabled === true || telegram_enabled === 1 || telegram_enabled === '1' || telegram_enabled === 'true') ? 1 : 0);

      if (id && /^\d+$/.test(String(id))) {
        await db.query(`
          UPDATE aura_companies
          SET name = ?, company = ?, code = ?, slug = ?, store_slug = ?,
              tagline = ?, address = ?, city = ?, phone = ?, email = ?,
              logo = COALESCE(?, logo), banner = COALESCE(?, banner),
              theme_color = ?, operating_hours = ?,
              emenu_enabled = COALESCE(?, emenu_enabled),
              telegram_enabled = COALESCE(?, telegram_enabled)
          WHERE id = ? AND group_name = 'biller'
        `, [
          cleanName,
          company || cleanName,
          code || cleanSlug,
          cleanSlug,
          cleanSlug,
          cleanTagline,
          address || 'Phnom Penh, Cambodia',
          city,
          phone,
          email,
          logo,
          cleanBanner,
          theme_color,
          operating_hours,
          emenuFlag,
          telegramFlag,
          parseInt(id)
        ]);
        return sendSuccess(res, { id: parseInt(id), name: cleanName, slug: cleanSlug, emenu_enabled: emenuFlag !== null ? Boolean(emenuFlag) : undefined, telegram_enabled: telegramFlag !== null ? Boolean(telegramFlag) : undefined }, 'Store updated successfully');
      } else {
        const [ins] = await db.query(`
          INSERT INTO aura_companies (
            group_name, group_id, code, name, company, slug, store_slug,
            tagline, address, city, country, phone, email, logo, banner,
            theme_color, operating_hours, emenu_enabled, telegram_enabled, rating, reviews_count
          ) VALUES (
            'biller', NULL, ?, ?, ?, ?, ?,
            ?, ?, ?, 'Cambodia', ?, ?, ?, ?,
            ?, ?, ?, ?, 5.0, 1
          )
        `, [
          code || cleanSlug,
          cleanName,
          company || cleanName,
          cleanSlug,
          cleanSlug,
          cleanTagline,
          address || 'Phnom Penh, Cambodia',
          city,
          phone,
          email,
          logo,
          cleanBanner,
          theme_color,
          operating_hours,
          emenuFlag !== null ? emenuFlag : 0,
          telegramFlag !== null ? telegramFlag : 1
        ]);
        return sendSuccess(res, { id: ins.insertId, name: cleanName, slug: cleanSlug, emenu_enabled: Boolean(emenuFlag), telegram_enabled: telegramFlag !== null ? Boolean(telegramFlag) : true }, 'Store created successfully', null, 201);
      }
    } catch (err) {
      console.error('[ThemePublicController.saveShop]', err);
      return sendError(res, 'Failed to save store: ' + err.message, 500);
    }
  },

  /**
   * PATCH /api/shops/:id/emenu & PUT /api/shops/:id/emenu
   * Toggle per-store eMenu availability
   */
  async toggleShopEmenu(req, res) {
    try {
      const { id } = req.params;
      const { emenu_enabled } = req.body || {};

      const [rows] = await db.query(
        "SELECT id, name, slug, COALESCE(emenu_enabled, 0) AS emenu_enabled FROM aura_companies WHERE id = ? AND group_name = 'biller' LIMIT 1",
        [id]
      );
      if (!rows || rows.length === 0) {
        return sendError(res, 'Store not found', 404);
      }

      const nextFlag = emenu_enabled !== undefined
        ? ((emenu_enabled === true || emenu_enabled === 1 || emenu_enabled === '1' || emenu_enabled === 'true') ? 1 : 0)
        : (Number(rows[0].emenu_enabled) === 1 ? 0 : 1);

      await db.query(
        "UPDATE aura_companies SET emenu_enabled = ?, updated_at = NOW() WHERE id = ? AND group_name = 'biller'",
        [nextFlag, id]
      );

      return sendSuccess(
        res,
        { id: Number(id), slug: rows[0].slug, emenu_enabled: Boolean(nextFlag) },
        `Store eMenu ${nextFlag ? 'enabled' : 'disabled'} successfully`
      );
    } catch (err) {
      console.error('[ThemePublicController.toggleShopEmenu]', err);
      return sendError(res, 'Failed to toggle store eMenu: ' + err.message, 500);
    }
  },

  /**
   * PATCH /api/shops/:id/telegram & PUT /api/shops/:id/telegram
   * Toggle per-store Telegram Mini App availability
   */
  async toggleShopTelegram(req, res) {
    try {
      const { id } = req.params;
      const { telegram_enabled } = req.body || {};

      const [rows] = await db.query(
        "SELECT id, name, slug, COALESCE(telegram_enabled, 1) AS telegram_enabled FROM aura_companies WHERE id = ? AND group_name = 'biller' LIMIT 1",
        [id]
      );
      if (!rows || rows.length === 0) {
        return sendError(res, 'Store not found', 404);
      }

      const nextFlag = telegram_enabled !== undefined
        ? ((telegram_enabled === true || telegram_enabled === 1 || telegram_enabled === '1' || telegram_enabled === 'true') ? 1 : 0)
        : (Number(rows[0].telegram_enabled) === 1 ? 0 : 1);

      await db.query(
        "UPDATE aura_companies SET telegram_enabled = ?, updated_at = NOW() WHERE id = ? AND group_name = 'biller'",
        [nextFlag, id]
      );

      return sendSuccess(
        res,
        { id: Number(id), slug: rows[0].slug, telegram_enabled: Boolean(nextFlag) },
        `Store Telegram Mini App ${nextFlag ? 'enabled' : 'disabled'} successfully`
      );
    } catch (err) {
      console.error('[ThemePublicController.toggleShopTelegram]', err);
      return sendError(res, 'Failed to toggle store Telegram Mini App: ' + err.message, 500);
    }
  },

  /**
   * POST /api/banners & PUT /api/banners/:id — Save Hero Banner (aura_theme_banners)
   */
  async saveBanner(req, res) {
    try {
      const rawId = req.params.id || req.body.bannerId || req.body.id;
      const numericId = rawId ? String(rawId).replace(/^promo-/, '') : null;
      const {
        biller_id = 3,
        title,
        subtitle = '',
        image = '',
        link_url,
        link,
        button_text,
        buttonText,
        badge = 'SPECIAL OFFER',
        status = 1,
        active = true,
        sort_order = 1
      } = req.body;

      if (!title || !String(title).trim()) {
        return sendError(res, 'Banner title is required', 400);
      }

      const finalLink = link_url || link || '/products';
      const finalBtn = button_text || buttonText || 'Shop Now';
      const finalStatus = (status === 0 || active === false) ? 0 : 1;

      if (numericId && /^\d+$/.test(numericId)) {
        await db.query(`
          UPDATE aura_theme_banners
          SET biller_id = ?, title = ?, subtitle = ?, image = COALESCE(?, image),
              link_url = ?, button_text = ?, badge = ?, status = ?, sort_order = ?
          WHERE id = ?
        `, [
          parseInt(biller_id) || 3,
          title.trim(),
          subtitle,
          image || null,
          finalLink,
          finalBtn,
          badge,
          finalStatus,
          parseInt(sort_order) || 1,
          parseInt(numericId)
        ]);
        return sendSuccess(res, { id: parseInt(numericId), title }, 'Hero banner updated successfully');
      } else {
        const [ins] = await db.query(`
          INSERT INTO aura_theme_banners (
            biller_id, title, subtitle, image, link_url, button_text, badge, status, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          parseInt(biller_id) || 3,
          title.trim(),
          subtitle,
          image || '/assets/uploads/no_image.png',
          finalLink,
          finalBtn,
          badge,
          finalStatus,
          parseInt(sort_order) || 1
        ]);
        return sendSuccess(res, { id: ins.insertId, title }, 'Hero banner created successfully', null, 201);
      }
    } catch (err) {
      console.error('[ThemePublicController.saveBanner]', err);
      return sendError(res, 'Failed to save banner: ' + err.message, 500);
    }
  },

  /**
   * DELETE /api/banners/:id — Delete Hero Banner
   */
  async deleteBanner(req, res) {
    try {
      const numericId = String(req.params.id || '').replace(/^promo-/, '');
      if (!/^\d+$/.test(numericId)) {
        return sendError(res, 'Invalid banner ID', 400);
      }
      await db.query('DELETE FROM aura_theme_banners WHERE id = ?', [parseInt(numericId)]);
      return sendSuccess(res, { id: parseInt(numericId) }, 'Banner deleted successfully');
    } catch (err) {
      console.error('[ThemePublicController.deleteBanner]', err);
      return sendError(res, 'Failed to delete banner: ' + err.message, 500);
    }
  },

  /**
   * POST /api/shop-settings & PUT /api/shop-settings — Update Website Branding & Contact Settings
   */
  async saveShopSettings(req, res) {
    try {
      const {
        shopName,
        site_name,
        storefront_title,
        tagline,
        site_tagline,
        description,
        phone,
        support_phone,
        email,
        support_email,
        address,
        logo,
        site_logo,
        facebook,
        facebook_url,
        twitter,
        instagram,
        primaryColor,
        accentColor,
        currency,
        owner_telegram_username,
        owner_telegram_phone,
        telegram_bot_username,
        announcement_bar,
        min_order_amount,
        free_delivery_threshold,
        exchange_rate_khr,
        admin_login_ui
      } = req.body;

      const hasBrandingFields = [
        storefront_title, shopName, site_name, tagline, site_tagline,
        description, phone, support_phone, email, support_email,
        address, logo, site_logo, facebook, facebook_url, twitter, instagram,
        primaryColor, accentColor, currency, owner_telegram_username,
        owner_telegram_phone, telegram_bot_username, announcement_bar,
        min_order_amount, free_delivery_threshold, exchange_rate_khr
      ].some((v) => v !== undefined);

      if (hasBrandingFields) {
        const finalName = storefront_title || shopName || site_name || undefined;
        const finalTagline = tagline || site_tagline || undefined;
        const finalPhone = support_phone || phone;
        const finalEmail = support_email || email;
        const finalLogo = site_logo || logo;
        const finalFacebook = facebook_url || facebook;

        // Update aura_shop_settings
        try {
          const [rows] = await db.query('SELECT shop_id FROM aura_shop_settings LIMIT 1');
          if (rows && rows.length > 0) {
            await db.query(`
              UPDATE aura_shop_settings
              SET shop_name = COALESCE(?, shop_name), description = COALESCE(?, description),
                  phone = COALESCE(?, phone),
                  email = COALESCE(?, email), logo = COALESCE(?, logo),
                  facebook = COALESCE(?, facebook), twitter = COALESCE(?, twitter), instagram = COALESCE(?, instagram)
              WHERE shop_id = ?
            `, [finalName || null, description || finalTagline || null, finalPhone || null, finalEmail || null, finalLogo || null, finalFacebook || null, twitter || null, instagram || null, rows[0].shop_id]);
          }
        } catch (_) {}

        // Update aura_theme_settings branding keys
        const kvPairs = [
          ['site_name', finalName],
          ['site_tagline', finalTagline],
          ['contact_phone', finalPhone],
          ['contact_email', finalEmail],
          ['contact_address', address],
          ['theme_primary_color', primaryColor],
          ['theme_accent_color', accentColor],
          ['currency_default', currency],
          ['owner_telegram_username', owner_telegram_username],
          ['owner_telegram_phone', owner_telegram_phone],
          ['telegram_bot_username', telegram_bot_username],
          ['announcement_bar', announcement_bar],
          ['min_order_amount', min_order_amount],
          ['free_delivery_threshold', free_delivery_threshold],
          ['exchange_rate_khr', exchange_rate_khr],
          ['facebook_url', finalFacebook]
        ];
        for (const [k, v] of kvPairs) {
          if (v !== undefined && v !== null) {
            try {
              await db.query(`
                INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value)
                VALUES (1, ?, ?)
                ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
              `, [k, String(v)]);
            } catch (_) {}
          }
        }
      }

      if (admin_login_ui !== undefined && admin_login_ui !== null) {
        const serializedLoginUi = typeof admin_login_ui === 'string'
          ? admin_login_ui
          : JSON.stringify(admin_login_ui);
        await db.query(`
          INSERT INTO aura_theme_settings (biller_id, setting_key, setting_value)
          VALUES (1, 'admin_login_ui', ?)
          ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
        `, [serializedLoginUi]);
      }

      return sendSuccess(res, req.body, 'Website settings updated successfully');
    } catch (err) {
      console.error('[ThemePublicController.saveShopSettings]', err);
      return sendError(res, 'Failed to save website settings: ' + err.message, 500);
    }
  }
};

module.exports = ThemePublicController;
