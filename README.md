## Install/Setup instructions
## Prerequisites

- Node.js (v16+)
- npm or yarn
- PostgreSQL database
- Google Gemini API key (for AI services)

## Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd api-handler
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the root directory with the following environment variables:
   ```
   # Database Configuration
   DB_HOST=localhost
   DB_PORT=5432
   DB_USERNAME=your_db_username
   DB_PASSWORD=your_db_password
   DB_DATABASE=ecommerce_ai_api
   
   # JWT Configuration
   JWT_SECRET=your_jwt_secret
   JWT_EXPIRATION=24h

   # Rate Limiting Configuration
   THROTTLE_TTL=60
   THROTTLE_LIMIT=10
   THROTTLE_AUTH_LIMIT=5
   
   # Email Configuration
   EMAIL_HOST=smtp.example.com
   EMAIL_PORT=587
   EMAIL_USER=your_email@example.com
   EMAIL_PASSWORD=your_email_password
   EMAIL_FROM=no-reply@example.com
   
   # Google Gemini API
   GEMINI_API_KEY=your_gemini_api_key
   
   # API Configuration
   DEFAULT_AI_PROVIDER=gemini
   DEFAULT_MODEL=gemini-2.0-flash
   ```

4. Run database migrations:
   ```bash
   npm run migration:run
   ```

5. Start the application:
   ```bash
   # Development mode
   npm run start:dev
   
   # Production mode
   npm run build
   npm run start:prod
   ```

## Database Setup

1. Create a PostgreSQL database:
   ```sql
   CREATE DATABASE ecommerce_ai_api;
   ```

2. Make sure your database credentials in the `.env` file are correct.

3. Run migrations to set up the database schema:
   ```bash
   npm run migration:run
   ```

## Key Features

1. **Secure Authentication**:
   - JWT-based authentication system
   - uuid-based unique user IDs for better security and collision resistance
   - Email verification for new accounts
   - Password reset with OTP verification

2. **API Key Management**:
   - Create, update, regenerate, and revoke API keys
   - Usage limits and automatic tracking
   - Expiration dates
   - Association with subscription plans

3. **AI Content Generation**:
   - Product description generation
   - Multi-image support for better visual context
   - Content optimization
   - Multiple content types (descriptions, meta tags, SEO text)

## API Documentation

There are multiple ways to explore the API:

1. **Main Postman Collection**: A complete Postman collection is available that separates endpoints into two categories:
   - **User Endpoints**: For regular authenticated users (authentication, AI services, etc.)
   - **Admin Endpoints**: For administrators only (user management, license management, etc.)

2. **AI Proxy Postman Collection**: A focused collection specifically for AI-related endpoints:
   - Located in `api-proxy-postman-collection.json`
   - Separate environment in `api-proxy-environment.json`
   - Detailed documentation in `postman-collection-readme.md`
   - Includes a Node.js test script (`test-api.js`) for programmatic testing

3. **Role-Based Environments**: Separate environment files for different user roles:
   - `postman-environment-user.json` - For regular users
   - `postman-environment-admin.json` - For administrators

4. **API Documentation Guide**: Check out `API-POSTMAN-GUIDE.md` for detailed instructions on using the main collection with either role.

5. **JSON Documentation**: The `api-endpoints.json` file contains detailed API endpoint documentation, including request and response formats.

### Using the Postman Collection

1. Import `postman-collection.json` into Postman
2. Import the appropriate environment file based on your role:
   - Regular users: `postman-environment-user.json`
   - Administrators: `postman-environment-admin.json`
3. Set up your environment variables (baseUrl, userAccessToken or adminAccessToken)
4. Use the pre-configured requests in the appropriate section (User Endpoints or Admin Endpoints)

For more details, see the `API-POSTMAN-GUIDE.md` file.

### Key Endpoints

- **Authentication**
  - `POST /auth/register` - Register a new user
  - `POST /auth/login` - Login and get JWT token
  - `GET /auth/verify` - Verify email address
  - `POST /auth/forgot-password` - Request password reset

- **API Keys**
  - `POST /api-keys` - Create a new API key
  - `GET /api-keys` - List all API keys
  - `PATCH /api-keys/:id` - Update an API key
  - `PUT /api-keys/:id/revoke` - Revoke an API key

- **AI Services**
  - `GET /api/info` - Get information about available AI services
  - `POST /api/generate` - Generate content for products
  - `POST /api/optimize` - Optimize existing content
  - `POST /api/enhance` - Enhance content with specific improvements

## Authentication

Most endpoints require authentication. There are two methods:

1. **JWT Authentication**: For admin endpoints
   - Include the JWT token in the Authorization header:
   ```
   Authorization: Bearer your_jwt_token
   ```

2. **API Key Authentication**: For AI service endpoints
   - Include the API key in the x-api-key header:
   ```
   x-api-key: your_api_key
   ```

## AI Generate Endpoint

The `/api/generate` endpoint accepts the following structure:

```json
{
  "productId": 123,
  "productTitle": "Product Name",
  "productLongDescription": "Detailed product description...",
  "productShortDescription": "Brief product description",
  "productCategories": ["Category1", "Category2"],
  "productTags": ["tag1", "tag2"],
  "productAttributes": [
    {"name": "Color", "value": "Blue"},
    {"name": "Size", "value": "Medium"}
  ],
  "productImage": "https://example.com/image.jpg",
  "productDescriptionType": "long_description",
  "userId": "unique_user_id_string",
  "currentDomain": "yourdomain.com"
}
```

For `productImage`, you can use either a single URL string or an array of URLs:
```json
"productImage": ["https://example.com/image1.jpg", "https://example.com/image2.jpg"]
```

The response will contain raw text content without any JSON wrappers.

## NOTE: Adjust the DEFAULT_MODEL to gemini-2.0-flash for faster results

