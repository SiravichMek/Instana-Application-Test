// Initialize Instana tracing FIRST - before any other requires
const instana = require('@instana/collector')({
	agentHost: '172.17.0.1',
	agentPort: 42699
});

const express = require('express');
const axios = require('axios');
const cors = require('cors');
const morgan = require('morgan');
const winston = require('winston');

const app = express();
const PORT = process.env.PORT || 3000;

// Service URLs
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://order-service:3001';
const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:8000';

// Failure injection state
let failureState = {
  highLatency: false,
  serviceError: false,
  databaseSlow: false
};

// Configure Winston logger with structured logging
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'api-gateway' },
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
app.use(cors());
app.use(express.json());
app.use(morgan('combined', {
  stream: {
    write: (message) => logger.info(message.trim())
  }
}));

// Add Instana trace ID to all requests for correlation
app.use((req, res, next) => {
  // Get current span from Instana SDK
  const span = instana.currentSpan();
  const traceId = span ? span.getTraceId() : 'no-trace';
  const spanId = span ? span.getSpanId() : 'no-span';
  
  req.traceId = traceId;
  req.spanId = spanId;
  
  logger.info('Incoming request', {
    traceId,
    spanId,
    method: req.method,
    path: req.path,
    ip: req.ip
  });
  
  next();
});

// Simulate latency if failure injection is enabled
const simulateLatency = async () => {
  if (failureState.highLatency) {
    const delay = Math.random() * 3000 + 2000; // 2-5 seconds
    logger.warn('Simulating high latency', { delay });
    await new Promise(resolve => setTimeout(resolve, delay));
  }
};

// Simulate service error if failure injection is enabled
const checkServiceError = () => {
  if (failureState.serviceError && Math.random() > 0.5) {
    logger.error('Simulated service error triggered');
    throw new Error('Simulated service failure');
  }
};

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'api-gateway',
    timestamp: new Date().toISOString(),
    failureState
  });
});

// Get all orders
app.get('/api/orders', async (req, res) => {
  try {
    await simulateLatency();
    checkServiceError();
    
    logger.info('Fetching orders', { traceId: req.traceId });
    
    // Instana automatically propagates trace context
    const response = await axios.get(`${ORDER_SERVICE_URL}/orders`, {
      params: { inject_failure: failureState.databaseSlow }
    });
    
    logger.info('Orders fetched successfully', { 
      traceId: req.traceId,
      count: response.data.length 
    });
    
    res.json(response.data);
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
  }
});

// Create new order
app.post('/api/orders', async (req, res) => {
  try {
    await simulateLatency();
    checkServiceError();
    
    const { product_id, quantity } = req.body;
    console.log('product id', product_id)
    console.log('quantity', quantity)

    logger.info('Creating order', { 
      traceId: req.traceId,
      product_id,
      quantity 
    });
    console.log('start check inventory')
    // First, check inventory - Instana automatically propagates trace context
    const inventoryResponse = await axios.get(
      `${INVENTORY_SERVICE_URL}/inventory/${product_id}`,
      {
        params: { inject_failure: failureState.databaseSlow }
      }
    );
    console.log('finish check inventory')
    const product = inventoryResponse.data;
    
    if (product.stock < quantity) {
      logger.warn('Insufficient stock', { 
        traceId: req.traceId,
        product_id,
        requested: quantity,
        available: product.stock
      });
      return res.status(400).json({ 
        error: 'Insufficient stock',
        available: product.stock,
        requested: quantity
      });
    }
    console.log('start create order')
    // Create order - Instana automatically propagates trace context
    const orderResponse = await axios.post(
      `${ORDER_SERVICE_URL}/orders`,
      {
        product_id,
        quantity,
        unit_price: product.price
      },
      {
        params: { inject_failure: failureState.databaseSlow }
      }
    );
    console.log('finish create order')
    // Update inventory - Instana automatically propagates trace context
    await axios.put(
      `${INVENTORY_SERVICE_URL}/inventory/${product_id}/reduce`,
      { quantity },
      {
        params: { inject_failure: failureState.databaseSlow }
      }
    );
    
    logger.info('Order created successfully', { 
      traceId: req.traceId,
      orderId: orderResponse.data.id
    });
    
    res.status(201).json(orderResponse.data);
  } catch (error) {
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
  }
});

// Get inventory
app.get('/api/inventory', async (req, res) => {
  try {
    await simulateLatency();
    checkServiceError();
    
    logger.info('Fetching inventory', { traceId: req.traceId });
    
    // Instana automatically propagates trace context
    const response = await axios.get(`${INVENTORY_SERVICE_URL}/inventory`, {
      params: { inject_failure: failureState.databaseSlow }
    });
    
    logger.info('Inventory fetched successfully', { 
      traceId: req.traceId,
      count: response.data.length 
    });
    
    res.json(response.data);
  } catch (error) {
    logger.error('Error fetching inventory', { 
      traceId: req.traceId,
      error: error.message,
      stack: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to fetch inventory',
      message: error.message,
      traceId: req.traceId
    });
  }
});

// Admin endpoint: Inject failures
app.post('/api/admin/inject-failure', (req, res) => {
  const { type } = req.body;
  
  logger.warn('Failure injection requested', { 
    traceId: req.traceId,
    type 
  });
  
  switch (type) {
    case 'high_latency':
      failureState.highLatency = true;
      failureState.serviceError = false;
      failureState.databaseSlow = false;
      break;
    case 'service_error':
      failureState.serviceError = true;
      failureState.highLatency = false;
      failureState.databaseSlow = false;
      break;
    case 'database_slow':
      failureState.databaseSlow = true;
      failureState.highLatency = false;
      failureState.serviceError = false;
      break;
    case 'reset':
      failureState = {
        highLatency: false,
        serviceError: false,
        databaseSlow: false
      };
      break;
    default:
      return res.status(400).json({ error: 'Invalid failure type' });
  }
  
  logger.info('Failure state updated', { failureState });
  
  res.json({ 
    message: 'Failure injection configured',
    failureState 
  });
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

// Start server
app.listen(PORT, () => {
  logger.info(`API Gateway started on port ${PORT}`, {
    orderService: ORDER_SERVICE_URL,
    inventoryService: INVENTORY_SERVICE_URL
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

// Made with Bob
