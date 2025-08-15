-- Database initialization script for ecommerce_ai_api authentication

-- Create users table
CREATE TABLE IF NOT EXISTS "Users" (
    "Id" SERIAL PRIMARY KEY,
    "FirstName" VARCHAR(100) NOT NULL,
    "LastName" VARCHAR(100) NOT NULL,
    "Email" VARCHAR(255) NOT NULL UNIQUE,
    "Password" VARCHAR(255) NOT NULL,
    "Status" VARCHAR(20) NOT NULL DEFAULT 'unverified',
    "CreatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "UpdatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create verification tokens table
CREATE TABLE IF NOT EXISTS "VerificationTokens" (
    "Id" SERIAL PRIMARY KEY,
    "Token" VARCHAR(255) NOT NULL,
    "UserId" INTEGER NOT NULL REFERENCES "Users"("Id") ON DELETE CASCADE,
    "Type" VARCHAR(20) NOT NULL DEFAULT 'email_verification',
    "Used" BOOLEAN NOT NULL DEFAULT FALSE,
    "CreatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ExpiresAt" TIMESTAMP NOT NULL
);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION UpdateUpdatedAtColumn()
RETURNS TRIGGER AS $$
BEGIN
    NEW."UpdatedAt" = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatically updating the UpdatedAt timestamp
CREATE TRIGGER UpdateUserTimestamp
BEFORE UPDATE ON "Users"
FOR EACH ROW
EXECUTE FUNCTION UpdateUpdatedAtColumn();

-- Create index on email for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON "Users"("Email");

-- Create index on status for filtering active/inactive users
CREATE INDEX IF NOT EXISTS idx_users_status ON "Users"("Status");

-- Create index on verification tokens
CREATE INDEX IF NOT EXISTS idx_verification_tokens_token ON "VerificationTokens"("Token");
CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id ON "VerificationTokens"("UserId");

-- Insert a default admin user (password is 'password123')
-- In production, replace this with a more secure password
INSERT INTO "Users" ("FirstName", "LastName", "Email", "Password", "Status")
VALUES (
    'Admin',
    'User',
    'admin@example.com',
    '$2y$10$bHv2JGxyQHM06SrKLxXSg.15pgUkkxbJo3AL.6FtiDAxBHX9xoPpO',
    'active'
) ON CONFLICT ("Email") DO NOTHING; 