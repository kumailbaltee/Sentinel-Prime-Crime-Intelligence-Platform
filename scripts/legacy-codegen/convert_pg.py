import os
import re
import hashlib

base_path = 'e:/Module/sentinel-prime'

def convert_js_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. replace const [vars] = await db.execute
    content = re.sub(r'const\s+\[\s*([A-Za-z0-9_]+)\s*\]\s*=\s*await db\.execute', r'const { rows: \1 } = await db.query', content)
    
    # 2. replace remaining db.execute with db.query
    content = content.replace('db.execute', 'db.query')

    # 3. insertId -> [0].id
    content = content.replace('.insertId', '[0].id')

    # 4. Add RETURNING id to INSERT statements.
    def add_returning(m):
        q = m.group(1)
        sql = m.group(2)
        if 'RETURNING id' not in sql.upper():
            return f"{q}{sql} RETURNING id{q}"
        return m.group(0)
    
    content = re.sub(r"(['`])(INSERT\s+(?:IGNORE\s+)?INTO[^'`]+)\1", add_returning, content, flags=re.IGNORECASE)

    # 5. replace dynamic where.push('... ? ...')
    def replace_where_push(m):
        inside = m.group(1)
        # strip the quotes:
        quote = inside[0]
        text = inside[1:-1]
        parts = text.split('?')
        if len(parts) == 1: return m.group(0)
        res = "where.push(`"
        for i in range(len(parts)-1):
            res += parts[i] + f"\\${{params.length + {i+1}}}"
        res += parts[-1] + "`)"
        return res
    
    content = re.sub(r"where\.push\((['`].*?['`])\)", replace_where_push, content)

    # 6. replace ? in db.query
    def replace_query_args(m):
        query_call = m.group(0)
        parts = query_call.split('?')
        if len(parts) == 1: return query_call
        res = parts[0]
        for i in range(len(parts)-1):
            res += f"${i+1}" + parts[i+1]
        return res

    content = re.sub(r"db\.query\((['`])[\s\S]*?\1", replace_query_args, content)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

js_files = [
    'server/controllers/authController.js',
    'server/controllers/forecastController.js',
    'server/controllers/threatController.js',
    'server/controllers/profilerController.js',
    'server/controllers/registryController.js',
    'server/controllers/caseController.js',
    'server/models/User.js',
    'server/models/Offender.js'
]

for f in js_files:
    convert_js_file(os.path.join(base_path, f))

# Convert schema.sql
schema_path = os.path.join(base_path, 'database/schema.sql')
with open(schema_path, 'r', encoding='utf-8') as f:
    schema = f.read()

schema = re.sub(r'INT AUTO_INCREMENT PRIMARY KEY', 'SERIAL PRIMARY KEY', schema, flags=re.IGNORECASE)
schema = re.sub(r'INT PRIMARY KEY AUTO_INCREMENT', 'SERIAL PRIMARY KEY', schema, flags=re.IGNORECASE)
schema = re.sub(r'AUTO_INCREMENT', 'SERIAL', schema, flags=re.IGNORECASE)
schema = re.sub(r'TINYINT\(1\)', 'BOOLEAN', schema, flags=re.IGNORECASE)
schema = re.sub(r'DATETIME', 'TIMESTAMP', schema, flags=re.IGNORECASE)
schema = re.sub(r'ENUM\([^)]+\)', 'VARCHAR(50)', schema, flags=re.IGNORECASE)
schema = schema.replace('`', '"')
schema = re.sub(r'ON UPDATE CURRENT_TIMESTAMP', '', schema, flags=re.IGNORECASE)
schema = re.sub(r'INT\s+UNSIGNED', 'INT', schema, flags=re.IGNORECASE)

with open(schema_path, 'w', encoding='utf-8') as f:
    f.write(schema)

# Convert seed.sql
seed_path = os.path.join(base_path, 'database/seed.sql')
with open(seed_path, 'r', encoding='utf-8') as f:
    seed = f.read()

hash256 = hashlib.sha256(b'Admin@123').hexdigest()
seed = re.sub(r'\$2a\$10\$tZ2wR8iG7iGjPZtJ1w2Q3eJ5O9O/L2R6s9B5O\.Q7l8A\.1uVb0K\.X2', hash256, seed)

with open(seed_path, 'w', encoding='utf-8') as f:
    f.write(seed)

print('Conversion successful')
