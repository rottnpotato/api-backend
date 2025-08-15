/**
 * Test script for AI Proxy API
 * 
 * This script demonstrates how to call the API endpoints programmatically
 * using Node.js and the fetch API.
 * 
 * Usage: node test-api.js
 */

const fetch = require('node-fetch');

// Configuration
const BASE_URL = 'http://localhost:3000';
const USER_TOKEN = 'your-user-jwt-token';
const ADMIN_TOKEN = 'your-admin-jwt-token';

// Helper function for API calls
async function callApi(endpoint, method = 'GET', token = USER_TOKEN, body = null) {
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  const options = {
    method,
    headers
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  try {
    console.log(`Calling ${method} ${endpoint}...`);
    const response = await fetch(`${BASE_URL}${endpoint}`, options);
    const data = await response.json();
    
    console.log(`Response status: ${response.status}`);
    console.log('Response data:', JSON.stringify(data, null, 2));
    
    return data;
  } catch (error) {
    console.error(`Error calling ${endpoint}:`, error.message);
    return null;
  }
}

// Test functions
async function testApiInfo() {
  return callApi('/api/info');
}

async function testGenerateContent() {
  const body = {
    productId: 123,
    productTitle: "Premium Wireless Headphones",
    productLongDescription: "High-quality wireless headphones with noise cancellation.",
    productShortDescription: "Premium wireless headphones.",
    productCategories: ["Electronics", "Audio"],
    productTags: ["wireless", "headphones", "audio"],
    productAttributes: [
      {
        name: "Color",
        values: ["Black", "White", "Blue"]
      },
      {
        name: "Connectivity",
        values: "Bluetooth 5.0"
      }
    ],
    productImage: "https://example.com/images/headphones.jpg",
    productDescriptionType: "long_description",
    userId: "user123",
    currentDomain: "example.com",
    site_url: "https://example.com",
    model_preference: "gemini-pro",
    provider_preference: "gemini",
    persona: "You are an expert e-commerce SEO content optimizer. Enhance the given content while maintaining proper JSON structure and format."
  };
  
  return callApi('/api/generate', 'POST', USER_TOKEN, body);
}

async function testOptimizeContent() {
  const body = {
    license_key: "your-license-key",
    site_url: "https://example.com",
    content: "This is a sample product description that needs optimization. It's a great product with many features.",
    improvement_type: "seo",
    model_preference: "gemini-pro",
    provider_preference: "gemini",
    plugin_version: "1.0.0"
  };
  
  return callApi('/api/optimize', 'POST', USER_TOKEN, body);
}

async function testEnhanceContent() {
  const body = {
    license_key: "your-license-key",
    site_url: "https://example.com",
    content: "This is a sample product description that needs enhancement to make it more engaging for customers.",
    enhancement_type: "tone_professional",
    model_preference: "gemini-pro",
    provider_preference: "gemini",
    plugin_version: "1.0.0",
    enhancement_prompt: "Make this sound more professional and technical",
    current_description: "This is the current product description.",
    current_short_description: "Brief description.",
    current_name: "Product Name"
  };
  
  return callApi('/api/enhance', 'POST', USER_TOKEN, body);
}

async function testBulkGenerateContent() {
  const body = {
    Products: [
      {
        productId: 123,
        productTitle: "Premium Wireless Headphones",
        productLongDescription: "High-quality wireless headphones with noise cancellation.",
        productShortDescription: "Premium wireless headphones.",
        productCategories: ["Electronics", "Audio"],
        productTags: ["wireless", "headphones", "audio"],
        productAttributes: [
          {
            name: "Color",
            values: ["Black", "White", "Blue"]
          },
          {
            name: "Connectivity",
            values: "Bluetooth 5.0"
          }
        ],
        productImage: "https://example.com/images/headphones.jpg",
        userId: "admin123",
        currentDomain: "example.com",
        model_preference: "gemini-pro",
        provider_preference: "gemini"
      },
      {
        productId: 124,
        productTitle: "Ergonomic Office Chair",
        productLongDescription: "Comfortable office chair with lumbar support.",
        productShortDescription: "Ergonomic office chair.",
        productCategories: ["Furniture", "Office"],
        productTags: ["chair", "ergonomic", "office"],
        productAttributes: [
          {
            name: "Color",
            values: ["Black", "Gray"]
          },
          {
            name: "Material",
            values: "Mesh and Leather"
          }
        ],
        productImage: "https://example.com/images/chair.jpg",
        userId: "admin123",
        currentDomain: "example.com",
        model_preference: "gemini-pro",
        provider_preference: "gemini"
      }
    ]
  };
  
  return callApi('/api/bulk-generate', 'POST', ADMIN_TOKEN, body);
}

// Main function to run tests
async function runTests() {
  console.log('Testing AI Proxy API...');
  
  // Uncomment the tests you want to run
  console.log('\n1. Testing API Info endpoint:');
  await testApiInfo();
  
  console.log('\n2. Testing Generate Content endpoint:');
  await testGenerateContent();
  
  console.log('\n3. Testing Optimize Content endpoint:');
  await testOptimizeContent();
  
  console.log('\n4. Testing Enhance Content endpoint:');
  await testEnhanceContent();
  
  console.log('\n5. Testing Bulk Generate Content endpoint:');
  await testBulkGenerateContent();
  
  console.log('\nTests completed!');
}

// Run the tests
runTests().catch(console.error); 