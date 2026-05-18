# Architecture Documentation

## System Overview

This demo application showcases a microservices-based e-commerce platform with comprehensive observability using IBM Instana.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              End Users                                   │
│                         (Browser/Mobile)                                 │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 │ HTTP/HTTPS
                                 │
┌────────────────────────────────▼────────────────────────────────────────┐
│                         Frontend (React SPA)                             │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │  • React 18                                                   │      │
│  │  • Instana EUM (End User Monitoring)                         │      │
│  │  • Real User Monitoring                                       │      │
│  │  • Page Load Tracking                                         │      │
│  │  • JavaScript Error Tracking                                  │      │
│  │  • AJAX Call Monitoring                                       │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                         Nginx (Port 80)                                  │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 │ /api/* → Proxy
                                 │
┌────────────────────────────────▼────────────────────────────────────────┐
│                      API Gateway (Node.js/Express)                       │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │  • Express.js Framework                                       │      │
│  │  • @instana/collector (Auto-instrumentation)                 │      │
│  │  • Request Routing                                            │      │
│  │  • Trace Context Propagation                                  │      │
│  │  • Failure Injection Logic                                    │      │
│  │  • Structured Logging (Winston)                               │      │
│  │  • Health Check Endpoint                                      │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                         Port 3000                                        │
└──────────────┬──────────────────────────────┬────────────────────────────┘
               │                              │
               │                              │
               ▼                              ▼
┌──────────────────────────┐    ┌────────────────────────────────────────┐
│  Order Service (Node.js) │    │  Inventory Service (Python/FastAPI)    │
│  ┌────────────────────┐  │    │  ┌──────────────────────────────────┐ │
│  │ • Express.js       │  │    │  │ • FastAPI Framework              │ │
│  │ • @instana/collector│ │    │  │ • Instana Python SDK             │ │
│  │ • PostgreSQL Client│  │    │  │ • PostgreSQL Client (psycopg2)   │ │
│  │ • Winston Logging  │  │    │  │ • Structured Logging (JSON)      │ │
│  │ • Order Management │  │    │  │ • Inventory Management           │ │
│  │ • Business Logic   │  │    │  │ • Stock Management               │ │
│  └────────────────────┘  │    │  └──────────────────────────────────┘ │
│       Port 3001          │    │           Port 8000                    │
└──────────────┬───────────┘    └────────────────┬───────────────────────┘
               │                                  │
               │                                  │
               └──────────────┬───────────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │   PostgreSQL DB  │
                    │  ┌────────────┐  │
                    │  │ • Orders   │  │
                    │  │ • Inventory│  │
                    │  │ • Indexes  │  │
                    │  │ • Triggers │  │
                    │  └────────────┘  │
                    │    Port 5432     │
                    └──────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                        Instana Observability Layer                       │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │                    Instana Agent (Gateway)                    │      │
│  │  • Auto-discovery                                             │      │
│  │  • Metrics Collection                                         │      │
│  │  • Trace Collection                                           │      │
│  │  • Log Correlation                                            │      │
│  └──────────────────────────────────────────────────────────────┘      │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │                    Instana Agent (Order)                      │      │
│  └──────────────────────────────────────────────────────────────┘      │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │                  Instana Agent (Inventory)                    │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                                                                          │
│                              ▼                                           │
│                    ┌──────────────────┐                                 │
│                    │  Instana Backend │                                 │
│                    │  (SaaS/On-Prem)  │                                 │
│                    └──────────────────┘                                 │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│                         Load Generator (k6)                              │
│  • Simulates user traffic                                               │
│  • Configurable load patterns                                           │
│  • Performance testing                                                   │
└─────────────────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. Frontend (React)
- **Technology**: React 18, Nginx
- **Port**: 80
- **Responsibilities**:
  - User interface for e-commerce operations
  - Display orders and inventory
  - Create new orders
  - Admin controls for failure injection
- **Observability**:
  - Instana EUM script injected in HTML
  - Page load performance tracking
  - User session monitoring
  - JavaScript error tracking
  - AJAX call monitoring

### 2. API Gateway (Node.js)
- **Technology**: Express.js, Node.js 18
- **Port**: 3000
- **Responsibilities**:
  - Route requests to appropriate microservices
  - Aggregate responses
  - Implement failure injection logic
  - Trace context propagation
- **Observability**:
  - @instana/collector for auto-instrumentation
  - Distributed tracing
  - Structured logging with Winston
  - Custom metrics
  - Health check endpoint

### 3. Order Service (Node.js)
- **Technology**: Express.js, Node.js 18, PostgreSQL
- **Port**: 3001
- **Responsibilities**:
  - Manage order lifecycle
  - CRUD operations for orders
  - Order statistics
  - Database transactions
- **Observability**:
  - @instana/collector for auto-instrumentation
  - Database query tracing
  - Transaction monitoring
  - Structured logging
  - Health check endpoint

### 4. Inventory Service (Python)
- **Technology**: FastAPI, Python 3.11, PostgreSQL
- **Port**: 8000
- **Responsibilities**:
  - Manage product inventory
  - Stock level tracking
  - Low stock alerts
  - Inventory updates
- **Observability**:
  - Instana Python SDK
  - Async operation tracing
  - Database query monitoring
  - JSON structured logging
  - Health check endpoint

### 5. PostgreSQL Database
- **Technology**: PostgreSQL 15
- **Port**: 5432
- **Responsibilities**:
  - Persistent data storage
  - Orders table
  - Inventory table
  - Indexes for performance
- **Observability**:
  - Query performance tracking via Instana
  - Connection pool monitoring
  - Slow query detection

### 6. Instana Agents
- **Technology**: Instana Agent (containerized)
- **Deployment**: One agent per service zone
- **Responsibilities**:
  - Auto-discover services
  - Collect metrics (CPU, memory, network)
  - Collect traces
  - Correlate logs
  - Send data to Instana backend
- **Configuration**:
  - Agent key and endpoint via environment variables
  - Zone-based deployment
  - Service tagging

### 7. Load Generator (k6)
- **Technology**: Grafana k6
- **Responsibilities**:
  - Simulate realistic user traffic
  - Performance testing
  - Load pattern simulation
  - Metrics generation
- **Configuration**:
  - Configurable stages
  - Multiple traffic scenarios
  - Threshold-based testing

## Data Flow

### Order Creation Flow
```
1. User clicks "Create Order" in Frontend
   ↓ (HTTP POST with EUM tracking)
2. API Gateway receives request
   ↓ (Instana automatically creates trace context)
3. API Gateway → Inventory Service (check stock)
   ↓ (Trace context automatically propagated by Instana)
4. Inventory Service queries PostgreSQL
   ↓ (Database query traced)
5. API Gateway → Order Service (create order)
   ↓ (Trace context automatically propagated by Instana)
6. Order Service inserts into PostgreSQL
   ↓ (Transaction traced)
7. API Gateway → Inventory Service (reduce stock)
   ↓ (Trace context automatically propagated by Instana)
8. Inventory Service updates PostgreSQL
   ↓ (Update traced)
9. Response returned to Frontend
   ↓ (Complete trace available in Instana)
10. EUM tracks user experience
```

### Service-to-Service Communication Flow
```
1. Direct call to Order Service: GET /orders/:id/details
   ↓ (Instana creates trace context)
2. Order Service queries PostgreSQL for order
   ↓ (Database query traced)
3. Order Service → Inventory Service (get product details)
   ↓ (Trace context automatically propagated by Instana)
4. Inventory Service queries PostgreSQL for product
   ↓ (Database query traced)
5. Inventory Service returns product details
   ↓ (Response traced)
6. Order Service combines data and returns
   ↓ (Complete trace shows Order → Inventory → Database chain)
```

### Trace Context Propagation
- **Automatic Propagation**: Instana SDKs automatically handle trace context propagation
- **Headers Used by Instana**:
  - `X-Instana-T`: Trace ID (automatically managed)
  - `X-Instana-S`: Span ID (automatically managed)
  - `X-Instana-L`: Log level (automatically managed)
- **No Manual Trace Management**: Services don't need to manually create or propagate trace IDs
- **Getting Current Trace Information**:
  - **Node.js**: Use `instana.currentSpan()` to get the current span
    ```javascript
    const instana = require('@instana/collector')();
    const span = instana.currentSpan();
    const traceId = span.getTraceId();
    const spanId = span.getSpanId();
    ```
  - **Python**: Use `tracer.active_span` to get the current span
    ```python
    from instana.singletons import tracer
    span = tracer.active_span
    trace_id = span.context.trace_id if span else None
    ```
- **Log Correlation**:
  - Services extract trace IDs from Instana SDK and include them in structured logs
  - Enables correlation between logs and traces in Instana UI
- **Service-to-Service**: Trace context automatically flows through HTTP calls (axios, requests, etc.)

## Network Configuration

### Podman Network
- **Name**: instana-demo-network
- **Type**: Bridge network
- **Purpose**: Inter-service communication

### Port Mappings
- `80` → Frontend (Nginx)
- `3000` → API Gateway
- `3001` → Order Service
- `8000` → Inventory Service
- `5432` → PostgreSQL

## Observability Features

### 1. Distributed Tracing
- End-to-end trace visibility
- Service-to-service call tracking
- Database query tracing
- Automatic trace context propagation

### 2. Metrics Collection
- Request rate and throughput
- Response time percentiles (p50, p95, p99)
- Error rates
- Resource utilization (CPU, memory)
- Database connection pool metrics
- Custom business metrics

### 3. Structured Logging
- JSON-formatted logs
- Trace ID correlation
- Log levels (info, warn, error)
- Contextual metadata
- Centralized log aggregation

### 4. End User Monitoring (EUM)
- Page load performance
- User session tracking
- JavaScript error tracking
- AJAX call monitoring
- Geographic distribution
- Browser/device analytics

### 5. Service Discovery
- Automatic service detection
- Dependency mapping
- Call path visualization
- Service health status
- Technology detection

### 6. Failure Injection
- High latency simulation
- Service error injection
- Database slowness simulation
- Configurable via API

## Scalability Considerations

### Horizontal Scaling
- Each service can be scaled independently
- Load balancer can be added in front of API Gateway
- Database can be replicated for read scaling

### Monitoring at Scale
- Instana agents handle high-volume tracing
- Sampling strategies available
- Efficient data compression
- Minimal performance overhead (<1%)

## Security Considerations

### Implemented
- Environment-based configuration
- No hardcoded credentials
- Health check endpoints
- Container isolation

### Production Recommendations
- Add authentication/authorization
- Implement rate limiting
- Use secrets management (Vault, etc.)
- Enable TLS/SSL
- Network policies
- Container security scanning

## Performance Characteristics

### Expected Latencies (Normal Operation)
- Frontend page load: < 1s
- API Gateway: < 100ms
- Order Service: < 150ms
- Inventory Service: < 100ms
- Database queries: < 50ms

### Throughput
- API Gateway: ~1000 req/s
- Order Service: ~500 req/s
- Inventory Service: ~800 req/s

### Resource Usage
- Frontend: ~50MB RAM
- API Gateway: ~100MB RAM
- Order Service: ~150MB RAM
- Inventory Service: ~200MB RAM
- PostgreSQL: ~200MB RAM
- Instana Agent: ~100MB RAM each

## Technology Stack Summary

| Component | Technology | Version | Purpose |
|-----------|-----------|---------|---------|
| Frontend | React | 18.2 | User Interface |
| Frontend Server | Nginx | Alpine | Static file serving |
| API Gateway | Node.js + Express | 18 | Request routing |
| Order Service | Node.js + Express | 18 | Order management |
| Inventory Service | Python + FastAPI | 3.11 | Inventory management |
| Database | PostgreSQL | 15 | Data persistence |
| Instana Agent | Instana Agent | Latest | Observability |
| Load Generator | k6 | Latest | Load testing |
| Container Runtime | Podman | - | Container orchestration |

## Deployment Architecture

### Container Strategy
- Multi-stage builds for optimization
- Health checks for all services
- Graceful shutdown handling
- Restart policies configured

### Volume Management
- PostgreSQL data persistence
- Database initialization scripts
- Configuration file mounting

### Network Isolation
- All services in dedicated network
- No direct external access to backend services
- API Gateway as single entry point

## Monitoring and Alerting

### Key Metrics to Monitor
1. **Availability**: Service uptime, health check status
2. **Performance**: Response times, throughput
3. **Errors**: Error rates, failed requests
4. **Saturation**: CPU, memory, disk usage
5. **Business**: Orders created, inventory levels

### Alert Scenarios
1. Service down (health check fails)
2. High error rate (>5%)
3. High latency (p95 > 500ms)
4. Low inventory stock
5. Database connection issues

## Future Enhancements

### Potential Additions
- Message queue (RabbitMQ/Kafka)
- Caching layer (Redis)
- Additional microservices (Payment, Shipping)
- Service mesh (Istio)
- CI/CD pipeline
- Kubernetes deployment
- Multi-region deployment
- A/B testing capabilities

---

**Last Updated**: 2026-04-17
**Version**: 1.0.0