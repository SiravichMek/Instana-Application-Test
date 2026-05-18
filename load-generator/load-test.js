import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');

// Test configuration
export const options = {
  stages: [
    { duration: '30s', target: 5 },   // Ramp up to 5 users
    { duration: '1m', target: 10 },   // Stay at 10 users
    { duration: '30s', target: 20 },  // Spike to 20 users
    { duration: '1m', target: 10 },   // Back to 10 users
    { duration: '30s', target: 0 },   // Ramp down to 0
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests should be below 500ms
    errors: ['rate<0.1'],              // Error rate should be less than 10%
  },
};

const BASE_URL = __ENV.TARGET_URL || 'http://api-gateway:3000';
const FRONTEND_URL = __ENV.FRONTEND_URL || 'http://frontend:80';

// Helper function to generate random product ID
function getRandomProductId() {
  return Math.floor(Math.random() * 10) + 1;
}

// Helper function to generate random quantity
function getRandomQuantity() {
  return Math.floor(Math.random() * 5) + 1;
}

export default function () {
  // Scenario 1: Browse inventory (60% of traffic)
  if (Math.random() < 0.6) {
    const inventoryRes = http.get(`${BASE_URL}/api/inventory`);
    check(inventoryRes, {
      'inventory status is 200': (r) => r.status === 200,
      'inventory response time < 500ms': (r) => r.timings.duration < 500,
    }) || errorRate.add(1);
    
    sleep(1);
  }
  
  // Scenario 2: View orders (20% of traffic)
  else if (Math.random() < 0.8) {
    const ordersRes = http.get(`${BASE_URL}/api/orders`);
    check(ordersRes, {
      'orders status is 200': (r) => r.status === 200,
      'orders response time < 500ms': (r) => r.timings.duration < 500,
    }) || errorRate.add(1);
    
    sleep(1);
  }
  
  // Scenario 3: Create order (20% of traffic)
  else {
    const productId = getRandomProductId();
    const quantity = getRandomQuantity();
    
    const payload = JSON.stringify({
      product_id: productId,
      quantity: quantity,
    });
    
    const params = {
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    const orderRes = http.post(`${BASE_URL}/api/orders`, payload, params);
    check(orderRes, {
      'order creation status is 201 or 400': (r) => r.status === 201 || r.status === 400,
      'order response time < 1000ms': (r) => r.timings.duration < 1000,
    }) || errorRate.add(1);
    
    sleep(2);
  }
  
  // Occasionally hit the frontend (10% of traffic)
  if (Math.random() < 0.1) {
    const frontendRes = http.get(FRONTEND_URL);
    check(frontendRes, {
      'frontend status is 200': (r) => r.status === 200,
    }) || errorRate.add(1);
    
    sleep(1);
  }
}

// Setup function - runs once at the beginning
export function setup() {
  console.log('Starting load test...');
  console.log(`Target URL: ${BASE_URL}`);
  console.log(`Frontend URL: ${FRONTEND_URL}`);
  
  // Verify services are up
  const healthCheck = http.get(`${BASE_URL}/health`);
  if (healthCheck.status !== 200) {
    throw new Error('API Gateway health check failed');
  }
  
  return { startTime: new Date() };
}

// Teardown function - runs once at the end
export function teardown(data) {
  const endTime = new Date();
  const duration = (endTime - data.startTime) / 1000;
  console.log(`Load test completed in ${duration} seconds`);
}

// Made with Bob
