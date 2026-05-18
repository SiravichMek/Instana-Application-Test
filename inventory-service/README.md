# Inventory Service - OpenTelemetry Implementation

This service uses OpenTelemetry (OTel) for distributed tracing, which is collected by the Instana agent.

## Architecture

```
Inventory Service (FastAPI)
    ↓
OpenTelemetry SDK
    ↓
OTLP Exporter (gRPC)
    ↓
Instana Agent (port 4317)
    ↓
Instana Backend
```

## Key Features

### 1. Automatic Instrumentation
- **FastAPI**: Automatically traces all HTTP requests/responses
- **psycopg2**: Automatically traces all database queries

### 2. Custom Spans
Each endpoint creates custom spans with business context:
- `fetch_all_inventory` - Get all inventory items
- `fetch_inventory_item` - Get single item
- `update_inventory_stock` - Update stock levels
- `reduce_inventory_stock` - Reduce stock for orders
- `fetch_low_stock_items` - Get low stock alerts

### 3. Span Attributes
Custom attributes added to spans:
- `service.name`: "inventory-service"
- `operation`: Operation type
- `inventory.item_id`: Product ID
- `inventory.stock`: Stock level
- `inventory.count`: Number of items
- `error`: Error flag
- `error.message`: Error details

### 4. Trace ID Correlation
- Extracts OpenTelemetry trace ID from current span
- Includes trace ID in structured logs
- Returns trace ID in response headers

## Configuration

### Environment Variables

```bash
# OTLP Exporter endpoint (Instana agent)
OTEL_EXPORTER_OTLP_ENDPOINT=http://instana-agent:4317

# Database configuration
DB_HOST=postgres
DB_PORT=5432
DB_NAME=ecommerce
DB_USER=postgres
DB_PASSWORD=postgres
```

### Instana Agent Configuration

The Instana agent must have OTLP receiver enabled (default on port 4317).

## How It Works

### 1. Initialization
```python
# Set up OpenTelemetry tracer provider
resource = Resource(attributes={SERVICE_NAME: "inventory-service"})
trace.set_tracer_provider(TracerProvider(resource=resource))

# Configure OTLP exporter to Instana agent
otlp_exporter = OTLPSpanExporter(
    endpoint="http://instana-agent:4317",
    insecure=True
)

# Add span processor
span_processor = BatchSpanProcessor(otlp_exporter)
tracer_provider.add_span_processor(span_processor)
```

### 2. Automatic Instrumentation
```python
# Instrument FastAPI
FastAPIInstrumentor.instrument_app(app)

# Instrument psycopg2
Psycopg2Instrumentor().instrument()
```

### 3. Custom Spans
```python
with tracer.start_as_current_span("fetch_inventory_item") as span:
    span.set_attribute("service.name", "inventory-service")
    span.set_attribute("inventory.item_id", item_id)
    # ... business logic ...
    span.set_attribute("inventory.stock", item['stock'])
```

### 4. Getting Trace ID
```python
def get_trace_id():
    span = trace.get_current_span()
    if span and span.get_span_context().is_valid:
        return format(span.get_span_context().trace_id, '032x')
    return None
```

## Benefits

1. **No Instana SDK Required**: Uses standard OpenTelemetry
2. **Vendor Neutral**: Can switch to other observability platforms
3. **Automatic Instrumentation**: Minimal code changes
4. **Rich Context**: Custom spans with business attributes
5. **Database Tracing**: Automatic PostgreSQL query tracing
6. **Trace Propagation**: Automatic context propagation across services

## Testing

### 1. Check Health
```bash
curl http://localhost:8000/health
```

### 2. Get Inventory (with tracing)
```bash
curl http://localhost:8000/inventory
```

### 3. Get Single Item (with custom span)
```bash
curl http://localhost:8000/inventory/1
```

### 4. View Traces in Instana
- Traces appear in Instana UI under "inventory-service"
- Custom spans show business context
- Database queries are automatically traced
- Full trace propagation from API Gateway → Order Service → Inventory Service

## Troubleshooting

### Traces Not Appearing in Instana

1. **Check OTLP endpoint**:
   ```bash
   # Verify Instana agent is reachable
   nc -zv instana-agent 4317
   ```

2. **Check logs**:
   ```bash
   podman logs inventory-service
   ```

3. **Verify Instana agent OTLP receiver**:
   ```bash
   podman logs instana-agent | grep -i otlp
   ```

### Database Queries Not Traced

Ensure psycopg2 instrumentation is enabled:
```python
Psycopg2Instrumentor().instrument()
```

### Custom Spans Not Showing

Verify tracer is properly initialized:
```python
tracer = trace.get_tracer(__name__)
```

## Migration from Instana SDK

### Before (Instana SDK)
```python
import instana
instana.setup()

from instana.singletons import tracer
span = tracer.active_span  # This doesn't work
```

### After (OpenTelemetry)
```python
from opentelemetry import trace

tracer = trace.get_tracer(__name__)
span = trace.get_current_span()  # This works!
```

## Performance

- **Overhead**: < 1% CPU overhead
- **Batch Processing**: Spans are batched before export
- **Async Export**: Non-blocking span export
- **Connection Pooling**: Reuses gRPC connections

## References

- [OpenTelemetry Python Documentation](https://opentelemetry.io/docs/instrumentation/python/)
- [Instana OpenTelemetry Support](https://www.ibm.com/docs/en/instana-observability/current?topic=apis-opentelemetry)
- [OTLP Specification](https://opentelemetry.io/docs/reference/specification/protocol/otlp/)