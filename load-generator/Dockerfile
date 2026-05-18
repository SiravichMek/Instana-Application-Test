FROM grafana/k6:latest

WORKDIR /scripts

# Copy k6 test scripts
COPY load-test.js .

# Default command - can be overridden
CMD ["run", "/scripts/load-test.js"]