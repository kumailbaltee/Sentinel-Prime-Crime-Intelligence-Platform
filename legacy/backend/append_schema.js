const fs = require('fs');

const sql = `

-- Fix OTP storage
CREATE TABLE IF NOT EXISTS otp_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  otp_code VARCHAR(6) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Token blacklist
CREATE TABLE IF NOT EXISTS token_blacklist (
  id SERIAL PRIMARY KEY,
  token TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- User roles
CREATE TABLE IF NOT EXISTS user_roles (
  id SERIAL PRIMARY KEY,
  role_name VARCHAR(50) NOT NULL,
  permissions JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Criminal history tracking
CREATE TABLE IF NOT EXISTS criminal_history (
  id SERIAL PRIMARY KEY,
  criminal_id INTEGER REFERENCES criminals(id),
  changed_by INTEGER,
  old_data JSONB,
  new_data JSONB,
  changed_at TIMESTAMP DEFAULT NOW()
);

-- Case tasks
CREATE TABLE IF NOT EXISTS case_tasks (
  id SERIAL PRIMARY KEY,
  case_id INTEGER REFERENCES cases(id),
  assigned_to INTEGER,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  due_date DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Case witnesses
CREATE TABLE IF NOT EXISTS case_witnesses (
  id SERIAL PRIMARY KEY,
  case_id INTEGER REFERENCES cases(id),
  name VARCHAR(100) NOT NULL,
  contact VARCHAR(50),
  statement TEXT,
  added_by INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_criminals_cnic ON criminals(cnic);
CREATE INDEX IF NOT EXISTS idx_criminals_status ON criminals(status);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(timestamp);
`;

fs.appendFileSync('../database/schema.sql', sql);
console.log('Appended SQL script to schema.sql');
