const db = require('../app/config/utill/connection');

async function fixTriggers() {
  try {
    await db.query('DROP TRIGGER IF EXISTS insertStock');
    await db.query(`
      CREATE TRIGGER insertStock AFTER INSERT ON aura_stock_movement FOR EACH ROW BEGIN
        SET @total_qty = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = NEW.product_id );
        SET @total_weight = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = NEW.product_id );

        UPDATE aura_products 
        SET quantity = IFNULL(@total_qty, 0), weight = IFNULL(@total_weight, 0)
        WHERE id = NEW.product_id;
        
        SET @qty = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id );
        SET @weight = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id );

        IF EXISTS ( SELECT product_id FROM aura_warehouses_products WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id ) THEN
          UPDATE aura_warehouses_products 
          SET quantity = IFNULL(@qty, 0), weight = IFNULL(@weight, 0)
          WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id;
        ELSE 
          INSERT INTO aura_warehouses_products ( product_id, warehouse_id, quantity, weight )
          VALUES ( NEW.product_id, NEW.warehouse_id, IFNULL(@qty, 0), IFNULL(@weight, 0) );
        END IF;

        IF ( NEW.option_id > 0 ) THEN
          SET @opt_qty = (
            SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id 
          );
          SET @opt_weight = (
            SELECT SUM(weight) AS weight FROM aura_stock_movement 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id 
          );
          IF EXISTS ( SELECT product_id FROM aura_warehouses_products_variants WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id ) THEN
            UPDATE aura_warehouses_products_variants 
            SET quantity = IFNULL(@opt_qty, 0), weight = IFNULL(@opt_weight, 0)
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id;
          ELSE 
            INSERT INTO aura_warehouses_products_variants ( product_id, warehouse_id, quantity, weight, option_id )
            VALUES ( NEW.product_id, NEW.warehouse_id, IFNULL(@opt_qty, 0), IFNULL(@opt_weight, 0), NEW.option_id );
          END IF;
        END IF;

        IF ( NEW.serial_no <> '' AND NEW.serial_no IS NOT NULL ) THEN
          IF EXISTS ( SELECT product_id FROM aura_product_serials WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial = NEW.serial_no ) THEN
            SET @serial_qty = (
              SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
              WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial_no = NEW.serial_no 
            );
            IF ( @serial_qty < 0 ) THEN
              SET @inaction = 1;
            ELSE 
              SET @inaction = 0;
            END IF;
            UPDATE aura_product_serials 
            SET inactive = @inaction 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial = NEW.serial_no;
          END IF;
        END IF;
      END
    `);
    console.log('Successfully recreated insertStock trigger with IFNULL guards!');

    // Recreate updateStock trigger with IFNULL guards
    await db.query('DROP TRIGGER IF EXISTS updateStock');
    await db.query(`
      CREATE TRIGGER updateStock AFTER UPDATE ON aura_stock_movement FOR EACH ROW BEGIN
        SET @total_qty = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = NEW.product_id );
        SET @total_weight = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = NEW.product_id );
        UPDATE aura_products 
        SET quantity = IFNULL(@total_qty, 0), weight = IFNULL(@total_weight, 0)
        WHERE id = NEW.product_id;
        
        SET @qty_new = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id );
        SET @weight_new = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id );

        IF EXISTS ( SELECT product_id FROM aura_warehouses_products WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id ) THEN
          UPDATE aura_warehouses_products 
          SET quantity = IFNULL(@qty_new, 0), weight = IFNULL(@weight_new, 0)
          WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id;
        ELSE 
          INSERT INTO aura_warehouses_products ( product_id, warehouse_id, quantity, weight )
          VALUES ( NEW.product_id, NEW.warehouse_id, IFNULL(@qty_new, 0), IFNULL(@weight_new, 0) );
        END IF;

        IF ( NEW.option_id > 0 ) THEN
          SET @opt_qty = (
            SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id 
          );
          SET @opt_weight = (
            SELECT SUM(weight) AS weight FROM aura_stock_movement 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id 
          );
          IF EXISTS ( SELECT product_id FROM aura_warehouses_products_variants WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id ) THEN
            UPDATE aura_warehouses_products_variants 
            SET quantity = IFNULL(@opt_qty, 0), weight = IFNULL(@opt_weight, 0)
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND option_id = NEW.option_id;
          ELSE 
            INSERT INTO aura_warehouses_products_variants ( product_id, warehouse_id, quantity, weight, option_id )
            VALUES ( NEW.product_id, NEW.warehouse_id, IFNULL(@opt_qty, 0), IFNULL(@opt_weight, 0), NEW.option_id );
          END IF;
        END IF;

        SET @total_qty_old = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = OLD.product_id );
        SET @total_weight_old = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = OLD.product_id );

        UPDATE aura_products 
        SET quantity = IFNULL(@total_qty_old, 0), weight = IFNULL(@total_weight_old, 0)
        WHERE id = OLD.product_id;
        
        SET @qty_old = ( SELECT SUM(quantity) AS qoh FROM aura_stock_movement WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id );
        SET @weight_old = ( SELECT SUM(weight) AS weight FROM aura_stock_movement WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id );

        UPDATE aura_warehouses_products 
        SET quantity = IFNULL(@qty_old, 0), weight = IFNULL(@weight_old, 0)
        WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id;

        IF ( OLD.option_id > 0 ) THEN
          SET @opt_qty_old = (
            SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
            WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND option_id = OLD.option_id 
          );
          SET @opt_weight_old = (
            SELECT SUM(weight) AS weight FROM aura_stock_movement 
            WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND option_id = OLD.option_id 
          );
          UPDATE aura_warehouses_products_variants 
          SET quantity = IFNULL(@opt_qty_old, 0), weight = IFNULL(@opt_weight_old, 0)
          WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND option_id = OLD.option_id;
        END IF;

        IF ( NEW.serial_no <> '' AND NEW.serial_no IS NOT NULL ) THEN
          IF EXISTS ( SELECT product_id FROM aura_product_serials WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial = NEW.serial_no ) THEN
            SET @serial_qty = (
              SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
              WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial_no = NEW.serial_no 
            );
            IF ( @serial_qty < 0 ) THEN
              SET @inaction = 1;
            ELSE 
              SET @inaction = 0;
            END IF;
            UPDATE aura_product_serials 
            SET inactive = @inaction 
            WHERE product_id = NEW.product_id AND warehouse_id = NEW.warehouse_id AND serial = NEW.serial_no;
          END IF;
        END IF;

        IF ( OLD.serial_no <> '' AND OLD.serial_no IS NOT NULL ) THEN
          IF EXISTS ( SELECT product_id FROM aura_product_serials WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND serial = OLD.serial_no ) THEN
            SET @old_serial_qty = (
              SELECT SUM(quantity) AS qoh FROM aura_stock_movement 
              WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND serial_no = OLD.serial_no 
            );
            IF ( @old_serial_qty < 0 ) THEN
              SET @inaction = 1;
            ELSE 
              SET @inaction = 0;
            END IF;
            UPDATE aura_product_serials 
            SET inactive = @inaction 
            WHERE product_id = OLD.product_id AND warehouse_id = OLD.warehouse_id AND serial = OLD.serial_no;
          END IF;
        END IF;
      END
    `);
    console.log('Successfully recreated updateStock trigger with IFNULL guards!');
    process.exit(0);
  } catch (err) {
    console.error('Error fixing triggers:', err);
    process.exit(1);
  }
}

fixTriggers();
