#!/bin/bash

# Demo Control Script for Instana Observability Demo
# This script provides easy commands to manage the demo environment

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

check_env() {
    if [ ! -f .env ]; then
        print_error ".env file not found!"
        print_info "Please copy .env.example to .env and configure your Instana credentials"
        echo "  cp .env.example .env"
        exit 1
    fi
    
    if grep -q "your-agent-key-here" .env; then
        print_warning "Instana credentials not configured in .env"
        print_info "Please edit .env and add your Instana Agent Key and Endpoint"
        exit 1
    fi
    
    print_success "Environment configuration found"
}

check_podman() {
    if ! command -v podman-compose &> /dev/null; then
        print_error "podman-compose not found!"
        print_info "Please install podman-compose first"
        exit 1
    fi
    print_success "Podman Compose is installed"
}

# Command handlers
cmd_setup() {
    print_header "Setting Up Demo Environment"
    
    check_podman
    
    if [ ! -f .env ]; then
        print_info "Creating .env from template..."
        cp .env.example .env
        print_warning "Please edit .env and configure your Instana credentials"
        print_info "Then run: ./demo-control.sh start"
        exit 0
    fi
    
    check_env
    print_success "Setup complete!"
}

cmd_build() {
    print_header "Building All Services"
    check_env
    podman-compose build
    print_success "Build complete!"
}

cmd_start() {
    print_header "Starting All Services"
    check_env
    
    print_info "Starting services..."
    podman-compose up -d
    
    print_info "Waiting for services to be ready..."
    sleep 10
    
    print_success "Services started!"
    cmd_status
    
    echo ""
    print_info "Access the application at: http://localhost"
    print_info "API Gateway: http://localhost:3000"
}

cmd_stop() {
    print_header "Stopping All Services"
    podman-compose down
    print_success "Services stopped!"
}

cmd_restart() {
    print_header "Restarting All Services"
    cmd_stop
    sleep 2
    cmd_start
}

cmd_status() {
    print_header "Service Status"
    podman-compose ps
}

cmd_logs() {
    service=${1:-}
    if [ -z "$service" ]; then
        print_header "Showing All Logs (Ctrl+C to exit)"
        podman-compose logs -f
    else
        print_header "Showing Logs for $service (Ctrl+C to exit)"
        podman-compose logs -f "$service"
    fi
}

cmd_health() {
    print_header "Health Check"
    
    echo -e "\n${BLUE}API Gateway:${NC}"
    curl -s http://localhost:3000/health | jq '.' 2>/dev/null || print_error "API Gateway not responding"
    
    echo -e "\n${BLUE}Order Service:${NC}"
    curl -s http://localhost:3001/health | jq '.' 2>/dev/null || print_error "Order Service not responding"
    
    echo -e "\n${BLUE}Inventory Service:${NC}"
    curl -s http://localhost:8000/health | jq '.' 2>/dev/null || print_error "Inventory Service not responding"
    
    echo -e "\n${BLUE}Instana Agent:${NC}"
    if podman ps | grep -q instana-agent; then
        print_success "Instana Agent is running"
    else
        print_error "Instana Agent is not running"
    fi
}

cmd_load_test() {
    print_header "Starting Load Test"
    check_env
    
    print_info "Running k6 load test..."
    podman-compose --profile load-test up load-generator
    
    print_success "Load test complete!"
    print_info "Check Instana dashboard for metrics"
}

cmd_inject_failure() {
    type=${1:-high_latency}
    print_header "Injecting Failure: $type"
    
    curl -X POST http://localhost:3000/api/admin/inject-failure \
        -H "Content-Type: application/json" \
        -d "{\"type\": \"$type\"}" | jq '.'
    
    print_success "Failure injected!"
    print_info "Check Instana dashboard to observe the impact"
}

cmd_reset() {
    print_header "Resetting to Normal Operation"
    
    curl -X POST http://localhost:3000/api/admin/inject-failure \
        -H "Content-Type: application/json" \
        -d '{"type": "reset"}' | jq '.'
    
    print_success "System reset to normal operation"
}

cmd_clean() {
    print_header "Cleaning Up"
    
    print_warning "This will remove all containers and volumes!"
    read -p "Are you sure? (y/N) " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        podman-compose down -v
        print_success "Cleanup complete!"
    else
        print_info "Cleanup cancelled"
    fi
}

cmd_demo() {
    scenario=${1:-1}
    
    case $scenario in
        1)
            print_header "Demo Scenario 1: Normal Operation"
            print_info "1. Open http://localhost in your browser"
            print_info "2. View the dashboard showing orders and inventory"
            print_info "3. Create a few test orders"
            print_info "4. In Instana, observe:"
            print_info "   - Service dependencies and call paths"
            print_info "   - Metrics: latency, throughput, error rates"
            print_info "   - Distributed traces for order creation"
            ;;
        2)
            print_header "Demo Scenario 2: High Latency"
            cmd_inject_failure "high_latency"
            print_info "Now try creating orders in the UI"
            print_info "In Instana, observe the latency spike and root cause"
            ;;
        3)
            print_header "Demo Scenario 3: Service Errors"
            cmd_inject_failure "service_error"
            print_info "Now try creating orders in the UI"
            print_info "In Instana, observe error rates and failed traces"
            ;;
        4)
            print_header "Demo Scenario 4: Database Slowness"
            cmd_inject_failure "database_slow"
            print_info "Now fetch orders or inventory in the UI"
            print_info "In Instana, observe slow database queries"
            ;;
        5)
            print_header "Demo Scenario 5: Load Test"
            cmd_load_test
            ;;
        *)
            print_error "Unknown scenario: $scenario"
            print_info "Available scenarios: 1, 2, 3, 4, 5"
            ;;
    esac
}

cmd_help() {
    cat << EOF
${BLUE}Instana Observability Demo - Control Script${NC}

${GREEN}Usage:${NC}
  ./demo-control.sh <command> [options]

${GREEN}Commands:${NC}
  ${YELLOW}setup${NC}           - Initial setup (create .env file)
  ${YELLOW}build${NC}           - Build all service containers
  ${YELLOW}start${NC}           - Start all services
  ${YELLOW}stop${NC}            - Stop all services
  ${YELLOW}restart${NC}         - Restart all services
  ${YELLOW}status${NC}          - Show service status
  ${YELLOW}logs${NC} [service]  - Show logs (all or specific service)
  ${YELLOW}health${NC}          - Check health of all services
  ${YELLOW}load-test${NC}       - Run k6 load test
  ${YELLOW}inject${NC} <type>   - Inject failure (high_latency, service_error, database_slow)
  ${YELLOW}reset${NC}           - Reset to normal operation
  ${YELLOW}demo${NC} <scenario> - Run demo scenario (1-5)
  ${YELLOW}clean${NC}           - Remove all containers and volumes
  ${YELLOW}help${NC}            - Show this help message

${GREEN}Examples:${NC}
  ./demo-control.sh setup
  ./demo-control.sh start
  ./demo-control.sh logs api-gateway
  ./demo-control.sh inject high_latency
  ./demo-control.sh demo 2
  ./demo-control.sh reset

${GREEN}Demo Scenarios:${NC}
  1 - Normal Operation
  2 - High Latency Injection
  3 - Service Error Injection
  4 - Database Slowness
  5 - Load Testing

${GREEN}Service Names:${NC}
  - api-gateway
  - order-service
  - inventory-service
  - postgres
  - frontend
  - instana-agent

For more information, see README.md
EOF
}

# Main script
main() {
    command=${1:-help}
    shift || true
    
    case $command in
        setup)
            cmd_setup
            ;;
        build)
            cmd_build
            ;;
        start)
            cmd_start
            ;;
        stop)
            cmd_stop
            ;;
        restart)
            cmd_restart
            ;;
        status)
            cmd_status
            ;;
        logs)
            cmd_logs "$@"
            ;;
        health)
            cmd_health
            ;;
        load-test|loadtest)
            cmd_load_test
            ;;
        inject)
            cmd_inject_failure "$@"
            ;;
        reset)
            cmd_reset
            ;;
        demo)
            cmd_demo "$@"
            ;;
        clean)
            cmd_clean
            ;;
        help|--help|-h)
            cmd_help
            ;;
        *)
            print_error "Unknown command: $command"
            echo ""
            cmd_help
            exit 1
            ;;
    esac
}

# Run main function
main "$@"

# Made with Bob
