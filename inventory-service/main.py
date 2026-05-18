import os
import time
import logging
import asyncio
from datetime import datetime
from typing import Optional, List
from contextlib import asynccontextmanager

import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import SimpleConnectionPool
from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from pythonjsonlogger import jsonlogger

# OpenTelemetry imports
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource, SERVICE_NAME
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.psycopg2 import Psycopg2Instrumentor

# Configure OpenTelemetry
resource = Resource(attributes={
    SERVICE_NAME: "inventory-service"
})

# Set up the tracer provider
trace.set_tracer_provider(TracerProvider(resource=resource))
tracer_provider = trace.get_tracer_provider()

# Configure OTLP exporter to send to Instana agent
# Instana agent listens on port 4317 for OTLP by default
otlp_exporter = OTLPSpanExporter(
    endpoint=os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://172.17.0.1:4317"),
    insecure=True
)

# Add span processor
span_processor = BatchSpanProcessor(otlp_exporter)
tracer_provider.add_span_processor(span_processor)

# Get tracer
tracer = trace.get_tracer(__name__)

# Instrument psycopg2 for automatic database tracing
Psycopg2Instrumentor().instrument()

def get_trace_id():
    """Get current OpenTelemetry trace ID"""
    span = trace.get_current_span()
    print('span =', span)
    if span and span.get_span_context().is_valid:
        print('trace ID =', format(span.get_span_context().trace_id, '032x'))
        # Return trace ID as hex string
        return format(span.get_span_context().trace_id, '032x')
    return None

# Configure structured logging
logger = logging.getLogger()
logHandler = logging.StreamHandler()
formatter = jsonlogger.JsonFormatter(
    '%(asctime)s %(name)s %(levelname)s %(message)s',
    rename_fields={'asctime': 'timestamp', 'levelname': 'level'}
)
logHandler.setFormatter(formatter)
logger.addHandler(logHandler)
logger.setLevel(logging.INFO)

# Database configuration
DB_CONFIG = {
    'host': os.getenv('DB_HOST', 'postgres'),
    'port': int(os.getenv('DB_PORT', 5432)),
    'database': os.getenv('DB_NAME', 'ecommerce'),
    'user': os.getenv('DB_USER', 'postgres'),
    'password': os.getenv('DB_PASSWORD', 'postgres'),
}

# Connection pool
db_pool: Optional[SimpleConnectionPool] = None

# Pydantic models
class InventoryItem(BaseModel):
    id: int
    name: str
    stock: int
    price: float

class InventoryUpdate(BaseModel):
    stock: int

class InventoryReduce(BaseModel):
    quantity: int

class HealthResponse(BaseModel):
    status: str
    service: str
    database: str
    timestamp: str

# Lifespan context manager for startup/shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    global db_pool
    try:
        db_pool = SimpleConnectionPool(
            minconn=1,
            maxconn=20,
            **DB_CONFIG
        )
        logger.info("Database connection pool created", extra={
            'service': 'inventory-service',
            'event': 'startup'
        })
    except Exception as e:
        logger.error(f"Failed to create database pool: {e}", extra={
            'service': 'inventory-service',
            'event': 'startup_error'
        })
        raise
    
    yield
    
    # Shutdown
    if db_pool:
        db_pool.closeall()
        logger.info("Database connection pool closed", extra={
            'service': 'inventory-service',
            'event': 'shutdown'
        })

# Initialize FastAPI app
app = FastAPI(
    title="Inventory Service",
    description="Inventory management microservice with OpenTelemetry tracing",
    version="1.0.0",
    lifespan=lifespan
)

# Instrument FastAPI with OpenTelemetry
FastAPIInstrumentor.instrument_app(app)

# Middleware for trace correlation and logging
@app.middleware("http")
async def add_trace_id(request: Request, call_next):
    # Get OpenTelemetry trace ID
    trace_id = get_trace_id()
    request.state.trace_id = trace_id
    
    logger.info("Incoming request", extra={
        'trace_id': trace_id,
        'method': request.method,
        'path': request.url.path,
        'service': 'inventory-service'
    })
    print('trace id from middleware ', trace_id)
    response = await call_next(request)
    if trace_id:
        response.headers['X-Trace-Id'] = trace_id
    return response

# Helper function to simulate database slowness
async def simulate_database_slow(inject_failure: bool):
    if inject_failure:
        delay = 1.0 + (time.time() % 2.0)  # 1-3 seconds
        logger.warning(f"Simulating slow database query", extra={
            'delay': delay,
            'service': 'inventory-service'
        })
        await asyncio.sleep(delay)

# Helper function to get database connection
def get_db_connection():
    if not db_pool:
        raise HTTPException(status_code=503, detail="Database pool not initialized")
    return db_pool.getconn()

def release_db_connection(conn):
    if db_pool and conn:
        db_pool.putconn(conn)

# Health check endpoint
@app.get("/health", response_model=HealthResponse)
async def health_check():
    conn = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT 1")
        cursor.close()
        
        return HealthResponse(
            status="healthy",
            service="inventory-service",
            database="connected",
            timestamp=datetime.utcnow().isoformat()
        )
    except Exception as e:
        logger.error(f"Health check failed: {e}", extra={
            'service': 'inventory-service',
            'error': str(e)
        })
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "service": "inventory-service",
                "database": "disconnected",
                "error": str(e),
                "timestamp": datetime.utcnow().isoformat()
            }
        )
    finally:
        if conn:
            release_db_connection(conn)

# Get all inventory items
@app.get("/inventory", response_model=List[InventoryItem])
async def get_inventory(
    request: Request,
    inject_failure: bool = Query(False)
):
    conn = None
    try:
        await simulate_database_slow(inject_failure)
        
        trace_id = request.state.trace_id
        
        # Create a custom span for business logic
        with tracer.start_as_current_span("fetch_all_inventory") as span:
            span.set_attribute("service.name", "inventory-service")
            span.set_attribute("operation", "get_inventory")
            
            logger.info("Fetching all inventory items", extra={
                'trace_id': trace_id,
                'service': 'inventory-service'
            })
            
            conn = get_db_connection()
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute("SELECT * FROM inventory ORDER BY id")
            items = cursor.fetchall()
            cursor.close()
            
            span.set_attribute("inventory.count", len(items))
            
            logger.info("Inventory items fetched successfully", extra={
                'trace_id': trace_id,
                'count': len(items),
                'service': 'inventory-service'
            })
            
            return [InventoryItem(**item) for item in items]
    except Exception as e:
        logger.error(f"Error fetching inventory: {e}", extra={
            'trace_id': request.state.trace_id,
            'service': 'inventory-service',
            'error': str(e)
        })
        raise HTTPException(status_code=500, detail=f"Failed to fetch inventory: {str(e)}")
    finally:
        if conn:
            release_db_connection(conn)

# Get inventory item by ID
@app.get("/inventory/{item_id}", response_model=InventoryItem)
async def get_inventory_item(
    item_id: int,
    request: Request,
    inject_failure: bool = Query(False)
):
    conn = None
    try:
        await simulate_database_slow(inject_failure)
        
        trace_id = request.state.trace_id
        
        with tracer.start_as_current_span("fetch_inventory_item") as span:
            span.set_attribute("service.name", "inventory-service")
            span.set_attribute("operation", "get_inventory_item")
            span.set_attribute("inventory.item_id", item_id)
            
            logger.info(f"Fetching inventory item", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'service': 'inventory-service'
            })
            
            conn = get_db_connection()
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute("SELECT * FROM inventory WHERE id = %s", (item_id,))
            item = cursor.fetchone()
            cursor.close()
            
            if not item:
                span.set_attribute("error", True)
                span.set_attribute("error.message", "Item not found")
                logger.warning(f"Inventory item not found", extra={
                    'trace_id': trace_id,
                    'item_id': item_id,
                    'service': 'inventory-service'
                })
                raise HTTPException(status_code=404, detail="Inventory item not found")
            
            span.set_attribute("inventory.stock", item['stock'])
            span.set_attribute("inventory.price", float(item['price']))
            
            logger.info(f"Inventory item fetched successfully", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'service': 'inventory-service'
            })
            
            return InventoryItem(**item)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error fetching inventory item: {e}", extra={
            'trace_id': request.state.trace_id,
            'item_id': item_id,
            'service': 'inventory-service',
            'error': str(e)
        })
        raise HTTPException(status_code=500, detail=f"Failed to fetch inventory item: {str(e)}")
    finally:
        if conn:
            release_db_connection(conn)

# Update inventory stock
@app.put("/inventory/{item_id}", response_model=InventoryItem)
async def update_inventory(
    item_id: int,
    update: InventoryUpdate,
    request: Request,
    inject_failure: bool = Query(False)
):
    conn = None
    try:
        await simulate_database_slow(inject_failure)
        
        trace_id = request.state.trace_id
        
        with tracer.start_as_current_span("update_inventory_stock") as span:
            span.set_attribute("service.name", "inventory-service")
            span.set_attribute("operation", "update_inventory")
            span.set_attribute("inventory.item_id", item_id)
            span.set_attribute("inventory.new_stock", update.stock)
            
            logger.info(f"Updating inventory stock", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'new_stock': update.stock,
                'service': 'inventory-service'
            })
            
            conn = get_db_connection()
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                "UPDATE inventory SET stock = %s WHERE id = %s RETURNING *",
                (update.stock, item_id)
            )
            item = cursor.fetchone()
            conn.commit()
            cursor.close()
            
            if not item:
                span.set_attribute("error", True)
                span.set_attribute("error.message", "Item not found")
                logger.warning(f"Inventory item not found for update", extra={
                    'trace_id': trace_id,
                    'item_id': item_id,
                    'service': 'inventory-service'
                })
                raise HTTPException(status_code=404, detail="Inventory item not found")
            
            logger.info(f"Inventory stock updated successfully", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'new_stock': update.stock,
                'service': 'inventory-service'
            })
            
            return InventoryItem(**item)
    except HTTPException:
        raise
    except Exception as e:
        if conn:
            conn.rollback()
        logger.error(f"Error updating inventory: {e}", extra={
            'trace_id': request.state.trace_id,
            'item_id': item_id,
            'service': 'inventory-service',
            'error': str(e)
        })
        raise HTTPException(status_code=500, detail=f"Failed to update inventory: {str(e)}")
    finally:
        if conn:
            release_db_connection(conn)

# Reduce inventory stock (for order processing)
@app.put("/inventory/{item_id}/reduce", response_model=InventoryItem)
async def reduce_inventory(
    item_id: int,
    reduce: InventoryReduce,
    request: Request,
    inject_failure: bool = Query(False)
):
    conn = None
    try:
        await simulate_database_slow(inject_failure)
        
        trace_id = request.state.trace_id
        
        with tracer.start_as_current_span("reduce_inventory_stock") as span:
            span.set_attribute("service.name", "inventory-service")
            span.set_attribute("operation", "reduce_inventory")
            span.set_attribute("inventory.item_id", item_id)
            span.set_attribute("inventory.quantity_to_reduce", reduce.quantity)
            
            logger.info(f"Reducing inventory stock", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'quantity': reduce.quantity,
                'service': 'inventory-service'
            })
            
            conn = get_db_connection()
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            
            # Check current stock
            cursor.execute("SELECT stock FROM inventory WHERE id = %s FOR UPDATE", (item_id,))
            result = cursor.fetchone()
            
            if not result:
                span.set_attribute("error", True)
                span.set_attribute("error.message", "Item not found")
                logger.warning(f"Inventory item not found", extra={
                    'trace_id': trace_id,
                    'item_id': item_id,
                    'service': 'inventory-service'
                })
                raise HTTPException(status_code=404, detail="Inventory item not found")
            
            current_stock = result['stock']
            span.set_attribute("inventory.current_stock", current_stock)
            
            if current_stock < reduce.quantity:
                span.set_attribute("error", True)
                span.set_attribute("error.message", "Insufficient stock")
                logger.warning(f"Insufficient stock", extra={
                    'trace_id': trace_id,
                    'item_id': item_id,
                    'current_stock': current_stock,
                    'requested': reduce.quantity,
                    'service': 'inventory-service'
                })
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock. Available: {current_stock}, Requested: {reduce.quantity}"
                )
            
            # Reduce stock
            cursor.execute(
                "UPDATE inventory SET stock = stock - %s WHERE id = %s RETURNING *",
                (reduce.quantity, item_id)
            )
            item = cursor.fetchone()
            conn.commit()
            cursor.close()
            
            span.set_attribute("inventory.new_stock", item['stock'])
            
            logger.info(f"Inventory stock reduced successfully", extra={
                'trace_id': trace_id,
                'item_id': item_id,
                'quantity_reduced': reduce.quantity,
                'new_stock': item['stock'],
                'service': 'inventory-service'
            })
            
            return InventoryItem(**item)
    except HTTPException:
        raise
    except Exception as e:
        if conn:
            conn.rollback()
        logger.error(f"Error reducing inventory: {e}", extra={
            'trace_id': request.state.trace_id,
            'item_id': item_id,
            'service': 'inventory-service',
            'error': str(e)
        })
        raise HTTPException(status_code=500, detail=f"Failed to reduce inventory: {str(e)}")
    finally:
        if conn:
            release_db_connection(conn)

# Get low stock items
@app.get("/inventory/alerts/low-stock")
async def get_low_stock_items(
    request: Request,
    threshold: int = Query(10, description="Stock threshold"),
    inject_failure: bool = Query(False)
):
    conn = None
    try:
        await simulate_database_slow(inject_failure)
        
        trace_id = request.state.trace_id
        
        with tracer.start_as_current_span("fetch_low_stock_items") as span:
            span.set_attribute("service.name", "inventory-service")
            span.set_attribute("operation", "get_low_stock_items")
            span.set_attribute("inventory.threshold", threshold)
            
            logger.info(f"Fetching low stock items", extra={
                'trace_id': trace_id,
                'threshold': threshold,
                'service': 'inventory-service'
            })
            
            conn = get_db_connection()
            cursor = conn.cursor(cursor_factory=RealDictCursor)
            cursor.execute(
                "SELECT * FROM inventory WHERE stock < %s ORDER BY stock ASC",
                (threshold,)
            )
            items = cursor.fetchall()
            cursor.close()
            
            span.set_attribute("inventory.low_stock_count", len(items))
            
            logger.info(f"Low stock items fetched", extra={
                'trace_id': trace_id,
                'count': len(items),
                'service': 'inventory-service'
            })
            
            return [InventoryItem(**item) for item in items]
    except Exception as e:
        logger.error(f"Error fetching low stock items: {e}", extra={
            'trace_id': request.state.trace_id,
            'service': 'inventory-service',
            'error': str(e)
        })
        raise HTTPException(status_code=500, detail=f"Failed to fetch low stock items: {str(e)}")
    finally:
        if conn:
            release_db_connection(conn)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")

# Made with Bob
