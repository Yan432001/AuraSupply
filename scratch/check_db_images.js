const pool = require('../API/app/config/dbPool.js');

async function main() {
  try {
    const [p] = await pool.query("SELECT COUNT(id) as c FROM aura_products WHERE image LIKE '%unsplash%'");
    console.log('aura_products unsplash:', p[0].c);

    const [items] = await pool.query("SELECT COUNT(id) as c FROM items WHERE image_url LIKE '%unsplash%'");
    console.log('items unsplash:', items[0].c);

    const [cats] = await pool.query("SELECT COUNT(id) as c FROM aura_categories WHERE image LIKE '%unsplash%'");
    console.log('aura_categories unsplash:', cats[0].c);

    const [posts] = await pool.query("SELECT COUNT(id) as c FROM aura_theme_posts WHERE image LIKE '%unsplash%'");
    console.log('aura_theme_posts unsplash:', posts[0].c);
  } catch (err) {
    console.error('Check error:', err);
  } finally {
    process.exit(0);
  }
}

main();
