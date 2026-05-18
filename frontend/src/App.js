import React, { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

function App() {
  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [newOrder, setNewOrder] = useState({ productId: '', quantity: 1 });
  const [stats, setStats] = useState({ totalOrders: 0, totalRevenue: 0 });

  // API Gateway base URL
  const API_BASE = '/api';

  // Track page view with Instana EUM
  useEffect(() => {
    if (window.ineum) {
      window.ineum('page', 'dashboard');
      window.ineum('user', 'demo-user-' + Math.floor(Math.random() * 1000));
    }
  }, []);

  // Fetch inventory
  const fetchInventory = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Custom trace marker for Instana
      if (window.ineum) {
        window.ineum('startSpaPageTransition');
      }
      
      const response = await axios.get(`${API_BASE}/inventory`);
      setInventory(response.data);
      
      if (window.ineum) {
        window.ineum('endSpaPageTransition', { status: 'success' });
      }
    } catch (err) {
      setError('Failed to fetch inventory: ' + err.message);
      if (window.ineum) {
        window.ineum('reportError', err);
      }
    } finally {
      setLoading(false);
    }
  };

  // Fetch orders
  const fetchOrders = async () => {
    try {
      setLoading(true);
      setError(null);
      
      if (window.ineum) {
        window.ineum('startSpaPageTransition');
      }
      
      const response = await axios.get(`${API_BASE}/orders`);
      setOrders(response.data);
      
      // Calculate stats
      const total = response.data.length;
      const revenue = response.data.reduce((sum, order) => sum + parseFloat(order.total_price || 0),0);
      setStats({ totalOrders: total, totalRevenue: revenue });
      
      if (window.ineum) {
        window.ineum('endSpaPageTransition', { status: 'success' });
      }
    } catch (err) {
      setError('Failed to fetch orders: ' + err.message);
      if (window.ineum) {
        window.ineum('reportError', err);
      }
    } finally {
      setLoading(false);
    }
  };

  // Create new order
  const createOrder = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      
      // Track custom event
      if (window.ineum) {
        window.ineum('reportEvent', 'order_creation_started', {
          productId: newOrder.productId,
          quantity: newOrder.quantity
        });
      }
      
      const response = await axios.post(`${API_BASE}/orders`, {
        product_id: parseInt(newOrder.productId),
        quantity: parseInt(newOrder.quantity)
      });
      
      if (window.ineum) {
        window.ineum('reportEvent', 'order_creation_completed', {
          orderId: response.data.id
        });
      }
      
      alert('Order created successfully!');
      setNewOrder({ productId: '', quantity: 1 });
      fetchOrders();
      fetchInventory();
    } catch (err) {
      setError('Failed to create order: ' + err.message);
      if (window.ineum) {
        window.ineum('reportError', err);
        window.ineum('reportEvent', 'order_creation_failed', {
          error: err.message
        });
      }
    } finally {
      setLoading(false);
    }
  };

  // Trigger failure scenarios
  const triggerFailure = async (type) => {
    try {
      setLoading(true);
      await axios.post(`${API_BASE}/admin/inject-failure`, { type });
      alert(`Failure scenario "${type}" triggered!`);
    } catch (err) {
      setError('Failed to trigger failure: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Initial data load
  useEffect(() => {
    fetchInventory();
    fetchOrders();
  }, []);

  return (
    <div className="App">
      <header className="App-header">
        <h1>🛒 Instana Demo - E-Commerce Platform</h1>
        <p>Full-Stack Observability Demonstration</p>
      </header>

      <div className="container">
        {error && <div className="error-banner">{error}</div>}
        
        {/* Stats Dashboard */}
        <div className="stats-section">
          <div className="stat-card">
            <h3>Total Orders</h3>
            <p className="stat-value">{stats.totalOrders}</p>
          </div>
          <div className="stat-card">
            <h3>Total Revenue</h3>
            <p className="stat-value">
              ${Number(stats.totalRevenue || 0).toFixed(2)}
            </p>

          </div>
        </div>

        {/* Create Order Form */}
        <div className="section">
          <h2>Create New Order</h2>
          <form onSubmit={createOrder} className="order-form">
            <input
              type="number"
              placeholder="Product ID"
              value={newOrder.productId}
              onChange={(e) => setNewOrder({ ...newOrder, productId: e.target.value })}
              required
              min="1"
            />
            <input
              type="number"
              placeholder="Quantity"
              value={newOrder.quantity}
              onChange={(e) => setNewOrder({ ...newOrder, quantity: e.target.value })}
              required
              min="1"
            />
            <button type="submit" disabled={loading}>
              {loading ? 'Processing...' : 'Create Order'}
            </button>
          </form>
        </div>

        {/* Inventory Section */}
        <div className="section">
          <div className="section-header">
            <h2>Inventory</h2>
            <button onClick={fetchInventory} disabled={loading}>
              Refresh
            </button>
          </div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product Name</th>
                  <th>Stock</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((item) => (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td>{item.name}</td>
                    <td className={item.stock < 10 ? 'low-stock' : ''}>{item.stock}</td>
                    <td>${item.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Orders Section */}
        <div className="section">
          <div className="section-header">
            <h2>Recent Orders</h2>
            <button onClick={fetchOrders} disabled={loading}>
              Refresh
            </button>
          </div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Product ID</th>
                  <th>Quantity</th>
                  <th>Total Price</th>
                  <th>Status</th>
                  <th>Created At</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.id}</td>
                    <td>{order.product_id}</td>
                    <td>{order.quantity}</td>
                    <td>${order.total_price}</td>
                    <td>
                      <span className={`status-badge status-${order.status}`}>
                        {order.status}
                      </span>
                    </td>
                    <td>{new Date(order.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Failure Injection Controls */}
        <div className="section admin-section">
          <h2>🔧 Admin: Failure Injection</h2>
          <div className="button-group">
            <button 
              onClick={() => triggerFailure('high_latency')} 
              className="btn-warning"
              disabled={loading}
            >
              Inject High Latency
            </button>
            <button 
              onClick={() => triggerFailure('service_error')} 
              className="btn-danger"
              disabled={loading}
            >
              Inject Service Error
            </button>
            <button 
              onClick={() => triggerFailure('database_slow')} 
              className="btn-warning"
              disabled={loading}
            >
              Slow Database Queries
            </button>
            <button 
              onClick={() => triggerFailure('reset')} 
              className="btn-success"
              disabled={loading}
            >
              Reset (Normal Operation)
            </button>
          </div>
        </div>
      </div>

      <footer className="App-footer">
        <p>Powered by IBM Instana | Microservices Observability Demo</p>
      </footer>
    </div>
  );
}

export default App;

// Made with Bob
