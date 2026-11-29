const pool = require('../API/app/config/dbPool.js');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const ASSETS_PRODUCTS_DIR = path.resolve(__dirname, '../assets/products');
if (!fs.existsSync(ASSETS_PRODUCTS_DIR)) {
  fs.mkdirSync(ASSETS_PRODUCTS_DIR, { recursive: true });
}

function downloadImage(url, destPath) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, { timeout: 8000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadImage(res.headers.location, destPath).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`Failed with status ${res.statusCode}`));
      }
      const file = fs.createWriteStream(destPath);
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve(true);
      });
      file.on('error', (err) => {
        fs.unlink(destPath, () => {});
        reject(err);
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

async function main() {
  try {
    const [products] = await pool.query(
      "SELECT id, code, name, image FROM aura_products WHERE image LIKE '%unsplash%' ORDER BY id ASC"
    );
    console.log(`Found ${products.length} products with unsplash links to download & localize.`);

    let successCount = 0;
    let fallbackCount = 0;

    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      const safeCode = (p.code || `prd_${p.id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `product_${p.id}_${safeCode}.jpg`;
      const localFilePath = path.join(ASSETS_PRODUCTS_DIR, filename);
      const dbPath = `/assets/products/${filename}`;

      try {
        if (!fs.existsSync(localFilePath) || fs.statSync(localFilePath).size < 100) {
          await downloadImage(p.image, localFilePath);
        }
        await pool.query("UPDATE aura_products SET image = ? WHERE id = ?", [dbPath, p.id]);
        successCount++;
        if (successCount % 10 === 0 || successCount === products.length) {
          console.log(`Progress: ${successCount}/${products.length} images saved to assets/products & DB updated.`);
        }
      } catch (err) {
        console.warn(`Could not download image for product #${p.id} (${p.code}): ${err.message}. Using fallback.`);
        const fallback = '/assets/uploads/no_image.png';
        await pool.query("UPDATE aura_products SET image = ? WHERE id = ?", [fallback, p.id]);
        fallbackCount++;
      }
    }

    console.log(`Finished! Successfully downloaded & stored in assets: ${successCount}. Fallbacks: ${fallbackCount}.`);
  } catch (err) {
    console.error('Migration error:', err);
  } finally {
    process.exit(0);
  }
}

main();
