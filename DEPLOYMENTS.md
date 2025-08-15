# Deployment Guide for API Handler

This guide provides step-by-step instructions for deploying the API Handler service to a production environment.

## Prerequisites

- Node.js 18+ (LTS recommended)
- npm or yarn
- PostgreSQL database server
- Domain name with SSL certificate (for gAuth)
- SSH access to your server


### Traditional Server Deployment

#### Server Preparation

1. Update your server:
   ```bash
   sudo apt update
   sudo apt upgrade -y
   ```

2. Install Node.js and npm:
   ```bash
   sudo apt install nodejs
   ```

3. Install PostgreSQL:
   ```bash
   sudo apt install postgresql postgresql-contrib -y
   ```

4. Configure PostgreSQL:
   ```bash
   sudo -u postgres psql
   ```

   In the PostgreSQL shell:
   ```sql
   CREATE DATABASE ecommerce_ai_api;
   CREATE USER apiuser WITH ENCRYPTED PASSWORD 'your_secure_password';
   GRANT ALL PRIVILEGES ON DATABASE ecommerce_ai_api TO apiuser;
   \q
   ```

5. Install PM2 for process management:
   ```bash
   sudo npm install -g pm2
   ```

#### Application Deployment

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/api-handler.git
   cd api-handler
   ```

2. Install dependencies:
   ```bash
   npm install --force
   ```

3. Create the production .env file:
   ```bash
   nano .env
   ```

4. Edit the .env file with your production values:
   ```bash
   nano .env
   ```
   Be sure to update the database credentials, API keys, and other settings.

5. Build the application:
   ```bash
   npm run build
   ```

6. Run database migrations:
   ```bash
   npm run migration:run
   ```

7. Start the application with PM2:
   ```bash
   pm2 start dist/main.js --name api-handler
   pm2 save
   pm2 startup
   ```

8. Configure a reverse proxy with Nginx:
   ```bash
   sudo apt install nginx -y
   ```

   Create a Nginx configuration:
   ```bash
   sudo nano /etc/nginx/sites-available/api-handler
   ```

   Add configuration:
   ```nginx
   server {
       listen 80;
       server_name yourdomain.com;

       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

   Enable the site:
   ```bash
   sudo ln -s /etc/nginx/sites-available/api-handler /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

9. Set up SSL with Certbot:
   ```bash
   sudo apt install certbot python3-certbot-nginx -y
   sudo certbot --nginx -d yourdomain.com
   ```