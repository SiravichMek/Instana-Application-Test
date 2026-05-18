-- Create database schema for e-commerce demo

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
    total_price DECIMAL(10, 2) NOT NULL CHECK (total_price >= 0),
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Inventory table
CREATE TABLE IF NOT EXISTS inventory (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_orders_product_id ON orders(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_stock ON inventory(stock);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_inventory_updated_at BEFORE UPDATE ON inventory
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert sample inventory data
INSERT INTO inventory (name, stock, price) VALUES
    ('Laptop Pro 15"', 50, 1299.99),
    ('Wireless Mouse', 150, 29.99),
    ('Mechanical Keyboard', 75, 89.99),
    ('USB-C Hub', 200, 49.99),
    ('Monitor 27" 4K', 30, 599.99),
    ('Webcam HD', 100, 79.99),
    ('Headphones Noise-Canceling', 60, 249.99),
    ('External SSD 1TB', 80, 149.99),
    ('Laptop Stand', 120, 39.99),
    ('Cable Management Kit', 250, 19.99)
ON CONFLICT DO NOTHING;

-- Insert sample orders for demo purposes
INSERT INTO orders (product_id, quantity, unit_price, total_price, status) VALUES
    (1, 2, 1299.99, 2599.98, 'completed'),
    (2, 5, 29.99, 149.95, 'completed'),
    (3, 1, 89.99, 89.99, 'pending'),
    (5, 1, 599.99, 599.99, 'completed'),
    (7, 2, 249.99, 499.98, 'pending')
ON CONFLICT DO NOTHING;

-- Grant permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;

-- Display initialization summary
DO $$
DECLARE
    order_count INTEGER;
    inventory_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO order_count FROM orders;
    SELECT COUNT(*) INTO inventory_count FROM inventory;
    
    RAISE NOTICE 'Database initialization completed successfully';
    RAISE NOTICE 'Orders table: % records', order_count;
    RAISE NOTICE 'Inventory table: % records', inventory_count;
END $$;

-- Made with Bob
