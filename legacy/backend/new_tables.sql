CREATE TABLE IF NOT EXISTS "TokenBlacklist" (
  "token" VARCHAR(500) PRIMARY KEY,
  "expiresAt" TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS "FIR" (
  "firID" SERIAL PRIMARY KEY,
  "firNumber" VARCHAR(50) UNIQUE NOT NULL,
  "complainantName" VARCHAR(150) NOT NULL,
  "complainantCNIC" VARCHAR(20),
  "incidentDetails" TEXT,
  "status" VARCHAR(50) DEFAULT 'Registered',
  "registeredByID" INT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "DocumentApproval" (
  "approvalID" SERIAL PRIMARY KEY,
  "documentType" VARCHAR(100),
  "referenceID" INT,
  "status" VARCHAR(50) DEFAULT 'Pending',
  "comments" TEXT,
  "reviewedByID" INT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "InvestigationTimeline" (
  "eventID" SERIAL PRIMARY KEY,
  "caseID" INT,
  "action" VARCHAR(255) NOT NULL,
  "details" TEXT,
  "performedByID" INT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "MLTrainingHistory" (
  "trainingID" SERIAL PRIMARY KEY,
  "modelType" VARCHAR(100),
  "accuracy" DECIMAL(5,2),
  "loss" DECIMAL(5,2),
  "trainedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "PatrolRecommendation" (
  "recommendationID" SERIAL PRIMARY KEY,
  "district" VARCHAR(100),
  "priority" VARCHAR(50),
  "reason" TEXT,
  "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
