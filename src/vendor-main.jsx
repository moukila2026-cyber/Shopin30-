import React from 'react';
import ReactDOM from 'react-dom/client';
import VendorApp from './vendor/VendorApp.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('vendor-root')).render(
  <React.StrictMode>
    <VendorApp />
  </React.StrictMode>
);
