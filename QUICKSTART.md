# Quick Start Guide - Instana Demo

## 🚀 5-Minute Setup

### Step 1: Configure Instana Credentials (2 minutes)

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` with your Instana credentials:
   ```bash
   INSTANA_AGENT_KEY=your-agent-key-here
   INSTANA_AGENT_ENDPOINT=ingress-red-saas.instana.io
   ```

3. Edit `frontend/public/index.html` (lines 13-15):
   ```javascript
   ineum('reportingUrl', 'YOUR_INSTANA_REPORTING_URL');
   ineum('key', 'YOUR_EUM_KEY');
   ```
   
   And line 17:
   ```html
   <script async src="YOUR_EUM_SCRIPT_URL"></script>
   ```

### Step 2: Start the Application (2 minutes)

```bash
# Build all containers
podman-compose build

# Start all services
podman-compose up -d

# Wait for services to be ready (30 seconds)
sleep 30

# Verify all services are running
podman-compose ps
```

### Step 3: Access and Test (1 minute)

1. Open browser: http://localhost
2. Create a test order
3. Check Instana dashboard for traces

## 🎯 Quick Demo Flow

### Demo 1: Normal Operation
1. Access http://localhost
2. View inventory and orders
3. Create 2-3 orders
4. **In Instana**: Show service map, traces, and metrics

### Demo 2: Inject Failure
1. Click "Inject High Latency" button
2. Try creating an order (will be slow)
3. **In Instana**: Show latency spike and root cause

### Demo 3: Load Test
```bash
podman-compose --profile load-test up load-generator
```
**In Instana**: Show throughput increase and performance under load

## 🛑 Stop Everything

```bash
podman-compose down
```

## 📊 Service URLs

- **Frontend**: http://localhost
- **API Gateway**: http://localhost:3000
- **Order Service**: http://localhost:3001
- **Inventory Service**: http://localhost:8000

## 🔍 Health Checks

```bash
curl http://localhost:3000/health  # API Gateway
curl http://localhost:3001/health  # Order Service
curl http://localhost:8000/health  # Inventory Service
```

## 🆘 Troubleshooting

**Services not starting?**
```bash
podman-compose logs -f
```

**Database issues?**
```bash
podman-compose restart postgres
sleep 10
podman-compose restart order-service inventory-service
```

**Instana not showing data?**
- Verify credentials in `.env`
- Check agent logs: `podman-compose logs instana-agent-gateway`
- Wait 2-3 minutes for initial data collection

## 📚 Full Documentation

See [README.md](README.md) for complete documentation and all demo scenarios.