const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const basePath = 'e:/Module/sentinel-prime';

// 1. Convert schema.sql
const schemaPath = path.join(basePath, 'database/schema.sql');
let schema = fs.readFileSync(schemaPath, 'utf8');
schema = schema.replace(/AUTO_INCREMENT PRIMARY KEY/gi, 'SERIAL PRIMARY KEY');
schema = schema.replace(/PRIMARY KEY AUTO_INCREMENT/gi, 'SERIAL PRIMARY KEY');
schema = schema.replace(/AUTO_INCREMENT/gi, 'SERIAL');
schema = schema.replace(/INT\s+PRIMARY\s+KEY\s+SERIAL/gi, 'SERIAL PRIMARY KEY');
schema = schema.replace(/INT\s+SERIAL\s+PRIMARY\s+KEY/gi, 'SERIAL PRIMARY KEY');
schema = schema.replace(/INT\s+SERIAL/gi, 'SERIAL');
schema = schema.replace(/TINYINT\(1\)/gi, 'BOOLEAN');
schema = schema.replace(/DATETIME/gi, 'TIMESTAMP');
schema = schema.replace(/ENUM\([^)]+\)/gi, 'VARCHAR(50)');
schema = schema.replace(/`/g, '"');
schema = schema.replace(/ON UPDATE CURRENT_TIMESTAMP/gi, ''); 
schema = schema.replace(/INT\s+UNSIGNED/gi, 'INT');
schema = schema.replace(/TEXT CHARACTER SET utf8mb4/gi, 'TEXT');
schema = schema.replace(/TEXT CHARACTER SET[^,]*/gi, 'TEXT');

const triggerFunc = `
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';
`;
schema += triggerFunc;
const tablesWithUpdate = ['intelligence_reports', 'offenders', 'criminals', 'cases'];
tablesWithUpdate.forEach(t => {
    schema += `\nCREATE TRIGGER update_${t}_modtime BEFORE UPDATE ON ${t} FOR EACH ROW EXECUTE PROCEDURE update_modified_column();\n`;
});
fs.writeFileSync(schemaPath, schema);

// 2. Convert seed.sql
const seedPath = path.join(basePath, 'database/seed.sql');
let seed = fs.readFileSync(seedPath, 'utf8');
const hash256 = crypto.createHash('sha256').update('Admin@123').digest('hex');
seed = seed.replace(/\$2a\$10\$tZ2wR8iG7iGjPZtJ1w2Q3eJ5O9O\/L2R6s9B5O\.Q7l8A\.1uVb0K\.X2/g, hash256);
fs.writeFileSync(seedPath, seed);

// 3. Convert JS files
const files = [
    'server/controllers/authController.js',
    'server/controllers/forecastController.js',
    'server/controllers/threatController.js',
    'server/controllers/profilerController.js',
    'server/controllers/registryController.js',
    'server/controllers/caseController.js',
    'server/models/User.js',
    'server/models/Offender.js'
];

files.forEach(f => {
    let content = fs.readFileSync(path.join(basePath, f), 'utf8');
    
    content = content.replace(/db\.execute/g, 'db.query');
    
    // Replace const [something] = await db.query... with const something = (await db.query(...)).rows
    content = content.replace(/const\s+\[\s*([A-Za-z0-9_]+)\s*\]\s*=\s*await db\.query\(([\s\S]*?)\);/g, "const $1 = (await db.query($2)).rows;");

    // Dynamic builders like where.push('... ? ...') 
    // Example: where.push('c.name LIKE ?'); params.push(name);
    // Becomes: where.push(\`c.name LIKE $\${params.length + 1}\`); params.push(name);
    content = content.replace(/where\.push\('(.*?\=|\s*LIKE\s*|\s*IN\s*|\s*[<>]=?\s*)\s*\?'\)/g, "where.push(`$1 \\$${params.length + 1}`)");
    content = content.replace(/where\.push\('(.*?\=|\s*LIKE\s*|\s*IN\s*|\s*[<>]=?\s*)\s*\? (AND|OR)(.*?)\?'\)/g, "where.push(`$1 \\$${params.length + 1} $2 $3 \\$${params.length + 2}`)");
    
    // For string replacements of remaining ? in query strings (e.g. SELECT * FROM users WHERE id = ?)
    content = content.replace(/db\.query\(([\s\S]*?)\)/g, (match, p1) => {
        let inside = p1;
        let strMatch = inside.match(/(`[^`]*`|'[^']*'|"[^"]*")/);
        if (strMatch && strMatch[0].includes('?')) {
            let str = strMatch[0];
            let count = 1;
            str = str.replace(/\?/g, () => '$' + count++);
            inside = inside.replace(strMatch[0], str);
        }
        return `db.query(${inside})`;
    });

    // RETURNING id
    content = content.replace(/INSERT (INTO|IGNORE INTO)[^`'"]+(`[^`]*`|'[^']*'|"[^"]*")/gi, (match) => {
        if (!match.toUpperCase().includes('RETURNING ID')) {
            let char = match.slice(-1);
            return match.slice(0, -1) + ' RETURNING id' + char;
        }
        return match;
    });

    // Handle string building in registryController / caseController
    content = content.replace(/\(c\.name LIKE \? OR c\.cnic LIKE \? OR c\.nationality LIKE \?\)/g, "(c.name LIKE \\$${params.length + 1} OR c.cnic LIKE \\$${params.length + 2} OR c.nationality LIKE \\$${params.length + 3})");
    content = content.replace(/\(c\.title LIKE \? OR c\.description LIKE \? OR c\.case_id LIKE \? OR c\.complainant_name LIKE \?\)/g, "(c.title LIKE \\$${params.length + 1} OR c.description LIKE \\$${params.length + 2} OR c.case_id LIKE \\$${params.length + 3} OR c.complainant_name LIKE \\$${params.length + 4})");
    content = content.replace(/\(c\.assigned_officer_id = \? OR co\.officer_id = \?\)/g, "(c.assigned_officer_id = \\$${params.length + 1} OR co.officer_id = \\$${params.length + 2})");
    content = content.replace(/c\.district LIKE \?/g, "c.district LIKE \\$${params.length + 1}");

    // Additional where push regex fallback:
    content = content.replace(/where\.push\('(.*?) \?'\)/g, "where.push(`$1 \\$${params.length + 1}`)");
    content = content.replace(/where\.push\('(.*?) \? (.*?) \?'\)/g, "where.push(`$1 \\$${params.length + 1} $2 \\$${params.length + 2}`)");

    content = content.replace(/\.insertId/g, '.rows[0].id');

    fs.writeFileSync(path.join(basePath, f), content);
});

console.log('Conversion complete');
