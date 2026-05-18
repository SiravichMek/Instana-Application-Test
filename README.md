# IBM Instana Observability Demo - E-Commerce Microservices

A comprehensive, demo-ready microservices application showcasing full-stack observability with IBM Instana. This application demonstrates distributed tracing, metrics collection, structured logging, End User Monitoring (EUM), and AI-driven insights across a realistic e-commerce platform.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (React)                         │
│                    + Instana EUM Integration                     │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    API Gateway (Node.js/Express)                 │
│                    + Instana Auto-Instrumentation                │
└──────────────┬──────────────────────────────┬───────────────────┘
               │                              │
               ▼                              ▼
┌──────────────────────────┐    ┌────────────────────────────────┐
│  Order Service (Node.js) │    │ Inventory Service (FastAPI)    │
│  + Instana Tracing       │    │ + Instana Tracing              │
└──────────┬───────────────┘    └────────────┬───────────────────┘
           │                                  │
           └──────────────┬───────────────────┘
                          ▼
                ┌──────────────────┐
                │  PostgreSQL DB   │
                └──────────────────┘
```

### Components

1. **Frontend**: React SPA with Instana EUM for real user monitoring
2. **API Gateway**: Node.js/Express routing layer with distributed tracing
3. **Order Service**: Node.js microservice managing orders with PostgreSQL
4. **Inventory Service**: Python FastAPI microservice managing product inventory
5. **PostgreSQL**: Shared database for orders and inventory
6. **Instana Agent**: Single agent for all services (automatic service discovery)
7. **Load Generator**: k6-based traffic simulator

## 🚀 Quick Start

### Prerequisites

- Podman and Podman Compose installed
- IBM Instana account with:
  - Agent Key
  - Agent Endpoint
  - EUM Key (for frontend monitoring)
  - Download Key (optional)

### Setup Instructions

1. **Clone and Navigate to Project**
   ```bash
   cd /path/to/project
   ```

2. **Configure Instana Credentials**
   ```bash
   # Copy the example environment file
   cp .env.example .env
   
   # Edit .env and add your Instana credentials
   nano .env
   ```

   Required variables in `.env`:
   ```bash
   INSTANA_AGENT_KEY=your-agent-key-here
   INSTANA_AGENT_ENDPOINT=ingress-red-saas.instana.io
   INSTANA_AGENT_ENDPOINT_PORT=443
   ```

3. **Configure Frontend EUM**
   
   Edit `frontend/public/index.html` and replace the placeholders:
   ```javascript
   ineum('reportingUrl', 'https://eum-red-saas.instana.io');
   ineum('key', 'YOUR_EUM_KEY_HERE');
   ```
   
   Also update the script source URL:
   ```html
   <script async crossorigin="anonymous" src="https://eum.instana.io/eum.min.js"></script>
   ```

4. **Build and Start Services**
   ```bash
   # Build all containers
   podman-compose build
   
   # Start all services
   podman-compose up -d
   
   # Check service status
   podman-compose ps
   
   # View logs
   podman-compose logs -f
   ```

5. **Verify Services**
   ```bash
   # Check API Gateway
   curl http://localhost:3000/health
   
   # Check Order Service
   curl http://localhost:3001/health
   
   # Check Inventory Service
   curl http://localhost:8000/health
   
   # Check Database
   podman exec -it ecommerce-postgres psql -U postgres -d ecommerce -c "SELECT COUNT(*) FROM orders;"
   ```

6. **Access the Application**
   - Frontend: http://localhost
   - API Gateway: http://localhost:3000
   - Order Service: http://localhost:3001
   - Inventory Service: http://localhost:8000

## 📊 Demo Scenarios

### Scenario 1: Normal Operation (Healthy System)

**Objective**: Demonstrate baseline observability in a healthy system.

**Steps**:
1. Access the frontend at http://localhost
2. Observe the dashboard showing orders and inventory
3. Create a few orders using the form
4. In Instana:
   - View the application perspective
   - Examine service dependencies and call paths
   - Check metrics: latency, throughput, error rates
   - View distributed traces for order creation
   - Observe database query performance

**Expected Observations**:
- All services show green health status
- Response times < 200ms
- 0% error rate
- Complete trace propagation across all services
- Database queries executing efficiently

### Scenario 2: High Latency Injection

**Objective**: Demonstrate detection and root cause analysis of performance degradation.

**Steps**:
1. In the frontend, scroll to "Admin: Failure Injection" section
2. Click "Inject High Latency" button
3. Try creating new orders or refreshing inventory
4. In Instana:
   - Watch for latency alerts
   - Examine the service map for slow services
   - Drill into traces showing high duration
   - Identify the API Gateway as the bottleneck
   - View the latency distribution changes

**Expected Observations**:
- Response times increase to 2-5 seconds
- User experience degrades (visible in EUM)
- Instana highlights the API Gateway with high latency
- Traces show time spent in artificial delays
- Dependency map shows impact on downstream services

**Reset**: Click "Reset (Normal Operation)" button

### Scenario 3: Service Error Injection

**Objective**: Demonstrate error tracking and impact analysis.

**Steps**:
1. Click "Inject Service Error" button
2. Attempt to create multiple orders
3. In Instana:
   - Monitor error rate spike
   - View failed traces with error details
   - Examine error logs with trace correlation
   - Check the impact on dependent services
   - Review error distribution by endpoint

**Expected Observations**:
- ~50% of requests fail with 500 errors
- Error traces show exception stack traces
- Logs contain structured error information with trace IDs
- EUM shows increased error rate from user perspective
- Service health status changes to degraded

**Reset**: Click "Reset (Normal Operation)" button

### Scenario 4: Database Slowness

**Objective**: Demonstrate database performance monitoring and query analysis.

**Steps**:
1. Click "Slow Database Queries" button
2. Fetch orders or inventory data
3. In Instana:
   - Identify slow database queries
   - View query execution times
   - Examine database connection pool metrics
   - Trace the impact through the service chain
   - Analyze query patterns

**Expected Observations**:
- Database query times increase to 1-3 seconds
- Traces show time spent in database operations
- Connection pool utilization increases
- Cascading latency through Order and Inventory services
- Queue buildup in service metrics

**Reset**: Click "Reset (Normal Operation)" button

### Scenario 5: Load Testing with k6

**Objective**: Demonstrate system behavior under load and capacity planning insights.

**Steps**:
1. Start the load generator:
   ```bash
   podman-compose --profile load-test up load-generator
   ```

2. In Instana:
   - Monitor real-time throughput increase
   - Watch for resource utilization changes
   - Identify performance bottlenecks under load
   - Observe auto-scaling recommendations (if configured)
   - Review percentile latency distributions (p50, p95, p99)

3. View k6 results:
   ```bash
   podman-compose logs load-generator
   ```

**Expected Observations**:
- Throughput increases to 10-20 requests/second
- Latency remains stable initially
- Resource utilization increases proportionally
- Potential bottlenecks become visible
- Service dependencies under stress

### Scenario 6: End User Monitoring (EUM)

**Objective**: Demonstrate frontend performance and user experience monitoring.

**Steps**:
1. Open the frontend in multiple browser tabs
2. Perform various actions:
   - Navigate between sections
   - Create orders
   - Refresh data
   - Trigger errors
3. In Instana EUM:
   - View page load times
   - Examine user sessions
   - Track JavaScript errors
   - Monitor AJAX call performance
   - Analyze user journey flows
   - Review geographic distribution

**Expected Observations**:
- Page load times tracked
- User interactions captured
- Frontend errors correlated with backend traces
- Session replay available
- Performance metrics by browser/device

### Scenario 7: Trace Correlation and Root Cause Analysis

**Objective**: Demonstrate end-to-end trace correlation from frontend to database.

**Steps**:
1. Create an order in the frontend
2. In Instana:
   - Find the EUM page load event
   - Follow the trace to the API Gateway
   - See the call to Order Service
   - Observe the inventory check in Inventory Service
   - View the database queries
   - Examine the complete call graph

**Expected Observations**:
- Single Instana trace ID spans all services
- Complete visibility from browser to database
- Timing breakdown by service
- Automatic service dependency mapping
- Logs correlated with Instana trace IDs

### Scenario 8: Service-to-Service Communication

**Objective**: Demonstrate direct service-to-service tracing (Order Service → Inventory Service).

**Steps**:
1. Call the order details endpoint directly:
   ```bash
   curl http://localhost:3001/orders/1/details
   ```
2. In Instana:
   - View the trace starting from Order Service
   - See the direct call to Inventory Service
   - Observe the database queries in both services
   - Examine the complete service chain

**Expected Observations**:
- Trace propagation between microservices
- Order Service calls Inventory Service directly
- Both services' database queries are traced
- Complete visibility of the service interaction
- Automatic trace context propagation via Instana

## 🔧 Troubleshooting

### Services Not Starting

```bash
# Check container status
podman-compose ps

# View logs for specific service
podman-compose logs api-gateway
podman-compose logs order-service
podman-compose logs inventory-service

# Restart a specific service
podman-compose restart api-gateway
```

### Database Connection Issues

```bash
# Check PostgreSQL logs
podman-compose logs postgres

# Verify database is ready
podman exec -it ecommerce-postgres pg_isready -U postgres

# Check database contents
podman exec -it ecommerce-postgres psql -U postgres -d ecommerce -c "\dt"
```

### Instana Agent Not Reporting

```bash
# Check agent logs
podman-compose logs instana-agent

# Verify agent configuration
podman exec -it instana-agent cat /opt/instana/agent/etc/instana/configuration.yaml

# Restart agent
podman-compose restart instana-agent
```

### Frontend Not Loading

```bash
# Check frontend logs
podman-compose logs frontend

# Verify nginx configuration
podman exec -it frontend nginx -t

# Check if API Gateway is accessible
curl http://localhost:3000/health
```

## 📝 API Endpoints

### API Gateway (Port 3000)

- `GET /health` - Health check
- `GET /api/orders` - List all orders
- `POST /api/orders` - Create new order
- `GET /api/inventory` - List all inventory items
- `POST /api/admin/inject-failure` - Inject failure scenarios

### Order Service (Port 3001)

- `GET /health` - Health check
- `GET /orders` - List all orders
- `GET /orders/:id` - Get order by ID
- `GET /orders/:id/details` - Get order with inventory details (demonstrates service-to-service tracing)
- `POST /orders` - Create new order
- `PUT /orders/:id/status` - Update order status
- `GET /orders/stats/summary` - Get order statistics

### Inventory Service (Port 8000)

- `GET /health` - Health check
- `GET /inventory` - List all inventory items
- `GET /inventory/{item_id}` - Get inventory item by ID
- `PUT /inventory/{item_id}` - Update inventory stock
- `PUT /inventory/{item_id}/reduce` - Reduce inventory stock
- `GET /inventory/alerts/low-stock` - Get low stock items

## 🛑 Stopping the Application

```bash
# Stop all services
podman-compose down

# Stop and remove volumes (clean slate)
podman-compose down -v

# Stop specific service
podman-compose stop api-gateway
```

## 🧹 Cleanup

```bash
# Remove all containers and volumes
podman-compose down -v

# Remove all images
podman rmi $(podman images -q)

# Clean up Podman system
podman system prune -a
```

## 📚 Key Observability Features Demonstrated

### 1. Distributed Tracing
- **Automatic trace propagation** via Instana SDKs (no manual trace ID management)
- End-to-end trace visibility from frontend to database
- Service-to-service call tracking (API Gateway → Services, Order Service → Inventory Service)
- Database query tracing
- Trace correlation with structured logs using Instana's native trace IDs

### 2. Metrics Collection
- Request rate and throughput
- Response time percentiles (p50, p95, p99)
- Error rates
- Resource utilization (CPU, memory)
- Database connection pool metrics

### 3. Structured Logging
- JSON-formatted logs
- Trace ID correlation
- Log levels (info, warn, error)
- Contextual metadata

### 4. End User Monitoring (EUM)
- Page load performance
- User session tracking
- JavaScript error tracking
- AJAX call monitoring
- Geographic distribution

### 5. Service Discovery
- Automatic service detection
- Dependency mapping
- Call path visualization
- Service health status

### 6. Failure Injection
- Configurable failure scenarios
- Latency injection
- Error injection
- Database slowness simulation

### 7. AI-Driven Insights
- Anomaly detection
- Root cause analysis
- Performance recommendations
- Capacity planning insights

## 🎯 Best Practices Demonstrated

1. **Instrumentation**: Auto-instrumentation with Instana agents
2. **Trace Context Propagation**: Headers passed through all services
3. **Structured Logging**: JSON logs with trace correlation
4. **Health Checks**: All services expose health endpoints
5. **Error Handling**: Proper error responses with trace IDs
6. **Database Optimization**: Connection pooling and query optimization
7. **Container Best Practices**: Multi-stage builds, health checks
8. **Security**: Environment-based configuration, no hardcoded secrets

## 📖 Additional Resources

- [IBM Instana Documentation](https://www.ibm.com/docs/en/instana-observability)
- [Instana Agent Configuration](https://www.ibm.com/docs/en/instana-observability/current?topic=instana-agent)
- [End User Monitoring Setup](https://www.ibm.com/docs/en/instana-observability/current?topic=monitoring-end-user)
- [Distributed Tracing](https://www.ibm.com/docs/en/instana-observability/current?topic=instana-distributed-tracing)

## 🤝 Contributing

This is a demo application. Feel free to extend it with:
- Additional microservices
- More complex failure scenarios
- Custom metrics and dashboards
- Integration with other observability tools
- Performance optimizations

## 📄 License

This demo application is provided as-is for educational and demonstration purposes.

---

**Built with ❤️ for IBM Instana Observability Demonstrations**