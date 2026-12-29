import os
import re

base_path = 'e:/Module/sentinel-prime'

def fix_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # fix LIMIT $1 OFFSET $2
    content = content.replace("LIMIT $1 OFFSET $2", "LIMIT \\$${params.length + 1} OFFSET \\$${params.length + 2}")
    content = content.replace("LIMIT $1 OFFSET $2", "LIMIT \\$${params.length + 1} OFFSET \\$${params.length + 2}")
    
    # fix const [[{ var }]] = await db.query
    content = re.sub(r'const\s+\[\s*\[\s*\{\s*([A-Za-z0-9_]+)\s*\}\s*\]\s*\]', r'const { rows: [{ \1 }] }', content)
    
    # check for remaining ? inside strings where we missed replacing.
    # actually my previous replace_query_args replaced everything inside db.query
    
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
    fix_file(os.path.join(base_path, f))

print('Fixed LIMIT and destructurings')
