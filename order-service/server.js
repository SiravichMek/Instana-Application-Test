// Initialize Instana tracing FIRST
const instana = require('@instana/collector')({
	agentHost: '172.17.0.1',
	agentPort: 42699
});

const express = require('express');
const { Pool } = require('pg');
const winston = require('winston');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3001;
const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:8000';

// PostgreSQL connection pool
const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'ecommerce',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Configure Winston logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'order-service' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
});

// Middleware
app.use(express.json());

// Add Instana trace correlation
app.use((req, res, next) => {
  // Get current span from Instana SDK
  const span = instana.currentSpan();
  const traceId = span ? span.getTraceId() : 'no-trace';
  const spanId = span ? span.getSpanId() : 'no-span';
  console.log('trace ID', traceId)
  console.log('span ID', spanId)
  
  req.traceId = traceId;
  req.spanId = spanId;
  
  logger.info('Incoming request', {
    traceId,
    spanId,
    method: req.method,
    path: req.path
  });
  
  next();
});

// Simulate database slowness if requested
const simulateDatabaseSlow = async (req) => {
  if (req.query.inject_failure === 'true') {
    const delay = Math.random() * 2000 + 1000; // 1-3 seconds
    logger.warn('Simulating slow database query', { 
      traceId: req.traceId,
      delay 
    });
    await new Promise(resolve => setTimeout(resolve, delay));
  }
};

// Health check
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ 
      status: 'healthy', 
      service: 'order-service',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('Health check failed', { error: error.message });
    res.status(503).json({ 
      status: 'unhealthy', 
      service: 'order-service',
      database: 'disconnected',
      error: error.message
    });
  }
});

// Get all orders
app.get('/orders', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    logger.info('Fetching all orders', { traceId: req.traceId });
    
    const result = await client.query(
      'SELECT * FROM orders ORDER BY created_at DESC LIMIT 100'
    );
    
    logger.info('Orders fetched successfully', { 
      traceId: req.traceId,
      count: result.rows.length 
    });
    
    res.json(result.rows);
  } catch (error) {
    logger.error('Error fetching orders', { 
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to fetch orders',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Get order by ID
app.get('/orders/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    const { id } = req.params;
    
    logger.info('Fetching order by ID', { 
      traceId: req.traceId,
      orderId: id 
    });
    
    const result = await client.query(
      'SELECT * FROM orders WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      logger.warn('Order not found', { 
        traceId: req.traceId,
        orderId: id 
      });
      return res.status(404).json({ error: 'Order not found' });
    }
    
    logger.info('Order fetched successfully', { 
      traceId: req.traceId,
      orderId: id 
    });
    
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Error fetching order', { 
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to fetch order',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Create new order
app.post('/orders', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    const { product_id, quantity, unit_price } = req.body;

    console.log('product ID', product_id)
    console.log('quantity', quantity)
    console.log('unit_price', unit_price)

    if (!product_id || !quantity || !unit_price) {
      return res.status(400).json({ 
        error: 'Missing required fields: product_id, quantity, unit_price' 
      });
    }
    
    const total_price = quantity * unit_price;
    
    logger.info('Creating new order', { 
      traceId: req.traceId,
      product_id,
      quantity,
      unit_price,
      total_price
    });
    
    await client.query('BEGIN');
    console.log('Start insert to db')
    const result = await client.query(
      `INSERT INTO orders (product_id, quantity, unit_price, total_price, status) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [product_id, quantity, unit_price, total_price, 'pending']
    );
    console.log('Finish insert to db')
    await client.query('COMMIT');
    
    const order = result.rows[0];
    
    logger.info('Order created successfully', { 
      traceId: req.traceId,
      orderId: order.id,
      total_price: order.total_price
    });
    
    res.status(201).json(order);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Error creating order', { 
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to create order',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Update order status
app.put('/orders/:id/status', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    const { id } = req.params;
    const { status } = req.body;
    
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }
    
    logger.info('Updating order status', { 
      traceId: req.traceId,
      orderId: id,
      status 
    });
    
    const result = await client.query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );
    
    if (result.rows.length === 0) {
      logger.warn('Order not found for update', { 
        traceId: req.traceId,
        orderId: id 
      });
      return res.status(404).json({ error: 'Order not found' });
    }
    
    logger.info('Order status updated successfully', { 
      traceId: req.traceId,
      orderId: id,
      status 
    });
    
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Error updating order status', { 
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to update order status',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Get order statistics
app.get('/orders/stats/summary', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    logger.info('Fetching order statistics', { traceId: req.traceId });
    
    const result = await client.query(`
      SELECT
        COUNT(*) as total_orders,
        SUM(total_price) as total_revenue,
        AVG(total_price) as average_order_value,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_orders,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_orders
      FROM orders
    `);
    
    logger.info('Order statistics fetched successfully', {
      traceId: req.traceId
    });
    
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('Error fetching order statistics', {
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({
      error: 'Failed to fetch order statistics',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Get order with inventory details (demonstrates service-to-service tracing)
app.get('/orders/:id/details', async (req, res) => {
  const client = await pool.connect();
  try {
    await simulateDatabaseSlow(req);
    
    const { id } = req.params;
    
    logger.info('Fetching order with inventory details', {
      traceId: req.traceId,
      orderId: id
    });
    
    // Get order from database
    const orderResult = await client.query(
      'SELECT * FROM orders WHERE id = $1',
      [id]
    );
    
    if (orderResult.rows.length === 0) {
      logger.warn('Order not found', {
        traceId: req.traceId,
        orderId: id
      });
      return res.status(404).json({ error: 'Order not found' });
    }
    
    const order = orderResult.rows[0];
    
    // Call Inventory Service to get product details (service-to-service call)
    logger.info('Calling Inventory Service for product details', {
      traceId: req.traceId,
      productId: order.product_id
    });
    
    try {
      // Instana automatically propagates trace context
      const inventoryResponse = await axios.get(
        `${INVENTORY_SERVICE_URL}/inventory/${order.product_id}`
      );
      
      const productDetails = inventoryResponse.data;
      
      // Combine order and product information
      const orderWithDetails = {
        ...order,
        product_details: {
          name: productDetails.name,
          current_stock: productDetails.stock,
          price: productDetails.price
        }
      };
      
      logger.info('Order details with inventory fetched successfully', {
        traceId: req.traceId,
        orderId: id
      });
      
      res.json(orderWithDetails);
    } catch (inventoryError) {
      logger.error('Error fetching inventory details', {
        traceId: req.traceId,
        orderId: id,
        productId: order.product_id,
        error: inventoryError.message
      });
      
      // Return order without inventory details if service is unavailable
      res.json({
        ...order,
        product_details: null,
        warning: 'Inventory service unavailable'
      });
    }
  } catch (error) {
    logger.error('Error fetching order details', {
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({
      error: 'Failed to fetch order details',
      message: error.message,
      traceId: req.traceId
    });
  } finally {
    client.release();
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error', {
    traceId: req.traceId,
    error: err.message,
    stack: err.stack
  });
  
  res.status(500).json({
    error: 'Internal server error',
    message: err.message,
    traceId: req.traceId
  });
});

// Initialize database connection and start server
async function startServer() {
  try {
    // Test database connection
    await pool.query('SELECT NOW()');
    logger.info('Database connection established');
    
    app.listen(PORT, () => {
      logger.info(`Order Service started on port ${PORT}`);
    });
  } catch (error) {
    logger.error('Failed to start server', { 
      error: error.message,
      stack: error.stack 
    });
    process.exit(1);
  }
}

startServer();

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  await pool.end();
  process.exit(0);
});

// Made with Bob
