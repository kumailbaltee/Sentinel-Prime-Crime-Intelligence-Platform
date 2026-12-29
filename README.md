Sentinel Prime – Crime Intelligence Platform
An Integrated Crime Intelligence, Investigation Management and Decision-Support Platform
Final Year Project (FYP)
Department of Computer Science
Faculty of Computing and Engineering Sciences
SZABIST University, Islamabad
Session: Spring 2026
________________________________________
Project Introduction
Crime intelligence is often distributed across disconnected registers, spreadsheets, case files, and paper-based evidence records. Sentinel Prime brings these workflows together in a centralized and secure web-based platform, allowing investigators, analysts, and command staff to work with organized and interconnected information.
The system integrates identity and access management, crime forecasting, threat intelligence analysis, criminal behaviour profiling, criminal intelligence registry, case and FIR management, digital evidence management with chain of custody, field operations, personnel and resource management, encrypted inter-agency communication, emergency response, and a command intelligence dashboard.
Sentinel Prime is developed as an academic software engineering project for research, learning, and demonstration. It is not an officially deployed law-enforcement system and does not contain real police, investigation, or citizen records.
________________________________________
Academic Project Information
Field	Details
Project Title	Sentinel Prime – Crime Intelligence Platform
Project Type	Final Year Project (FYP)
Degree Program	Bachelor of Science in Computer Science
Department	Department of Computer Science
Faculty	Faculty of Computing and Engineering Sciences
University	SZABIST University, Islamabad
Academic Session	Spring 2026
Project Supervisor	Mr. Sheikh Abdul Wahab
This project demonstrates crime intelligence management, investigation support, secure access management, analytical capabilities, and integrated information systems.
Usage: The project is intended for academic and educational purposes. No open-source licence has been added. Contact the project authors before reusing or redistributing the code.
________________________________________
Project Objectives
The main objectives of Sentinel Prime are:
•	Provide a centralized, role-controlled workspace for crime intelligence information.
•	Support crime analysis and short-term crime risk forecasting using machine learning.
•	Analyse intelligence reports for threat levels, entities, and summaries.
•	Support criminal behaviour profiling, risk scoring, association networks, and watchlists.
•	Manage FIRs, cases, investigation tasks, milestones, witnesses, and accused persons.
•	Store digital evidence with integrity hashes and a chain-of-custody ledger.
•	Coordinate field missions, deployments, officer locations, and encrypted field messages.
•	Manage officer profiles, duty rosters, resources, and equipment or vehicle allocations.
•	Provide encrypted communication channels for inter-agency coordination.
•	Support emergency SOS alerts, location updates, notifications, and response tracking.
•	Present command-level trends, hotspots, deployment, and performance information through a centralized dashboard.
________________________________________
Main Features and System Modules
Sentinel Prime consists of twelve integrated modules.
#	Module	Implemented Capabilities
1	Secure Access & Identity Management	Email OTP registration, optional Google OAuth, login/logout, JWT access and refresh tokens, token blacklist, password reset, password policies, bcrypt hashing, role-based access control, access-request approval, account lockout, audit logs, and login activity.
2	Crime Forecast Engine	Crime risk predictions through the Flask ML service, scikit-learn models, heatmaps, hotspot views, prediction history, risk alerts, and SQL baseline fallback.
3	Threat Intelligence Analyzer	Intelligence report submission, threat classification using DistilBERT/Transformers, entity extraction, report summarization, keyword analysis, and report searching/filtering.
4	Criminal Behaviour Profiler	Offender risk scoring, behavioural profiling, association/network graphs using NetworkX and vis-network, watchlist flags, and profiler metrics.
5	Criminal Intelligence Registry	Criminal and offender records, offences, associations, risk profiles, watchlists, timelines, and search/filtering.
6	Case & Investigation Management	Case and FIR creation, FIR compliance fields, case timelines, assigned officers, linked criminals, milestones, tasks, witnesses, accused persons, status tracking, and printable case records.
7	Digital Evidence Vault	Evidence uploads, metadata, SHA-256 integrity hashes, case-evidence linking, chain-of-custody entries, verification, and access control. Evidence files are stored locally and are not committed to Git.
8	Field Operations Command Center	Missions, deployments, officer location tracking, operation reports, field messages, and field radio functionality. Message bodies are protected using AES-256-CBC encryption.
9	Personnel & Resource Management	Officer profiles, service records, duty rosters, shift scheduling, overlap validation, equipment and vehicle inventory, allocation/return ledger, and personnel/resource metrics.
10	Secure Inter-Agency Communication	Direct, group, and inter-agency channels, AES-256-CBC encrypted messages, delivery/read receipts, hashed attachments, channel membership management, and emergency broadcasts.
11	Emergency Response & Alert System	One-click SOS alerts, alert lifecycle management, browser geolocation updates, dashboard/email/SMS-webhook notification ledger, and response-time tracking.
12	Command Intelligence Dashboard	Role-aware crime trends, hotspots, cases, officer deployment, operations, performance, and coverage information. Integrates information from other modules and generates PDF analytical reports.
Additional Cross-Cutting Features
•	Role-specific workspaces for Admin, Commander, Analyst, and Officer.
•	Real-time notifications using Socket.IO.
•	Audit logging and activity tracking.
•	PDF report generation and export.
•	Responsive React-based user interface.
•	Centralized database-backed information management.
________________________________________
Technologies Used
Actual dependency versions are declared in the relevant project configuration files.
Layer	Technologies
Frontend	React 19, React Router 7, Tailwind CSS 3, Chart.js, Recharts, Leaflet, vis-network, Axios, Socket.IO Client, Lucide Icons, Create React App
Backend	Node.js, Express 4, Socket.IO, PostgreSQL (pg), ioredis, JSON Web Tokens, bcrypt, Node.js Crypto, Multer, Nodemailer, google-auth-library, PDFKit, Axios, dotenv, UUID
Machine Learning Service	Python 3, Flask 3, Flask-CORS, scikit-learn, pandas, NumPy, joblib, NLTK, NetworkX, HuggingFace Transformers, DistilBERT, PyTorch
Database and Infrastructure	PostgreSQL, Redis, Docker, Docker Compose, Nginx
Development Tools	Git, GitHub, npm, Visual Studio Code, Postman, Windows batch and PowerShell scripts
Database and infrastructure notes:
•	PostgreSQL schema contains 49 tables.
•	PostgreSQL 16 is used in Docker Compose.
•	The project has also been tested locally with PostgreSQL 18.
•	Redis supports sessions, OTPs, caching, and pub/sub functionality.
•	Docker Compose provides an optional containerized deployment workflow.
________________________________________
System Architecture
Sentinel Prime follows a multi-component architecture in which the React frontend, Express backend, PostgreSQL database, Redis, and Python-based machine learning service communicate with one another.
+--------------------------+       HTTPS / REST + WebSocket       +---------------------------+
| React Client             | <-----------------------------------> | Express API               |
| Port 3000                |                                       | Port 5000                 |
| Pages and Role Workspaces|                                       | JWT, RBAC, Socket.IO       |
+--------------------------+                                       +-------------+-------------+
                                                                                 |
                                                  +------------------------------+
                                                  |
                             +--------------------+-------------------+
                             |                                        |
                             v                                        v
                    +-------------------+                    +-------------------+
                    | PostgreSQL        |                    | Redis             |
                    | 49 Tables         |                    | Tokens, OTPs,     |
                    | Schema + Migrations|                   | Caching, Pub/Sub  |
                    +-------------------+                    +-------------------+
                                                                      |
                                                                      v
                                                         +---------------------------+
                                                         | Flask ML Service          |
                                                         | Port 8000                 |
                                                         | Forecast, Threat, Profile |
                                                         +---------------------------+
Architecture Components
1. Frontend – apps/client/
A React single-page application containing public landing and authentication pages, along with protected role-based workspaces.
2. Backend – apps/server/
An Express REST API under /api, with Socket.IO real-time events. It handles application logic, authentication, authorization, OTP verification, access-request approval, and audit logging.
3. Database – database/
PostgreSQL stores application records and structured information.
•	schema.sql defines the current 49-table database schema.
•	seed.sql contains structural reference data, including roles and permissions.
•	migrations/002-008 provide incremental upgrades for older database versions.
4. Machine Learning Service – apps/ml-service/
A Flask-based service protected through the x-api-key request header.
•	Crime forecasting and behaviour profiler models use scikit-learn.
•	Threat analysis uses a HuggingFace DistilBERT base model or an optional fine-tuned model.
•	Trained model artifacts are excluded from Git and can be restored through training scripts.
5. Digital Evidence and Attachment Storage
Evidence files and communication attachments are stored on local disk under apps/server/storage/. They are not stored directly in PostgreSQL or committed to Git.
6. Optional Containerized Deployment
docker-compose.yml can orchestrate the client, server, ML service, PostgreSQL, Redis, and Nginx.
7. Legacy and Reference Components
The legacy/ and microservices/ directories preserve earlier prototype and microservice work for reference. The current running application uses apps/server, apps/client, and apps/ml-service.
For additional architectural information, see docs/ARCHITECTURE.md.
________________________________________
Repository Structure
sentinel-prime-crime-intelligence-platform/
│
├── apps/
│   ├── client/                 # React frontend
│   ├── server/                 # Express API server
│   └── ml-service/             # Flask ML service and training scripts
│
├── database/
│   ├── schema.sql              # Complete current database schema
│   ├── seed.sql                # Roles and permissions reference data
│   └── migrations/             # Incremental migrations 002-008
│
├── docs/                       # Architecture, setup, audit and recovery docs
├── legacy/                     # Earlier prototype code
├── microservices/              # Earlier microservice prototypes
├── scripts/                    # Setup, run and database helper scripts
├── tests/
│   └── e2e/                    # End-to-end feature tests
│
├── tools/                      # Local helper tools
├── docker-compose.yml          # Optional container configuration
├── nginx.conf                  # Reverse proxy configuration
├── package.json                # Root convenience scripts
└── README.md
________________________________________
Installation and Setup
These instructions assume a clean development machine.
For full backup, restoration, and new-laptop recovery procedures, see docs/SETUP_AND_RECOVERY.md.
Prerequisites
Software	Version / Notes
Git	Any recent version
Node.js and npm	Node.js 18+; tested with v22.12
Python and pip	Python 3.10+; tested with Python 3.13
PostgreSQL	14+; tested with PostgreSQL 18
Redis	Redis 6+ server
Docker Desktop	Optional
Internet Access	Required for dependency installation and initial model downloads
PyTorch and Transformers packages are relatively large. Initial installation and model downloads may take several minutes, especially on CPU-only machines.
1. Clone the Repository
git clone https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git

cd Sentinel-Prime-Crime-Intelligence-Platform
2. Install Dependencies
Install backend dependencies:
npm --prefix apps/server install
Install frontend dependencies:
npm --prefix apps/client install
Create a Python virtual environment:
python -m venv .venv
Activate it on Windows:
.venv\Scripts\activate
On Linux/macOS:
source .venv/bin/activate
Upgrade pip and install ML service dependencies:
python -m pip install --upgrade pip

python -m pip install -r apps/ml-service/requirements.txt
3. Create the PostgreSQL Database
Create an empty database named sentinel_prime.
Using PostgreSQL command-line tools:
createdb -U postgres -h localhost sentinel_prime
Initialize the database schema:
psql -U postgres -h localhost -d sentinel_prime -f database/schema.sql
Load the reference seed data:
psql -U postgres -h localhost -d sentinel_prime -f database/seed.sql
Important database notes:
•	database/schema.sql creates the complete current database schema, including all 49 tables.
•	database/seed.sql loads the four roles and their permission matrix.
•	No user accounts, cases, evidence, or operational records are included in the public repository.
•	Migrations 002-008 are intended for upgrading older databases.
•	On a fresh database, use schema.sql and seed.sql; do not use migrations as a replacement for the initial schema.
To upgrade an older database, configure the backend environment and run:
npm run db:migrate
4. Configure Environment Files
The repository provides safe environment templates:
•	apps/server/.env.example
•	apps/client/.env.example
Real .env files are excluded from Git and must never be committed.
Recommended setup:
Run the environment initialization script:
node scripts/init-env.js
This generates local environment files with fresh random secrets and prompts for the database password.
For a local demonstration using console OTP:
node scripts/init-env.js --demo
To regenerate existing environment files:
node scripts/init-env.js --force
Manual alternative:
Windows:
copy apps\server\.env.example apps\server\.env
copy apps\client\.env.example apps\client\.env
Linux/macOS:
cp apps/server/.env.example apps/server/.env
cp apps/client/.env.example apps/client/.env
Edit the environment files and configure the required values.
Variable	Purpose
DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME	PostgreSQL connection
REDIS_URL	Redis connection
JWT_SECRET	JWT access-token security
JWT_REFRESH_SECRET	Refresh-token security
AES_SECRET_KEY	Evidence and message encryption
ML_API_KEY	Shared authentication key between API and ML service
ML_SERVICE_URL	Machine learning service address
EMAIL_USER, EMAIL_PASS	Optional email and OTP delivery
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET	Optional Google OAuth configuration
VAULT_STORAGE_PATH	Optional evidence storage location
Additional environment variables are documented in apps/server/.env.example.
Important: apps/ml-service/app.py loads the ML API key from apps/server/.env automatically. An optional apps/ml-service/.env can override it. Both services must use the same key.
The backend and ML service require valid security keys and do not rely on built-in fallback secrets.
5. Train and Prepare Machine Learning Models
Trained model files such as .pkl and saved_model/ are intentionally excluded from Git.
Prepare the crime forecasting model:
python apps/ml-service/models/crime_forecast/generate_data.py

python apps/ml-service/models/crime_forecast/train.py
Prepare the behaviour profiler model:
python apps/ml-service/models/behavior_profiler/generate_data.py

python apps/ml-service/models/behavior_profiler/train.py
Prepare the threat analyzer dataset:
python apps/ml-service/models/threat_analyzer/generate_data.py
Optional threat analyzer fine-tuning:
python apps/ml-service/models/threat_analyzer/train.py
The threat analyzer downloads distilbert-base-uncased from HuggingFace on first use unless a suitable local fine-tuned model is available.
Training generates local model artifacts inside apps/ml-service/models/.
The included CSV datasets are synthetic academic datasets and do not contain real individuals' records.
6. Start the Services
Start the services in the following order.
Terminal 1 – Redis
Windows bundled Redis:
tools\redis\redis-server.exe --port 6379
Linux/macOS:
redis-server
Skip this step if Redis is already running as a system service.
Terminal 2 – Machine Learning Service
python apps/ml-service/app.py
Terminal 3 – Backend API
npm --prefix apps/server start
For development mode, if configured:
npm run dev:server
Terminal 4 – React Frontend
npm --prefix apps/client start
All-in-One Startup Options
From the repository root:
npm run dev:all
The project also provides Windows helper scripts:
Script	Purpose
scripts/setup.bat	Initial setup
scripts/run.bat	Start the application
scripts/START.bat	Application startup helper
scripts/DEMO.bat	Console OTP demonstration mode
scripts/stop.bat	Stop application services
VS Code users can also open the project folder or sentinel-prime.code-workspace and use the configured tasks in .vscode/tasks.json.
Default Service Addresses
Service	Address
React Frontend	http://localhost:3000

Backend API	http://localhost:5000

Backend Health	http://localhost:5000/health

ML Service	http://127.0.0.1:8000

PostgreSQL	localhost:5432
Redis	localhost:6379
The ML health endpoint requires the configured x-api-key header.
7. Create the First Administrator
The public database does not contain any user accounts.
Register through:
http://localhost:3000/register
When no administrator exists, the first registered account can bootstrap the Admin role, subject to the FIRST_ADMIN_REGISTRATION setting, enabled by default.
Other registrations create access requests that an administrator must approve.
Alternatively, create an administrator through the provided script:
node apps/server/create-admin.js --email you@example.com --name "Your Name" --password "YourStrongPassword1!"
Replace the example values with your own details and use a strong password.
8. Verify the Installation
Check backend health:
curl http://localhost:5000/health
Check ML service health:
curl -H "x-api-key: YOUR_ML_API_KEY" http://localhost:8000/health
Optional automated end-to-end tests:
npm test
The test suites require the database, Redis, backend API, and ML service to be configured and running.
See tests/e2e/README.md for test details.
The default test chain covers core authentication, RBAC, cases, evidence, field operations, personnel/resources, and access-request functionality. Modules 10–12 were verified during the final integration pass; their dedicated verification script is not part of the default npm test chain.
Testing precaution: Run tests against a clean test database rather than a database containing important operational records. Back up any database before running tests.
9. Optional Docker Compose Deployment
Docker Compose provides an alternative containerized setup.
Create the root .env file using the provided template, then configure the required secrets:
DB_PASSWORD=choose-a-strong-local-password
JWT_SECRET=replace-with-random-hex
JWT_REFRESH_SECRET=replace-with-random-hex
AES_SECRET_KEY=replace-with-32-character-key
ML_API_KEY=replace-with-shared-ml-key
EMAIL_USER=
EMAIL_PASS=
Start the containers:
docker compose up -d --build
The Compose configuration can start the frontend, backend, ML service, PostgreSQL, Redis, and Nginx.
The containerized application is available through:
•	Frontend: http://localhost:3000
•	Backend: http://localhost:5000
•	ML service: http://localhost:8000
•	Nginx: http://localhost
Database and evidence storage use configured persistent volumes so that data can survive container restarts.
________________________________________
Configuration Reference
Backend – apps/server/.env
PORT=5000
FRONTEND_URL=http://localhost:3000

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your-postgres-password
DB_NAME=sentinel_prime

REDIS_URL=redis://localhost:6379

JWT_SECRET=replace-with-random-hex
JWT_REFRESH_SECRET=replace-with-random-hex
AES_SECRET_KEY=replace-with-32-character-key

EMAIL_USER=optional-sender@gmail.com
EMAIL_PASS=optional-16-character-app-password
OTP_CONSOLE_ONLY=false

ML_SERVICE_URL=http://127.0.0.1:8000
ML_API_KEY=replace-with-shared-ml-key

GOOGLE_CLIENT_ID=optional-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=optional-google-client-secret

VAULT_STORAGE_PATH=
Additional optional settings are documented in apps/server/.env.example, including fallback email transport, registration roles, first administrator registration, and emergency notification configuration.
Frontend – apps/client/.env
BROWSER=none
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_GOOGLE_CLIENT_ID=
FAST_REFRESH=true
GENERATE_SOURCEMAP=false
Root .env – Docker Compose Only
DB_PASSWORD=choose-a-strong-local-password
JWT_SECRET=replace-with-random-hex
JWT_REFRESH_SECRET=replace-with-random-hex
AES_SECRET_KEY=replace-with-32-character-key
ML_API_KEY=replace-with-shared-ml-key
EMAIL_USER=
EMAIL_PASS=
Never place real passwords, keys, or credentials in .env.example files or public documentation.
________________________________________
Security and Privacy
Security is a core consideration because Sentinel Prime manages sensitive law-enforcement-related information.
Authentication and Authorization
•	JWT access and refresh tokens with blacklist/revocation support.
•	bcrypt password hashing and transparent upgrade of legacy SHA-256 password hashes.
•	Email OTP verification.
•	Password policies and strength validation.
•	Account lockout and access-request approval.
•	Optional Google OAuth ID-token verification.
•	Role-Based Access Control with a 57-permission matrix.
•	Audit logging and login activity records.
Data Protection
•	AES-256-CBC encryption for supported field and communication message data.
•	SHA-256 integrity hashes for digital evidence and attachments.
•	Chain-of-custody and audit records.
•	Controlled access to sensitive application information.
•	Environment-based secret configuration.
•	No password hashes or authentication tokens returned in ordinary application responses.
Repository Privacy
The public repository excludes sensitive local data, including:
•	Real .env files.
•	Private keys and credentials.
•	Database dumps and backups.
•	Runtime Redis dumps.
•	Uploaded evidence and confidential attachments.
•	Trained model binaries and local artifacts.
The repository contains safe configuration templates with placeholder values only.
Credential Rotation
If an older archive or previous remote repository history contained real credentials, treat those values as potentially exposed. This includes database passwords, JWT secrets, AES keys, ML API keys, Gmail App Passwords, and Google OAuth secrets.
Rotate exposed credentials before using them in a production environment. When changing an AES encryption key, ensure previously encrypted evidence remains decryptable.
Privacy of Records
The public repository does not ship real user accounts, cases, evidence, or confidential investigation records. Uploaded evidence, database records, and runtime logs remain local and must be backed up privately when required.
________________________________________
Recovery and Backup
The GitHub repository contains source code and documentation, but it is not a complete backup of the locally running application.
To recover the project on another laptop, the following items may be required:
1.	Source Code and Documentation: Clone the repository from GitHub. It includes the database schema, seed data, and synthetic ML datasets.
2.	Environment Files: Keep private backups of apps/server/.env and apps/client/.env in a secure location. These files are intentionally excluded from Git.
3.	Database Data: Create a PostgreSQL backup using pg_dump if you need to preserve your own application data.
4.	Evidence Vault: Back up apps/server/storage/ if you need previously uploaded evidence and attachments.
5.	Machine Learning Models: Retrain models using the provided scripts or privately transfer the trained artifacts if the same model files are needed offline.
For detailed instructions, see:
docs/SETUP_AND_RECOVERY.md
________________________________________
Academic Purpose and Limitations
•	Sentinel Prime is an academic Final Year Project and is not an officially deployed law-enforcement system.
•	The platform is not a certified forensic product or operational police database.
•	Machine learning models use synthetic academic datasets. Predictions are intended for demonstration and research, not operational policing decisions.
•	The threat analyzer downloads a public HuggingFace model on first use unless a suitable local model is available.
•	Live Google OAuth requires a Google Cloud OAuth Web Client ID and an authorized JavaScript origin such as http://localhost:3000.
•	Real email OTP delivery requires valid email account credentials and an application password.
•	Console OTP mode is intended for local demonstrations.
•	Docker Compose, SMTP/SMS providers, and external notification delivery depend on the host environment and external service configuration.
•	The legacy/ and microservices/ directories contain historical prototypes and are not required to run the current application.
________________________________________
Project Documentation
The repository contains additional technical documentation.
Document	Description
docs/SETUP_AND_RECOVERY.md	Complete setup, backup, restoration, and new-laptop recovery guide.
docs/MIGRATION_GUIDE.md	Database upgrade instructions using migrations 002–008.
docs/ARCHITECTURE.md	System architecture, modules, data model, and API overview.
docs/MODULE_STATUS.md	Module-by-module implementation status.
docs/IMPLEMENTATION_AUDIT_REPORT.md	Historical baseline implementation audit report.
tests/e2e/README.md	Automated test suites and testing instructions.
________________________________________
Team Members
The project was developed by a team of three Computer Science students.
#	Student Name	Roll Number	Assigned Modules
1	Hamza Ali Raza	2212389	Module 1 – Secure Access & Identity Management; Module 4 – Criminal Behaviour Profiler; Module 7 – Digital Evidence Vault; Module 10 – Secure Inter-Agency Communication
2	Kumail Abbas Saleem	2212392	Module 2 – Crime Forecast Engine; Module 5 – Criminal Intelligence Registry; Module 8 – Field Operations Command Center; Module 11 – Emergency Response & Alert System
3	M. Hassan Khalid	2212403	Module 3 – Threat Intelligence Analyzer; Module 6 – Case & Investigation Management; Module 9 – Personnel & Resource Management; Module 12 – Command Intelligence Dashboard
Each team member is associated with four modules in the project allocation.
________________________________________
For Team Members and Contributors
The repository owner is kumailbaltee.
To work on the project on another laptop:
1.	Obtain access to the repository or fork it to your own GitHub account.
2.	Clone the repository:
git clone https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git

cd Sentinel-Prime-Crime-Intelligence-Platform
3.	Install the dependencies and configure your own local environment.
4.	Initialize PostgreSQL using the schema and seed files.
5.	Prepare the machine learning artifacts.
6.	Start Redis, the ML service, backend, and frontend.
7.	Create a feature branch before making changes:
git checkout -b feature/your-change
8.	After making and testing your changes:
git add .

git commit -m "Describe your change"

git push -u origin feature/your-change
9.	Open a Pull Request to propose your changes.
Contribution Guidelines:
•	Do not commit real .env files.
•	Do not upload database dumps, confidential evidence, or private credentials.
•	Do not commit locally trained model binaries unless specifically required.
•	Never share passwords or secret keys through GitHub, chat, or screenshots.
•	Keep local configuration private.
________________________________________
Acknowledgement
Sentinel Prime – Crime Intelligence Platform was developed as a university Final Year Project at SZABIST University, Islamabad, under the supervision of Ms. Sobia Raseed .
The project represents the academic and technical contributions of all three team members.
________________________________________
Sentinel Prime – Crime Intelligence Platform
Centralized Intelligence. Secure Investigations. Coordinated Operations.

